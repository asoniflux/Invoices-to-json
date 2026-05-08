from __future__ import annotations

import json
import logging
import shutil
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any, List, Optional

from fastapi import BackgroundTasks, Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .config import settings
from .db import Document, SessionLocal, get_db, init_db
from .extractor import compute_overall_confidence, extract_invoice, tier_for


logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s — %(message)s")
log = logging.getLogger("invoiceai")

ALLOWED_SUFFIXES = {".pdf", ".png", ".jpg", ".jpeg", ".tif", ".tiff", ".heic"}
MAX_FILE_BYTES = 50 * 1024 * 1024


app = FastAPI(title="InvoiceAI", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    init_db()
    log.info("Database ready at %s", settings.db_path)


def _process_document(doc_id: str) -> None:
    """Background task: run extraction and persist results."""
    db = SessionLocal()
    try:
        doc = db.get(Document, doc_id)
        if doc is None:
            log.error("Document %s vanished before processing", doc_id)
            return
        try:
            extracted = extract_invoice(Path(doc.original_path))
            confidence = compute_overall_confidence(extracted)
            extracted.setdefault("metadata", {})
            extracted["metadata"]["document_id"] = doc.id
            extracted["metadata"]["source_filename"] = doc.filename
            extracted["metadata"]["processing_timestamp"] = datetime.utcnow().isoformat()
            extracted["metadata"]["overall_confidence"] = round(confidence, 4)
            extracted["metadata"]["confidence_tier"] = tier_for(confidence)

            doc.extracted = extracted
            doc.overall_confidence = confidence
            doc.tier = tier_for(confidence)
            doc.status = "done"
            doc.error_message = None
        except Exception as e:
            log.exception("Extraction failed for %s", doc_id)
            doc.status = "error"
            doc.error_message = str(e)
        db.commit()
    finally:
        db.close()


# ─── Schemas ──────────────────────────────────────────────────────────────────


class DocumentSummary(BaseModel):
    id: str
    filename: str
    status: str
    tier: Optional[str]
    overall_confidence: Optional[float]
    approved: bool
    created_at: datetime


class DocumentDetail(DocumentSummary):
    extracted: Optional[dict]
    error_message: Optional[str]
    mime_type: str


class FieldUpdate(BaseModel):
    """Patch into the extracted JSON tree.

    `path` is dot-separated, e.g. "supplier.name" or "line_items.0.description".
    `value` replaces the leaf's "value" attribute. Confidence is bumped to 1.0
    because a human edited it.
    """

    path: str
    value: Any


class UpdatePayload(BaseModel):
    fields: List[FieldUpdate]


# ─── Routes ───────────────────────────────────────────────────────────────────


@app.get("/api/health")
def health() -> dict:
    return {"ok": True, "model": settings.gemini_model}


@app.post("/api/documents", response_model=List[DocumentSummary])
async def upload_documents(
    background: BackgroundTasks,
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
) -> List[DocumentSummary]:
    if not files:
        raise HTTPException(400, "No files provided")

    created: list[Document] = []
    for upload in files:
        suffix = Path(upload.filename or "").suffix.lower()
        if suffix not in ALLOWED_SUFFIXES:
            raise HTTPException(400, f"Unsupported file type: {upload.filename}")

        doc_id = str(uuid.uuid4())
        target_dir = settings.uploads_dir / doc_id
        target_dir.mkdir(parents=True, exist_ok=True)
        target_path = target_dir / (upload.filename or f"{doc_id}{suffix}")

        size = 0
        with target_path.open("wb") as out:
            while chunk := await upload.read(1024 * 1024):
                size += len(chunk)
                if size > MAX_FILE_BYTES:
                    out.close()
                    shutil.rmtree(target_dir, ignore_errors=True)
                    raise HTTPException(413, f"File too large: {upload.filename}")
                out.write(chunk)

        doc = Document(
            id=doc_id,
            filename=upload.filename or f"upload{suffix}",
            original_path=str(target_path),
            mime_type=upload.content_type or "application/octet-stream",
            status="processing",
        )
        db.add(doc)
        created.append(doc)

    db.commit()
    for doc in created:
        background.add_task(_process_document, doc.id)
        db.refresh(doc)

    return [_to_summary(d) for d in created]


@app.get("/api/documents", response_model=List[DocumentSummary])
def list_documents(db: Session = Depends(get_db)) -> List[DocumentSummary]:
    docs = db.query(Document).order_by(Document.created_at.desc()).all()
    return [_to_summary(d) for d in docs]


@app.get("/api/documents/{doc_id}", response_model=DocumentDetail)
def get_document(doc_id: str, db: Session = Depends(get_db)) -> DocumentDetail:
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    return _to_detail(doc)


@app.get("/api/documents/{doc_id}/file")
def get_document_file(doc_id: str, db: Session = Depends(get_db)) -> FileResponse:
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    path = Path(doc.original_path)
    if not path.exists():
        raise HTTPException(404, "File missing on disk")
    return FileResponse(path, media_type=doc.mime_type, filename=doc.filename)


@app.get("/api/documents/{doc_id}/json")
def download_json(doc_id: str, db: Session = Depends(get_db)) -> JSONResponse:
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    if doc.extracted is None:
        raise HTTPException(409, "Extraction not complete")
    return JSONResponse(
        content=doc.extracted,
        headers={"Content-Disposition": f'attachment; filename="{doc.id}.json"'},
    )


@app.patch("/api/documents/{doc_id}", response_model=DocumentDetail)
def update_document(
    doc_id: str, payload: UpdatePayload, db: Session = Depends(get_db)
) -> DocumentDetail:
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    if doc.extracted is None:
        raise HTTPException(409, "Extraction not complete")

    extracted = json.loads(json.dumps(doc.extracted))  # deep copy
    for field in payload.fields:
        _apply_patch(extracted, field.path, field.value)

    confidence = compute_overall_confidence(extracted)
    extracted.setdefault("metadata", {})
    extracted["metadata"]["overall_confidence"] = round(confidence, 4)
    extracted["metadata"]["confidence_tier"] = tier_for(confidence)

    doc.extracted = extracted
    doc.overall_confidence = confidence
    doc.tier = tier_for(confidence)
    db.commit()
    db.refresh(doc)
    return _to_detail(doc)


@app.post("/api/documents/{doc_id}/approve", response_model=DocumentDetail)
def approve_document(doc_id: str, db: Session = Depends(get_db)) -> DocumentDetail:
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    if doc.status != "done":
        raise HTTPException(409, "Cannot approve a document that hasn't been extracted")
    doc.approved = True
    db.commit()
    db.refresh(doc)
    return _to_detail(doc)


@app.delete("/api/documents/{doc_id}")
def delete_document(doc_id: str, db: Session = Depends(get_db)) -> dict:
    doc = db.get(Document, doc_id)
    if doc is None:
        raise HTTPException(404, "Document not found")
    parent = Path(doc.original_path).parent
    if parent.exists() and parent.is_dir():
        shutil.rmtree(parent, ignore_errors=True)
    db.delete(doc)
    db.commit()
    return {"deleted": doc_id}


# ─── Helpers ──────────────────────────────────────────────────────────────────


def _apply_patch(tree: dict, path: str, value: object) -> None:
    parts = path.split(".")
    node: object = tree
    for part in parts:
        if isinstance(node, list):
            try:
                node = node[int(part)]
            except (ValueError, IndexError):
                raise HTTPException(400, f"Invalid path segment '{part}' for list")
        elif isinstance(node, dict):
            if part not in node:
                raise HTTPException(400, f"Path '{path}' not found in extracted JSON")
            if part == parts[-1]:
                leaf = node[part]
                if isinstance(leaf, dict) and "value" in leaf:
                    leaf["value"] = value
                    leaf["confidence"] = 1.0  # human-edited
                else:
                    node[part] = value
                return
            node = node[part]
        else:
            raise HTTPException(400, f"Cannot traverse path '{path}'")


def _to_summary(d: Document) -> DocumentSummary:
    return DocumentSummary(
        id=d.id,
        filename=d.filename,
        status=d.status,
        tier=d.tier,
        overall_confidence=d.overall_confidence,
        approved=d.approved,
        created_at=d.created_at,
    )


def _to_detail(d: Document) -> DocumentDetail:
    return DocumentDetail(
        id=d.id,
        filename=d.filename,
        status=d.status,
        tier=d.tier,
        overall_confidence=d.overall_confidence,
        approved=d.approved,
        created_at=d.created_at,
        extracted=d.extracted,
        error_message=d.error_message,
        mime_type=d.mime_type,
    )

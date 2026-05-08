from __future__ import annotations

import json
import mimetypes
from pathlib import Path
from typing import Any, Optional

from google import genai
from google.genai import types

from .config import settings
from .prompt import EXTRACTION_PROMPT


_client: Optional[genai.Client] = None


def get_client() -> genai.Client:
    global _client
    if _client is None:
        if not settings.google_api_key:
            raise RuntimeError(
                "GOOGLE_API_KEY is not set. Copy backend/.env.example to backend/.env and fill it in."
            )
        _client = genai.Client(api_key=settings.google_api_key)
    return _client


def _guess_mime(path: Path) -> str:
    mime, _ = mimetypes.guess_type(str(path))
    if mime:
        return mime
    suffix = path.suffix.lower()
    return {
        ".pdf": "application/pdf",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".tif": "image/tiff",
        ".tiff": "image/tiff",
        ".heic": "image/heic",
    }.get(suffix, "application/octet-stream")


def _walk_confidences(node: Any, out: list[float]) -> None:
    """Recursively collect every numeric `confidence` value from the extracted tree."""
    if isinstance(node, dict):
        if "confidence" in node and isinstance(node["confidence"], (int, float)):
            out.append(float(node["confidence"]))
        for v in node.values():
            _walk_confidences(v, out)
    elif isinstance(node, list):
        for item in node:
            _walk_confidences(item, out)


def compute_overall_confidence(extracted: dict) -> float:
    scores: list[float] = []
    _walk_confidences(extracted, scores)
    # Ignore zero-confidence (genuinely absent) fields so they don't drag the score down
    meaningful = [s for s in scores if s > 0]
    if not meaningful:
        return 0.0
    return sum(meaningful) / len(meaningful)


def tier_for(confidence: float) -> str:
    if confidence >= settings.auto_flow_threshold:
        return "auto"
    if confidence >= settings.review_threshold:
        return "review"
    return "flagged"


def _strip_json_fences(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        # ```json\n...\n``` or ```\n...\n```
        t = t.split("\n", 1)[1] if "\n" in t else t[3:]
        if t.endswith("```"):
            t = t[: -3]
    return t.strip()


def extract_invoice(file_path: Path) -> dict:
    """Send the file to Gemini and return the parsed JSON dict."""
    client = get_client()
    mime = _guess_mime(file_path)
    data = file_path.read_bytes()

    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=[
            types.Part.from_bytes(data=data, mime_type=mime),
            EXTRACTION_PROMPT,
        ],
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            temperature=0.1,
        ),
    )

    text = response.text or ""
    text = _strip_json_fences(text)
    if not text:
        raise RuntimeError("Empty response from Gemini")

    try:
        return json.loads(text)
    except json.JSONDecodeError as e:
        raise RuntimeError(f"Gemini did not return valid JSON: {e}\n--- raw ---\n{text[:2000]}")

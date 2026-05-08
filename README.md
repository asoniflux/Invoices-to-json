# InvoiceAI — Phase 1 MVP

Bilingual (Spanish / English) invoice OCR + structured-JSON extraction. Built per the [PRD](./PRD_Invoice_OCR_WebApp.md), Phase 1 scope:

- Single + batch upload (PDF, PNG, JPG, TIFF, HEIC)
- Extraction via **Google Gemini** (vision + structured output)
- Tiered confidence routing (auto / review / flagged) with thresholds at 95% and 80%
- Side-by-side review UI: original document + editable fields, color-coded by confidence
- JSON download per invoice

## Stack

- **Backend** — FastAPI + SQLAlchemy (SQLite) + `google-genai`
- **Frontend** — Vite + React 18 + TypeScript + Tailwind
- **Storage** — local filesystem under `backend/data/`

## Setup

You need Python 3.11+ and Node 18+.

### 1. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# edit .env and set GOOGLE_API_KEY
```

Get a Google API key at https://aistudio.google.com/apikey.

Start the API:

```bash
uvicorn app.main:app --reload --port 8000
```

API docs at http://localhost:8000/docs.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Vite proxies `/api/*` to the backend on port 8000.

## How extraction works

`backend/app/extractor.py` sends the raw file bytes to `gemini-2.5-pro` along with the prompt in `backend/app/prompt.py`. The prompt asks Gemini to:

1. Return a `{value, confidence}` object for every field in the PRD §4.2.3 schema
2. Be honest about uncertainty — low confidence on illegible / missing fields, high confidence only when sure
3. Classify Spanish-specific tax fields (NIF/CIF, IVA, IRPF, recargo de equivalencia, factura type)

`compute_overall_confidence` averages every non-zero field-level confidence in the response. The result is mapped to a tier:

| Tier      | Threshold | Meaning                              |
| --------- | --------- | ------------------------------------ |
| `auto`    | ≥ 95%     | Auto-flow eligible                   |
| `review`  | 80–95%    | Human review queue                   |
| `flagged` | < 80%     | Full manual review                   |

Thresholds are configurable in `.env`.

## API surface

| Method   | Path                              | Purpose                                    |
| -------- | --------------------------------- | ------------------------------------------ |
| `POST`   | `/api/documents`                  | Upload one or many files (multipart)       |
| `GET`    | `/api/documents`                  | List all documents with status + tier      |
| `GET`    | `/api/documents/{id}`             | Detail incl. extracted JSON                |
| `GET`    | `/api/documents/{id}/file`        | Download original file                     |
| `GET`    | `/api/documents/{id}/json`        | Download extracted JSON                    |
| `PATCH`  | `/api/documents/{id}`             | Patch a field (sets confidence to 1.0)     |
| `POST`   | `/api/documents/{id}/approve`     | Mark approved                              |
| `DELETE` | `/api/documents/{id}`             | Delete document and its file               |

Field patch payload:

```json
{ "fields": [{ "path": "supplier.tax_id", "value": "B12345678" }] }
```

`path` is dot-notation into the extracted JSON tree (`line_items.0.description` etc.). The patcher updates `value` and bumps `confidence` to `1.0` because a human verified it.

## What's not in this MVP (deferred to PRD Phase 2+)

- Authentication / multi-tenant
- Email / SFTP ingestion
- ERP and AEAT/SII connectors
- CSV/Excel export
- Webhooks
- Deduplication, audit log, RBAC
- Per-supplier templates

## Project layout

```
backend/
  app/
    main.py        # FastAPI app + routes
    extractor.py   # Gemini call + confidence/tier logic
    prompt.py      # Extraction prompt (Spanish tax-aware)
    db.py          # SQLAlchemy models
    config.py      # Env settings
  requirements.txt
  .env.example
frontend/
  src/
    App.tsx
    api.ts
    types.ts
    components/
      UploadPage.tsx
      DocumentList.tsx
      DocumentDetail.tsx
      FieldRow.tsx
  package.json
PRD_Invoice_OCR_WebApp.md
```

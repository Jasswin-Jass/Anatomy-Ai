# Anatomy AI — Interactive 3D Anatomy & Pain Education Platform

Anatomy AI transforms the **Human Atlas** 3D viewer into an interactive, educational 3D anatomy and pain-education platform powered by **React + Three.js**, **FastAPI**, **PostgreSQL**, and local **MedGemma** via **Ollama**.

> **Educational Disclaimer:** Anatomy AI is an educational and informational platform. It is **not** a medical diagnostic tool and does not provide professional medical advice, diagnosis, or treatment. Always consult a qualified healthcare professional for medical concerns. In an emergency in India, call **112**.

---

## Architecture

```text
React + TypeScript + Vite + Three.js (Frontend)
        │
        ▼  (REST API via /api)
FastAPI Backend (Python)
        ├── Deterministic Medical Safety Layer (Pre- & Post-AI)
        ├── PostgreSQL (14-table Anatomical & Session Database)
        ├── RAG Retrieval (BodyParts3D + FMA + OpenStax A&P 2e)
        └── OllamaAIService ──▶ Local Ollama API ──▶ MedGemma (medgemma:latest)
```

The frontend **never** communicates directly with Ollama. All AI requests pass through the FastAPI backend.

---

## 1. Prerequisites

- **Node.js** `>= 22.13.0` and `npm`
- **Python** `3.12+`
- **PostgreSQL** `17` (or `15+`) running locally on port `5432`
- **Ollama** installed locally with MedGemma (`ollama pull medgemma:latest`)

---

## 2. Ollama & MedGemma Setup

1. Verify Ollama is running and check the exact installed model tag:
   ```bash
   ollama list
   ```
   Example output:
   ```text
   NAME               ID              SIZE      MODIFIED
   medgemma:latest    9fe4e9a6c9bd    3.3 GB    ...
   ```
2. Set `OLLAMA_MODEL` in `backend/.env` to match your exact model tag (e.g., `medgemma:latest`).

---

## 3. PostgreSQL & Backend Setup

1. Create a PostgreSQL database named `anatomy_ai`:
   ```sql
   CREATE DATABASE anatomy_ai;
   ```
2. Copy `backend/.env.example` to `backend/.env` and update `DATABASE_URL` with your PostgreSQL username and password:
   ```env
   DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/anatomy_ai
   OLLAMA_BASE_URL=http://localhost:11434
   OLLAMA_MODEL=medgemma:latest
   ```
3. Activate the Python virtual environment and install dependencies:
   ```powershell
   python -m venv backend\.venv
   .\backend\.venv\Scripts\Activate.ps1
   pip install -r backend\requirements.txt
   ```
4. Generate/run Alembic migrations and seed the anatomical knowledge base (2,234 male structures from BodyParts3D, OpenStax muscle details, exercises, and safety guidelines):
   ```powershell
   alembic -c backend\alembic.ini revision --autogenerate -m "initial schema"
   alembic -c backend\alembic.ini upgrade head
   $env:PYTHONPATH="backend"; python -m app.db.seed
   ```
5. Start the FastAPI backend:
   ```powershell
   $env:PYTHONPATH="backend"; uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
   Interactive API docs will be available at `http://127.0.0.1:8000/docs`.

---

## 4. Frontend Setup

1. Install frontend dependencies (if not already installed):
   ```bash
   npm install
   ```
2. Start the Vite development server (proxies `/api` to `http://127.0.0.1:8000`):
   ```bash
   npm run dev
   ```
3. Open `http://localhost:3016` in your browser.

---

## 5. Testing

- **Frontend TypeScript check & build:**
  ```bash
  npm run check
  npm run build
  ```
- **Backend unit & API tests:**
  ```powershell
  .\backend\.venv\Scripts\pytest.exe backend\tests\test_api.py -v
  ```

---

## 6. Documentation & Attribution

- [Data Source Attribution & Licenses](docs/DATA_ATTRIBUTION.md)
- [Known Limitations](docs/KNOWN_LIMITATIONS.md)
- [Original 3D Model Attribution](public/ATTRIBUTION.md)

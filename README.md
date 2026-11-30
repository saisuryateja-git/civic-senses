# Civic Senses — Cloudflare migration

This package preserves the supplied React/Vite citizen interface, the Telangana forms catalogue, the existing FastAPI development backend, and the LiveKit real-time voice agent. The Cloudflare deployment is the primary hosted backend.

Live demo: **https://civic-senses.akkalasaisuryateja.workers.dev**


## Quick start (Docker)

From the project root, run:

```bash
docker compose up --build -d
```

Open the web app at **http://localhost:8081**. The optional FastAPI compatibility service is exposed at **http://localhost:8000**. The Docker-served frontend proxies `/api/*` to the already-deployed Civic Senses Cloudflare Worker (`https://civic-senses.akkalasaisuryateja.workers.dev`), so Workers AI, D1 and private R2 uploads are used by the app. The local FastAPI service is retained for development and is not the API used by the Docker-served frontend.

To stop the containers:

```bash
docker compose down
```

No API keys are required for the main screen or the Cloudflare-hosted AI API. Voice needs LiveKit credentials configured as Worker secrets and the agent deployed separately (see **Voice readiness**). Do not commit real secrets.

## Documents screen

The Documents tile opens a dedicated upload and official-source page. Accepted formats are PDF, JPG, PNG and WEBP (12 MB maximum). The current implementation stores uploads in the configured private R2 bucket; OCR/text extraction is not implemented. The forms catalogue included with this project contains source links and status notes, but does **not** contain verified document-requirement checklists. The app therefore links to the issuing authorities instead of inventing required-document lists.

## Cloudflare deployment architecture

- **React + Vite**: same UI, served as Cloudflare Worker static assets.
- **Cloudflare Worker**: `/api/health`, `/api/forms`, `/api/chat`, `/api/documents`, and `/api/voice/token` routes.
- **Workers AI**: hosted chat inference using `@cf/meta/llama-3.1-8b-instruct`; no OpenAI key or external paid fallback.
- **D1**: forms catalogue and atomic daily quota counter.
- **R2**: private document upload storage. No public bucket binding or public object URL is exposed.
- **LiveKit Cloud**: WebRTC voice transport; short-lived room tokens are minted by the Worker. The LiveKit Agents worker runs separately from the Cloudflare Worker.

The existing FastAPI service remains in `backend/` for local development and compatibility. It is not the hosted Cloudflare API. The Cloudflare Worker provides the deployed API surface.

## What is implemented

- Cloudflare Worker API corresponding to the existing FastAPI routes.
- Workers AI chat inference and a configurable daily free request cap (default 100); when exhausted, requests receive HTTP 429. There is deliberately no paid fallback.
- D1 migrations and seed migration generated from the original `backend/data/forms.json` catalogue.
- R2-backed PDF/JPG/PNG/WEBP uploads, with 12 MB default limit.
- LiveKit short-lived room-token endpoint and React LiveKit client connection/microphone handling.
- Existing React UI, English/Hindi/Telugu interface copy, forms browsing, chat and upload workflow retained.
- Eight-role civic assistance workflow described in the system prompt: intent classification, Civic Mentor, RAG/source review, form intelligence, document intelligence, rejection shield, application journey and response composer.

## Important limitations — read before deployment

- The eight roles are an orchestration/prompt workflow, not eight independently deployed autonomous model processes.
- Document upload and private storage work; OCR/extraction is **not** implemented. The UI/API explicitly says so rather than pretending a document was analysed.
- LiveKit connection/token plumbing and the agent in `voice-agent/` are implemented and deployed; the voice path is still experimental and should be tested on real devices before production use.
- No user authentication, per-citizen authorization, malware scanning, retention automation, or production privacy controls are included. Do not store sensitive identity documents until these are added and reviewed.
- Forms are source references from the original project. Verify the current version and requirements with the issuing authority.

## Deploy to Cloudflare

Requirements: Node.js 20+, npm, and a Cloudflare account with Workers AI, D1 and R2 enabled.

1. Create the D1 database and update `cloudflare/wrangler.toml`:

   ```bash
   cd cloudflare
   npx wrangler d1 create civic-senses-db
   ```
   Copy the returned database ID into `database_id`.

2. Create the private R2 bucket:

   ```bash
   npx wrangler r2 bucket create civic-senses-private-documents
   ```

3. Build the React UI:

   ```bash
   cd ../frontend
   npm install
   npm run build
   ```

4. Install Worker dependencies and apply the D1 migrations:

   ```bash
   cd ../cloudflare
   npm install
   npx wrangler d1 migrations apply civic-senses-db --remote
   ```

   The second migration seeds the original Telangana catalogue. Re-running migrations is safe.

5. Configure LiveKit server credentials as Worker secrets (when ready):

   ```bash
   npx wrangler secret put LIVEKIT_URL
   npx wrangler secret put LIVEKIT_API_KEY
   npx wrangler secret put LIVEKIT_API_SECRET
   ```

   Keep these values server-side. Do not commit them or put them in Vite environment variables. The daily quota and upload cap are configured in `[vars]` in `wrangler.toml`.

6. Deploy:

   ```bash
   npx wrangler deploy
   ```

The Worker serves the compiled frontend and API from the same origin. This keeps the app accessible from phones, tablets and desktops using a browser; citizens do not install local software.

## Local development

### Cloudflare Worker + local Vite UI

1. Build the frontend once (`cd frontend && npm install && npm run build`).
2. In `cloudflare/`, install dependencies and use `npx wrangler dev`. For local D1 use `npx wrangler d1 migrations apply civic-senses-db --local`.
3. Add local LiveKit credentials to `cloudflare/.dev.vars` only if testing voice. Start Vite separately with `cd frontend && npm run dev`; Vite proxies `/api` to the original FastAPI server, so for a full Cloudflare API local test use the Worker preview URL or configure Vite proxy to that URL.

### Original FastAPI development mode

The original backend remains available:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

Then run `cd frontend && npm install && npm run dev`. The FastAPI chat endpoint still requires an operator-configured OpenAI-compatible endpoint for local compatibility; it is not used by the Cloudflare deployment.

## Quota policy

`FREE_CHAT_REQUESTS_PER_DAY` defaults to `100`. The Worker records UTC-day request usage in D1 and returns `429 FREE_QUOTA_EXCEEDED` after the cap. It never switches to a paid model/provider. The default is an application-level request quota, not a guarantee of Cloudflare account-wide free billing; check Cloudflare's current plan, AI limits and account usage before public launch.

## Voice readiness

The agent is deployed from `voice-agent/` with `lk agent deploy`; see [`voice-agent/README.md`](voice-agent/README.md). The Worker needs `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` as secrets, and the agent needs the same credentials plus `LIVEKIT_URL` and `CIVIC_SENSES_API_URL` in its environment. The API key/secret pair must match the LiveKit project exactly — a stale secret produces `401 invalid token` when the browser connects. Validate microphone permissions, reconnects, interruptions, audio playback, and English/Hindi/Telugu quality on real mobile and desktop browsers before calling voice production-ready.


## In-app form details and voice

The Government Forms and Documents catalogues open each catalogue entry inside Civic Senses using **View details**. The app does not send users to an external website when they select a catalogue row. The detail view only displays fields and notes present in the catalogue and clearly says when verified eligibility, a downloadable PDF, or a complete checklist is not available.

Voice runs on **LiveKit real-time WebRTC**: `livekit-client` in the browser and the Python agent in `voice-agent/` on LiveKit Cloud. The Worker mints a short-lived room token at `/api/voice/token` and dispatches the `civic-senses-agent`. STT is Deepgram Nova-3 in the selected language, the LLM is Gemma on LiveKit Inference, and TTS is Cartesia Sonic. The agent transcribes and replies **only in the language selected in the header** (English, Hindi or Telugu) — Nova-3 must not be left on `multi`, because `multi` covers Hindi but not Telugu.

### Fill a government form by voice

1. Open **Government Forms → Death Registration Application Form → Fill this form by voice**.
2. The agent asks for each field printed on the official CDMA form — deceased's name, date of death, sex, parents' names, place of death, number of copies, courier choice, applicant address, telephone — and records every answer as it is spoken.
3. The draft appears on screen, editable, and nothing is submitted anywhere.
4. **Download filled form PDF** prints the answers into the blanks of the real CDMA form (both pages). Rows the citizen did not give stay blank so they can be handwritten.


## Self-hosted LiveKit real-time voice

See [README-SELF-HOSTED-LIVEKIT.md](README-SELF-HOSTED-LIVEKIT.md) and [cloud-deploy/README.md](cloud-deploy/README.md) for the cloud VPS deployment. LiveKit Server and the Python agent runtime are self-hosted; STT/TTS/LLM use hosted Deepgram, Cartesia and Cloudflare Workers AI services. Use `cloud-deploy/deploy-agent.sh` after completing `cloud-deploy/.env` to validate and start the agent container.

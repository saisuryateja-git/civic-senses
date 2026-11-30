import json, os, uuid
from pathlib import Path
from typing import Optional
import httpx
from fastapi import FastAPI, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from .config import settings

ROOT = Path(__file__).resolve().parent.parent
FORMS = json.loads((ROOT / "data" / "forms.json").read_text())
UPLOADS = ROOT / "uploads"
UPLOADS.mkdir(exist_ok=True)
app = FastAPI(title=settings.app_name, version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=[x.strip() for x in settings.cors_origins.split(",")], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=6000)
    language: str = "en"
    history: list[dict] = []

SYSTEM = """You are Civic Senses, a patient civic-help assistant for Indian citizens. Explain in simple everyday language. Supported languages: English, Hindi, Telugu. Ask only one necessary question at a time. Use the supplied form catalogue as source references, not proof of current eligibility or fees. Never invent official rules, fees, deadlines, documents, or form versions. Tell users to verify with the issuing authority when uncertain. Never request OTPs, passwords, or full Aadhaar numbers. Never claim an application was submitted. Always require citizen review and explicit confirmation before any consequential action."""

@app.get("/api/health")
def health():
    return {"status":"ok", "ai_configured":bool(settings.ai_base_url and settings.ai_api_key and settings.ai_model), "livekit_configured":bool(settings.livekit_url and settings.livekit_api_key and settings.livekit_api_secret)}

@app.get("/api/forms")
def list_forms(q: Optional[str] = None, category: Optional[str] = None, state: Optional[str] = None):
    items = FORMS
    if q:
        needle=q.lower(); items=[f for f in items if needle in (f['name']+' '+f.get('notes','')+' '+f['category']).lower()]
    if category: items=[f for f in items if f['category'].lower()==category.lower()]
    if state: items=[f for f in items if f['state'].lower()==state.lower()]
    return {"items":items, "count":len(items)}

@app.post("/api/chat")
async def chat(body: ChatRequest):
    if not (settings.ai_base_url and settings.ai_api_key and settings.ai_model):
        raise HTTPException(503, "Cloud AI is not configured by the application operator yet.")
    catalogue = "\n".join(f"- {f['name']} | {f['state']} | {f['source_url']} | {f['status']}" for f in FORMS)
    messages=[{"role":"system","content":SYSTEM+"\nSelected language: "+body.language+"\nAvailable form sources:\n"+catalogue}]
    for m in body.history[-10:]:
        if m.get("role") in ("user","assistant") and isinstance(m.get("content"),str): messages.append({"role":m['role'],"content":m['content'][:6000]})
    messages.append({"role":"user","content":body.message})
    url=settings.ai_base_url.rstrip("/")
    if not url.endswith("/chat/completions"): url += "/chat/completions"
    try:
        async with httpx.AsyncClient(timeout=45) as client:
            res=await client.post(url,headers={"Authorization":f"Bearer {settings.ai_api_key}"},json={"model":settings.ai_model,"messages":messages,"temperature":0.3})
            res.raise_for_status(); data=res.json()
        return {"reply":data["choices"][0]["message"]["content"]}
    except httpx.HTTPError as e:
        raise HTTPException(502, f"Cloud AI provider request failed: {str(e)[:180]}")

@app.post("/api/documents")
async def upload_document(file: UploadFile = File(...)):
    allowed={"application/pdf","image/jpeg","image/png","image/webp"}
    if file.content_type not in allowed: raise HTTPException(415,"Upload a PDF, JPG, PNG or WEBP file.")
    data=await file.read(settings.max_upload_mb*1024*1024+1)
    if len(data)>settings.max_upload_mb*1024*1024: raise HTTPException(413,"File is too large.")
    suffix=Path(file.filename or "upload").suffix[:10]
    name=f"{uuid.uuid4().hex}{suffix}"
    (UPLOADS/name).write_bytes(data)
    # OCR is intentionally not faked. Add and configure a cloud OCR provider before production use.
    return {"document_id":name,"filename":file.filename,"status":"uploaded","message":"Document received. OCR provider must be configured by the application operator before text extraction is available."}

@app.get("/api/voice/token")
async def voice_token():
    if not (settings.livekit_url and settings.livekit_api_key and settings.livekit_api_secret):
        raise HTTPException(503,"Voice service is not configured by the application operator yet.")
    try:
        from livekit import api
        identity=f"citizen-{uuid.uuid4().hex[:12]}"
        token=api.AccessToken(settings.livekit_api_key, settings.livekit_api_secret).with_identity(identity).with_name("Civic Senses Citizen").with_grants(api.VideoGrants(room_join=True, room=f"civic-{uuid.uuid4().hex[:10]}", can_publish=True, can_subscribe=True)).to_jwt()
        return {"url":settings.livekit_url,"token":token}
    except ImportError:
        raise HTTPException(503,"Install the LiveKit server SDK in the backend deployment to enable voice sessions.")

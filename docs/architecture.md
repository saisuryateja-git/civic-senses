# Civic Senses architecture (Cloudflare target)

```text
Citizen phone / tablet / desktop browser
  └── React + Vite UI (Cloudflare Worker static assets)
      ├── HTTPS API → Cloudflare Worker
      │   ├── Workers AI (chat inference; no paid fallback)
      │   ├── D1 (Telangana forms catalogue + daily free-quota counters)
      │   └── R2 private bucket (document upload objects)
      └── Microphone / speaker ↔ LiveKit WebRTC room
                              └── LiveKit Agents worker (separate deployment)
                                  └── STT / agent orchestration / TTS
```

## Eight civic-agent responsibilities

1. Intent classification
2. Civic Mentor (one question at a time)
3. RAG / official-source review
4. Form Intelligence
5. Document Intelligence (OCR is not connected yet)
6. Rejection Shield (checks omissions/inconsistencies; not legal validation)
7. Application Journey
8. Response Composer

These are eight named responsibilities in a shared orchestration prompt, not eight independent model deployments.

## Storage and safety

- D1 seeds the original `backend/data/forms.json` records; URLs remain official-source pointers.
- R2 stores uploaded files privately. The Worker returns an opaque document ID, not a public URL.
- The starter has no citizen login/authorization, malware scanning, retention scheduler or OCR. Add those before collecting real identity documents.
- Workers AI quota is enforced in D1 by UTC date. At the configured daily limit the API returns 429; there is no paid fallback.
- LiveKit room tokens are short-lived and generated server-side. Keep API key/secret in Worker secrets.

## Status

Cloudflare API, AI binding, D1 catalogue/quota, R2 upload and LiveKit token/client connection scaffolding are implemented. LiveKit agent deployment, OCR, auth, security hardening and multilingual end-to-end testing remain operator tasks. Do not label the voice pipeline production-ready until those tests pass.

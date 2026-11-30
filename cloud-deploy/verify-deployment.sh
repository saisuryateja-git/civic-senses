#!/usr/bin/env bash
set -euo pipefail
if [[ $# -lt 1 ]]; then echo "Usage: $0 https://your-civic-senses-worker.workers.dev" >&2; exit 2; fi
BASE="${1%/}"
echo "Checking Civic Senses API health..."
curl --fail --silent --show-error "$BASE/api/health" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(json.dumps({"status":d.get("status"),"livekit_configured":d.get("livekit_configured")}, indent=2)); assert d.get("status")=="ok" and d.get("livekit_configured") is True'
echo "Checking token endpoint (only response status is shown; token is not printed)..."
code="$(curl --silent --output /dev/null --write-out '%{http_code}' "$BASE/api/voice/token?language=en")"
if [[ "$code" != "200" ]]; then echo "Voice token endpoint returned HTTP $code; check Cloudflare Worker secrets and deployment." >&2; exit 1; fi
echo "Voice token endpoint returned HTTP 200. Do not paste the token response into chat."

#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/cloud-deploy"
if [[ ! -f .env ]]; then
  echo "Missing cloud-deploy/.env. Copy .env.example to .env and fill in the secrets first." >&2
  exit 1
fi
if ! command -v docker >/dev/null 2>&1; then
  echo "Docker Engine is required on this Ubuntu VPS." >&2
  exit 1
fi
if ! docker compose version >/dev/null 2>&1; then
  echo "Docker Compose plugin is required." >&2
  exit 1
fi
# Fail early for obvious placeholders without printing secret values.
python3 - <<'PY'
from pathlib import Path
required = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN", "CIVIC_SENSES_API_URL", "DEEPGRAM_API_KEY", "CARTESIA_API_KEY", "CARTESIA_VOICE_EN", "CARTESIA_VOICE_HI", "CARTESIA_VOICE_TE"]
values = {}
for raw in Path('.env').read_text().splitlines():
    line = raw.strip()
    if not line or line.startswith('#') or '=' not in line: continue
    key, value = line.split('=', 1)
    values[key.strip()] = value.strip().strip('"').strip("'")
missing = [k for k in required if not values.get(k) or 'replace-with' in values[k].lower() or 'your_' in values[k].lower() or 'example.com' in values[k].lower()]
if missing:
    raise SystemExit('Fill these .env entries before deploying: ' + ', '.join(missing))
if not values['LIVEKIT_URL'].startswith('wss://'):
    raise SystemExit('LIVEKIT_URL must start with wss://')
if values['CIVIC_SENSES_API_URL'].rstrip('/').endswith('/api'):
    raise SystemExit('CIVIC_SENSES_API_URL must be the Worker origin without /api')
PY
docker compose -f docker-compose.agent.yml up -d --build
echo "Agent container deployed. Recent logs:"
docker compose -f docker-compose.agent.yml logs --tail=80 civic-senses-agent

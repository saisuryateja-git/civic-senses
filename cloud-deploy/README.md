# Civic Senses — self-hosted LiveKit + Python voice agent

This deployment runs **LiveKit Server and the LiveKit Python Agents worker on your own Linux VPS**. The existing Civic Senses React frontend connects to that server over WebRTC. The Cloudflare Worker issues short-lived room tokens and explicitly dispatches `civic-senses-agent` when a room is created.

## Architecture

- Browser: `livekit-client` publishes the citizen microphone and plays the agent's audio track.
- LiveKit Server: self-hosted open-source SFU, installed using LiveKit's official VM configuration generator (Docker + Caddy + TLS/TURN configuration).
- Python agent: self-hosted `livekit-agents` worker, running in Docker on the VPS.
- STT: Deepgram Nova-3 multilingual streaming (English/Hindi/Telugu).
- LLM: Cloudflare Workers AI via its OpenAI-compatible API, using the same Llama 3.1 8B model family as Civic Senses.
- TTS: Cartesia Sonic 3, which lists Hindi and Telugu among its supported languages.
- Government catalogue: agent fetches the live Telangana forms catalogue from the existing Civic Senses Worker when a voice session starts.

**Important distinction:** LiveKit Server and the Python agent runtime are self-hosted. Deepgram, Cloudflare Workers AI, and Cartesia are hosted inference APIs and require their own credentials/usage billing or quotas. The current project already uses Cloudflare Workers AI for its text chat. This bundle does not pretend that the hosted speech providers are self-hosted. If you require every model to run on the VPS too, STT/TTS/LLM need a separate local-model deployment and substantially more compute.

## Cloud VM prerequisites

Recommended starting point for a small pilot:

- Ubuntu 24.04 LTS, x86-64.
- 4 vCPU, 8 GB RAM, 50 GB SSD, static public IPv4.
- A domain/subdomain you control, e.g. `lk.example.com`.
- DNS `A` record for that hostname pointing to the VPS public IPv4.
- Firewall access for HTTPS/TLS and LiveKit's WebRTC UDP media ports. Use the exact firewall rules emitted by the official generator for the generated configuration.
- Docker Engine and Docker Compose plugin.

LiveKit's self-hosted VM guide requires a domain and DNS record and uses its official generator to produce Docker Compose, LiveKit, Redis, Caddy and startup configuration. See: https://docs.livekit.io/transport/self-hosting/vm/ .

## 1. Generate and install LiveKit Server on the VPS

SSH into the Ubuntu VPS, install Docker Engine + Compose if not already present, clone/copy this Civic Senses project, then:

```bash
cd civic-senses/cloud-deploy
chmod +x generate-livekit-config.sh
./generate-livekit-config.sh
```

The official generator prompts for the LiveKit hostname (for example `lk.example.com`) and creates a domain-named folder under `generated/`. Inspect the generated files. Follow the official VM guide's generated startup script/cloud-init instructions. On a normal Ubuntu VM, run the generated `init_script.sh` with sudo:

```bash
cd generated/<your-livekit-hostname>
sudo ./init_script.sh
```

The generated installer configures the LiveKit server, Redis, Caddy TLS and networking. Do not expose the raw LiveKit API secret publicly. The generator output contains the LiveKit API key/secret pair in `livekit.yaml`; use those exact values in the next steps.

## 2. Configure and start the Python agent

From the VPS project checkout:

```bash
cd civic-senses/cloud-deploy
cp .env.example .env
nano .env
```

Set these values in `.env`:

- `LIVEKIT_URL=wss://lk.example.com` (your actual generated hostname)
- `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` from the generated `livekit.yaml`
- `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (token needs Workers AI Read permission)
- `DEEPGRAM_API_KEY`
- `CARTESIA_API_KEY`
- `CIVIC_SENSES_API_URL` to your existing Worker origin (no `/api` suffix)
- Optional language-specific Cartesia voice IDs. Set all three voice IDs explicitly in `.env` to Cartesia voices verified for Sonic 3 and the selected language. The deployment script refuses placeholder IDs.

Then deploy the worker using the validation script:

```bash
./deploy-agent.sh
docker compose -f docker-compose.agent.yml logs -f
```

The script checks required settings without printing secrets, builds the Python agent image, and starts the worker with a restart policy. The agent establishes an outbound WebSocket to LiveKit; it does not need a public inbound port.

The agent makes an outbound WebSocket connection to LiveKit and does not need an inbound public port. The Docker service is configured to restart automatically and allow active sessions time to drain on shutdown.

## 3. Configure the existing Cloudflare Worker to issue LiveKit tokens

The Cloudflare Worker must use the same LiveKit hostname/key/secret as the VPS server. From the existing `cloudflare/` directory in your project:

```bash
cd ../cloudflare
npm install
npx wrangler secret put LIVEKIT_URL
npx wrangler secret put LIVEKIT_API_KEY
npx wrangler secret put LIVEKIT_API_SECRET
npx wrangler deploy
```

Enter each value only at Wrangler's secure prompt. `LIVEKIT_URL` must be `wss://...`, not `http://...`.

**Preserve your existing `cloudflare/wrangler.toml` D1 `database_id` and R2 bucket settings.** Do not deploy a file where the D1 ID is still the literal `REPLACE_WITH_D1_DATABASE_ID` placeholder. If the current project has a real ID, keep it.

The updated Worker token endpoint attaches an explicit `civic-senses-agent` dispatch and the selected `en`, `hi`, or `te` language as job metadata. A unique room is generated for each token, which is important because token-based agent dispatch is applied only when the room is first created.

## 4. Build and deploy the frontend

The frontend now connects to LiveKit directly instead of using browser speech recognition. Build and deploy the existing Cloudflare Worker assets:

```bash
cd ../frontend
npm install
npm run build
cd ../cloudflare
npx wrangler deploy
```

If your deployment uses a separate frontend hosting provider, publish the newly built `frontend/dist` directory there instead. Ensure `/api/voice/token` still routes to the updated Cloudflare Worker.

## 5. Verify

1. Open the deployed Civic Senses website over HTTPS.
2. Choose English, Hindi or Telugu before starting voice.
3. Press **Tap and Speak** and allow microphone access.
4. The browser requests `/api/voice/token?language=<en|hi|te>`, connects to `wss://...`, and publishes microphone audio.
5. The token dispatches `civic-senses-agent`; the agent joins, greets the citizen, listens and speaks back.
6. Check agent logs on the VPS:

```bash
docker compose -f docker-compose.agent.yml logs --tail=200 civic-senses-agent
```

Check the LiveKit server status using the generated systemd service and Docker Compose files from the generator output. You can also verify the Cloudflare token endpoint without printing its JWT:

```bash
./verify-deployment.sh https://YOUR_CIVIC_SENSES_WORKER.workers.dev
```

## 6. Secrets and operational notes

- Never commit `cloud-deploy/.env`, generated LiveKit secrets, Cloudflare API tokens, Deepgram keys or Cartesia keys.
- Keep the LiveKit API secret only on the VPS and in Cloudflare Worker secrets. Never put it in frontend variables.
- The Cloudflare API token should be scoped to Workers AI access only.
- Voice requests call Cloudflare Workers AI directly from the agent. They do not currently increment the existing D1 daily chat quota used by `/api/chat`; add a separate voice quota/rate limiter before public launch.
- The agent receives the selected UI language at connection time. To switch language mid-call, disconnect and reconnect after selecting the new language.
- The model pipeline uses Deepgram and Cartesia hosted APIs. LiveKit Server and the Python agent process are self-hosted, but speech recognition and speech synthesis are not self-hosted in this configuration. Review provider data-processing terms and pricing before using citizen-sensitive audio. Do not ask callers to speak OTPs, passwords or full Aadhaar numbers.
- For a public production launch, add abuse protection/rate limits to `/api/voice/token`, monitoring/alerts, backups, and a tested upgrade/rollback plan.

## Official references

- LiveKit self-hosting overview: https://docs.livekit.io/transport/self-hosting/
- LiveKit VM deployment: https://docs.livekit.io/transport/self-hosting/vm/
- LiveKit self-hosted agent deployment: https://docs.livekit.io/deploy/custom/deployments/
- Agent dispatch from access tokens: https://docs.livekit.io/agents/server/agent-dispatch/
- Cloudflare Workers AI OpenAI-compatible endpoint: https://developers.cloudflare.com/workers-ai/configuration/open-ai-compatibility/
- Deepgram language support: https://developers.deepgram.com/docs/models-languages-overview/
- Cartesia Sonic 3 language support: https://docs.livekit.io/agents/models/tts/cartesia/


## Resource sizing and production scope

Start with at least 4 vCPU, 8 GB RAM and 50 GB SSD for a small pilot, then load-test with your expected concurrent callers. LiveKit's own guidance recommends 4 cores and 8 GB as a starting point for many voice-agent deployments; actual needs vary by plugins and concurrency. The agent has a 10-minute shutdown grace period so active conversations can drain. This package is a deployable pilot stack, not a completed security certification: add token-endpoint rate limiting, authentication/authorization for sensitive documents, malware scanning, retention/deletion policies, monitoring, backups and an incident-response process before public launch.

# Self-hosted LiveKit deployment

The cloud VPS deployment guide is [`cloud-deploy/README.md`](cloud-deploy/README.md). It covers the official LiveKit VM generator, DNS/firewall, the Python agent Docker service, Cloudflare Worker token dispatch, secret setup, deployment validation and operations.

**Self-hosted components:** LiveKit Server and the LiveKit Agents Python worker. **Hosted inference dependencies:** Deepgram Nova-3 (STT), Cartesia Sonic 3 (TTS), and Cloudflare Workers AI (LLM). These require provider credentials and may incur charges. The model providers are not bundled or represented as self-hosted.

# Civic Senses LiveKit Python Agent

This is the self-hosted LiveKit Agents worker. It registers the explicit dispatch name `civic-senses-agent`, receives the selected language from room job metadata, loads the live Telangana catalogue from the Civic Senses Worker, and runs a real-time STT → LLM → TTS session.

- STT: Deepgram Nova-3 multilingual (`language=multi`, including Hindi and Telugu).
- LLM: Cloudflare Workers AI through its OpenAI-compatible Chat Completions endpoint.
- TTS: Cartesia Sonic 3 with language selected as English, Hindi or Telugu.

The worker is deployed as a Docker container on your own VPS. See [`../cloud-deploy/README.md`](../cloud-deploy/README.md) for the full LiveKit Server + agent setup.

Required environment variables are documented in `../cloud-deploy/.env.example`. Keep all keys on the server; never put them in the React frontend.

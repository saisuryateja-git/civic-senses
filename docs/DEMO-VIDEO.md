# Civic Senses — 2 minute demo video script

Record with QuickTime (File → New Screen Recording) or OBS, include the microphone,
and keep the browser at https://civic-senses.akkalasaisuryateja.workers.dev.

## Before you press record

- Chrome, microphone allowed, volume up.
- Switch the header to **తెలుగు** (or **हिन्दी**) so the one-language behaviour is obvious.
- Keep these tabs ready: the app, and `cloud.livekit.io` → Agents (to show the running agent for 2 seconds).
- Have sample answers ready so you don't pause: deceased name, date of death, sex, father's name,
  mother's name, hospital name, number of copies, courier Yes + address, your name and address, phone.

## Script

**0:00 – 0:15 — What it is**

> "This is Civic Senses — a voice assistant that helps a citizen fill a Telangana government form
> in their own language. It runs on Cloudflare Workers with a LiveKit voice agent."

Show the home screen, then the language buttons.

**0:15 – 0:35 — Pick the form**

Open **Government Forms → Death Registration Application Form**. Say:

> "Every row here comes from the official Telangana catalogue, with the department and source link —
> the app doesn't invent forms."

Click **Fill this form by voice**. Wait for "LiveKit: Connected / Voice agent: Joined / Agent audio: Received".

**0:35 – 1:35 — Speak to it (the core of the demo)**

Say the agent's first question out loud if you like, then answer only in Telugu/Hindi. Example flow:

> "Deceased name: Ramaiah Goud. Date of death: 12 August 2024. Male. Father: Venkaiah Goud.
> Mother: Lakshmamma. Place of death: hospital — Gandhi Hospital, Secunderabad. Two copies.
> Courier: yes — Plot 12, Nacharam, Hyderabad, 500076. Applicant: Suresh Goud, Musheerabad.
> Phone: 9876543210."

While it talks, point at the transcript bubbles and say:

> "Speech-to-text, the model and the voice all run in the language selected at the top —
> it transcribes and answers in Telugu only, it doesn't switch languages mid-sentence."

**1:35 – 1:55 — The draft and the PDF**

When the draft card appears, scroll it and say:

> "These are the answers it captured, and I can correct any of them before downloading.
> Nothing has been submitted."

Click **Download filled form PDF**, open the downloaded file and say:

> "This is the actual CDMA application form, not a summary — the answers are printed in the right
> blanks, and rows I didn't answer are left blank so I can write them by hand."

**1:55 – 2:00 — Close**

> "Voice in, official form out. Built with Cloudflare Workers, Workers AI, D1, R2 and LiveKit —
> code is on GitHub."

## Facts worth stating (all true of this build)

- The form PDF is the real CDMA "Application for Death Certificate", both pages, filled client-side.
- The draft is never uploaded or submitted: it travels from the agent to the browser only.
- The app says out loud that it is not an application submission and points to MeeSeva/department.
- STT, LLM and TTS use LiveKit Inference (Deepgram Nova-3, Gemma, Cartesia Sonic).
- No OTPs, passwords or Aadhaar numbers are ever requested by the agent.

## Avoid saying

- "It submits your application", "it is legally verified", "OCR reads your documents" — none of these are implemented.
- "Production ready" — the voice path is a working demo, not a hardened service.

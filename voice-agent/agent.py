"""Civic Senses multilingual real-time voice agent for a self-hosted LiveKit server."""
from __future__ import annotations

import json
import os

import httpx
from livekit import agents
from livekit.agents import (
    Agent,
    AgentServer,
    AgentSession,
    JobContext,
    RunContext,
    cli,
    function_tool,
    inference,
)


AGENT_NAME = "civic-senses-agent"
API_ROOT = os.getenv("CIVIC_SENSES_API_URL", "").rstrip("/")
# LiveKit Inference TTS requires an explicit Cartesia voice ID (voice="" fails).
# The fallback is the voice used in LiveKit's own Sonic 3 examples; override per language in .env.
DEFAULT_CARTESIA_VOICE = "9626c31c-bec5-4cca-baa8-f8ba9e84c8bc"
LANGUAGES = {
    "en": ("English", os.getenv("CARTESIA_VOICE_EN") or DEFAULT_CARTESIA_VOICE),
    "hi": ("Hindi", os.getenv("CARTESIA_VOICE_HI") or DEFAULT_CARTESIA_VOICE),
    "te": ("Telugu", os.getenv("CARTESIA_VOICE_TE") or DEFAULT_CARTESIA_VOICE),
}

# Field lists must match the rows printed on the official form template in
# frontend/src/formTemplates.ts so collected answers land in the right blanks.
FORM_GUIDES = {
    "death certificate": {
        "first_question": "the deceased's name",
        "fields": (
            "circle_locality, date_of_death, deceased_name, deceased_sex, father_name, mother_name, "
            "place_of_death, hospital_name, house_address, other_place, copies_required, "
            "courier_yes_no, courier_address, applicant_name_address, telephone"
        ),
        "order": (
            "Ask in this order: the deceased's full name, date of death, sex of the deceased, father's name, "
            "mother's name, and the place of death. For the place, first ask whether it was a hospital, a "
            "house, or another place, then collect only the matching detail (hospital_name, house_address or "
            "other_place). Then ask how many copies are required (copies_required) and whether the certificate "
            "is needed by courier, answered Yes or No (courier_yes_no). Only if yes, ask for the courier name "
            "and address with PIN code (courier_address). Finally ask for the applicant's name and address "
            "(applicant_name_address) and a telephone number (telephone)."
        ),
    },
}


def find_form_guide(form_name: str):
    """Returns the official-form field guide for a selected form, if one exists."""
    lowered = (form_name or "").lower()
    for name, guide in FORM_GUIDES.items():
        if name in lowered:
            return guide
    return None


BASE_INSTRUCTIONS = """You are Civic Senses, a patient civic-help voice assistant for Indian citizens.
Help citizens understand Telangana government forms, certificates, schemes and services.
Speak in the selected language: {language_name}. Keep answers short, clear and conversational.
Ask only one question at a time. Treat the supplied catalogue as source references, not proof
of current eligibility, fees, deadlines or document requirements. Never invent government
rules, fees, deadlines, required documents or form versions. Tell citizens to confirm uncertain
information with the issuing department or MeeSeva. Never request OTPs, passwords or full
Aadhaar numbers. Never claim that you submitted an application. Do not claim OCR or legal
verification has happened unless a connected service actually performed it. Be respectful,
accessible and patient.

Language rule: speak ONLY {language_name}. Never answer in two languages, never repeat a
sentence in another language, never mix scripts in one sentence, and never translate the
reply. If the citizen speaks a different language, still reply only in {language_name} and
mention the language buttons at the top of the screen. Proper nouns (names, places) stay as
the citizen said them."""

async def load_form_catalogue() -> str:
    if not API_ROOT or "YOUR_WORKER" in API_ROOT:
        return "Civic Senses API URL is not configured; do not invent form records."
    try:
        async with httpx.AsyncClient(timeout=12) as client:
            response = await client.get(f"{API_ROOT}/api/forms", params={"state": "Telangana"})
            response.raise_for_status()
            payload = response.json()
        items = payload.get("items", []) if isinstance(payload, dict) else []
        lines = []
        for item in items[:50]:
            lines.append(
                "- {name} | category: {category} | department: {department} | "
                "language: {language} | status: {status} | source: {source_url} | notes: {notes}".format(
                    name=item.get("name", ""), category=item.get("category", ""),
                    department=item.get("department", ""), language=item.get("language", ""),
                    status=item.get("status", ""), source_url=item.get("source_url", ""),
                    notes=item.get("notes", ""),
                )
            )
        return "\n".join(lines) if lines else "The catalogue returned no entries. Do not invent form records."
    except Exception as exc:  # noqa: BLE001 - log the failure but keep the agent available
        print(f"Civic Senses catalogue fetch failed: {type(exc).__name__}: {exc}", flush=True)
        return "The live forms catalogue could not be loaded. Do not invent form names or details."

class CivicSensesAgent(Agent):
    """Voice agent that can collect form details and push a reviewable draft to the browser."""

    def __init__(self, instructions: str, room, form_name: str, language: str) -> None:
        super().__init__(instructions=instructions)
        self._room = room
        self._form_name = form_name
        self._language = language
        self._answers: dict[str, str] = {}

    @function_tool()
    async def record_form_answer(self, context: RunContext, field: str, value: str) -> str:
        """Save one detail the citizen gives for their form draft.

        Call this as soon as the citizen states a detail, before asking the next question.

        Args:
            field: Short snake_case label. When a form is being prepared, use exactly the
            field names given for that form; otherwise for example full_name,
            date_of_birth, address, district, mobile_number, purpose.
            value: The detail exactly as the citizen said it.
        """
        self._answers[field.strip() or "detail"] = value.strip()
        return f"Saved {field}. {len(self._answers)} detail(s) recorded so far."

    @function_tool()
    async def publish_form_draft(self, context: RunContext) -> str:
        """Send the recorded details to the citizen's screen for review and PDF download.

        Call this only after the citizen has given a name and at least one other detail.
        """
        if not self._answers:
            return "No details have been recorded yet, so there is nothing to send."
        payload = json.dumps(
            {
                "type": "form_draft",
                "form_name": self._form_name or "Government form draft",
                "answers": self._answers,
                "language": self._language,
            },
            ensure_ascii=False,
        ).encode("utf-8")
        await self._room.local_participant.publish_data(payload, reliable=True, topic="civic.form")
        return "Draft sent to the citizen's screen. Ask them to review it and download the PDF."


server = AgentServer()

@server.rtc_session(agent_name=AGENT_NAME)
async def civic_senses_voice(ctx: JobContext) -> None:
    """Join the dispatched room and run a multilingual STT -> LLM -> TTS session."""
    try:
        metadata = json.loads(getattr(ctx.job, "metadata", "") or "{}")
    except (TypeError, ValueError):
        metadata = {}

    language = metadata.get("language", "en")
    if language not in LANGUAGES:
        language = "en"
    language_name, voice_id = LANGUAGES[language]
    form_name = str(metadata.get("form") or "").strip()[:120]
    print(
        f"Civic Senses voice job starting: language={language} "
        f"tts_voice_configured={bool(voice_id)} form={form_name or 'none'}",
        flush=True,
    )
    print(f"Civic Senses language locked to {language_name} ({language})", flush=True)

    catalogue = await load_form_catalogue()
    # Deepgram Nova-3's "multi" mode covers only en/es/fr/de/hi/ru/pt/ja/it/nl, so Telugu audio
    # was being forced into Hindi or English. Transcribe the selected language only.
    session = AgentSession(
        stt=inference.STT(model="deepgram/nova-3", language=language),
        llm=inference.LLM(model="google/gemma-4-31b-it"),
        tts=inference.TTS(model="cartesia/sonic-3", voice=voice_id, language=language),
    )

    instructions = BASE_INSTRUCTIONS.format(language_name=language_name)
    instructions += "\n\nTelangana catalogue returned by Civic Senses API:\n" + catalogue
    greeting = f"Greet the citizen briefly in {language_name} and ask what government service they need help with."

    if form_name:
        guide = find_form_guide(form_name)
        instructions += (
            "\n\nThe citizen opened this session to prepare a draft for the form: "
            + form_name
            + ". Collect only the details needed for that form, one question at a time, and call "
            "record_form_answer after each answer. Never ask for Aadhaar numbers, OTPs, "
            "passwords or full bank details. Once you have a name and at least one other detail, "
            "call publish_form_draft, then tell the citizen the draft is on screen for review and "
            "PDF download. Make clear it is not a submitted application."
        )
        if guide:
            instructions += (
                "\n\nThis is an official printed application form. Use exactly these snake_case field "
                "names with record_form_answer: " + guide["fields"] + ". " + guide["order"]
                + " Read each detail back before moving on, and do not skip a field without asking. "
                "Store real values: turn a relative date such as 'yesterday' or 'last Monday' into the "
                "actual date before calling record_form_answer, and keep numbers as digits. "
                "If the citizen does not know a detail, say it can be written by hand on the form and move on."
            )
            greeting = (
                f"Greet the citizen briefly in {language_name}, confirm you will help fill the "
                f"{form_name} application, and ask for {guide['first_question']} first."
            )
        else:
            instructions += (
                " Typical details: full_name, date_of_birth, address, district, mobile_number, purpose."
            )
            greeting = (
                f"Greet the citizen briefly in {language_name}, confirm you will help prepare a draft for "
                f"{form_name}, and ask for their full name first."
            )

    session_agent = CivicSensesAgent(
        instructions=instructions,
        room=ctx.room,
        form_name=form_name,
        language=language,
    )
    await session.start(room=ctx.room, agent=session_agent)
    await session.generate_reply(instructions=greeting)

if __name__ == "__main__":
    cli.run_app(server)

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, FileText, HelpCircle, LoaderCircle, Mic, Send, UploadCloud } from 'lucide-react';
import { Room, RoomEvent, Track } from 'livekit-client';
import { downloadDraftPdf, downloadFilledFormPdf, hasFormTemplate } from './pdf';

const API = 'https://civic-senses.akkalasaisuryateja.workers.dev/api';
type Lang = 'en' | 'hi' | 'te';
type Mode = 'home' | 'forms' | 'formDetail' | 'documents' | 'chat';
type FormItem = { id: string; name: string; category: string; state: string; department: string; language: string; source_url: string; detail_url?: string; status: string; notes: string };
type Message = { role: 'user' | 'assistant'; content: string };
type Turn = { id: string; role: 'user' | 'assistant'; text: string; final: boolean };
type FormDraft = { formName: string; fields: { label: string; value: string }[] };

const copy = {
  en: { hello: 'Hello! How can I help you today?', sub: 'You can speak to me in your own language.', speak: 'Tap and Speak', photo: 'Upload a document', type: 'Type instead', choose: 'Choose what you need help with.', safe: 'Never tell anyone your OTP or password.', placeholder: 'Type your question in your language…', send: 'Send', listening: 'Listening… Speak naturally', thinking: 'Understanding your request…', stop: 'Stop listening', forms: 'Government Forms', cert: 'Certificates', schemes: 'Government Schemes', apps: 'Applications', docs: 'Documents', other: 'Other Help', back: 'Back', find: 'Find official forms and services', search: 'Search forms or services…', open: 'Open official source', documentsTitle: 'Your documents', documentsIntro: 'Upload a PDF or image to keep it with this session workflow. The service stores the file securely when the Cloudflare backend is connected.', upload: 'Choose PDF or image', supported: 'PDF, JPG, PNG or WEBP · maximum 12 MB', noOcr: 'Important: text extraction (OCR) is not enabled. Uploading a file does not mean its contents have been read or checked.', sources: 'Official form and service sources', sourcesNote: 'These are source links from the supplied Telangana catalogue. Check the latest version and requirements with the issuing authority.', noResults: 'No matching forms found.', uploadReady: 'Choose a document to upload.', uploadBusy: 'Uploading…', uploadDone: 'Upload complete', schemesPrompt: 'Help me understand government schemes in Telangana. Ask what you need to know, and use official sources only.', appsPrompt: 'Help me understand how to apply for a government service in Telangana. Ask one question at a time and do not claim to submit anything.', otherPrompt: 'I need help with a government service in Telangana.' },
  hi: { hello: 'नमस्ते! आज मैं आपकी क्या मदद करूँ?', sub: 'आप अपनी भाषा में बात कर सकते हैं।', speak: 'बोलने के लिए टैप करें', photo: 'दस्तावेज़ अपलोड करें', type: 'लिखकर पूछें', choose: 'अपनी ज़रूरत की सहायता चुनें।', safe: 'अपना OTP या पासवर्ड किसी को न बताएं।', placeholder: 'अपना सवाल लिखें…', send: 'भेजें', listening: 'सुन रहा हूँ… बोलिए', thinking: 'आपकी बात समझ रहा हूँ…', stop: 'सुनना बंद करें', forms: 'सरकारी फॉर्म', cert: 'प्रमाण पत्र', schemes: 'सरकारी योजनाएँ', apps: 'आवेदन', docs: 'दस्तावेज़', other: 'अन्य सहायता', back: 'वापस', find: 'आधिकारिक फॉर्म और सेवाएँ खोजें', search: 'फॉर्म या सेवा खोजें…', open: 'आधिकारिक स्रोत खोलें', documentsTitle: 'आपके दस्तावेज़', documentsIntro: 'PDF या तस्वीर अपलोड करें।', upload: 'PDF या तस्वीर चुनें', supported: 'PDF, JPG, PNG या WEBP · अधिकतम 12 MB', noOcr: 'ध्यान दें: OCR उपलब्ध नहीं है। फ़ाइल अपलोड होने का अर्थ यह नहीं है कि उसकी सामग्री पढ़ी या जाँची गई है।', sources: 'आधिकारिक फॉर्म और सेवा स्रोत', sourcesNote: 'नवीनतम जानकारी संबंधित सरकारी विभाग से जाँचें।', noResults: 'कोई फॉर्म नहीं मिला।', uploadReady: 'अपलोड करने के लिए दस्तावेज़ चुनें।', uploadBusy: 'अपलोड हो रहा है…', uploadDone: 'अपलोड पूरा हुआ', schemesPrompt: 'तेलंगाना की सरकारी योजनाओं के बारे में आधिकारिक स्रोतों के आधार पर समझाएँ।', appsPrompt: 'तेलंगाना में सरकारी सेवा के लिए आवेदन करने की प्रक्रिया समझाएँ।', otherPrompt: 'मुझे तेलंगाना की सरकारी सेवा में सहायता चाहिए।' },
  te: { hello: 'నమస్కారం! ఈరోజు నేను మీకు ఎలా సహాయం చేయగలను?', sub: 'మీకు నచ్చిన భాషలో మాట్లాడవచ్చు.', speak: 'మాట్లాడటానికి నొక్కండి', photo: 'పత్రాన్ని అప్‌లోడ్ చేయండి', type: 'టైప్ చేసి అడగండి', choose: 'మీకు కావాల్సిన సహాయాన్ని ఎంచుకోండి.', safe: 'మీ OTP లేదా పాస్‌వర్డ్ ఎవరికీ చెప్పవద్దు.', placeholder: 'మీ ప్రశ్నను టైప్ చేయండి…', send: 'పంపండి', listening: 'వింటున్నాను… మాట్లాడండి', thinking: 'మీ మాటను అర్థం చేసుకుంటున్నాను…', stop: 'వినడం ఆపండి', forms: 'ప్రభుత్వ ఫారాలు', cert: 'ధృవపత్రాలు', schemes: 'ప్రభుత్వ పథకాలు', apps: 'దరఖాస్తులు', docs: 'పత్రాలు', other: 'ఇతర సహాయం', back: 'వెనక్కి', find: 'అధికారిక ఫారాలు మరియు సేవలను కనుగొనండి', search: 'ఫారాలు లేదా సేవలను వెతకండి…', open: 'అధికారిక మూలాన్ని తెరవండి', documentsTitle: 'మీ పత్రాలు', documentsIntro: 'PDF లేదా చిత్రాన్ని అప్‌లోడ్ చేయండి.', upload: 'PDF లేదా చిత్రాన్ని ఎంచుకోండి', supported: 'PDF, JPG, PNG లేదా WEBP · గరిష్టంగా 12 MB', noOcr: 'ముఖ్యం: OCR అందుబాటులో లేదు. ఫైల్ అప్‌లోడ్ చేయడం వల్ల దాని విషయం చదివినట్లు లేదా తనిఖీ చేసినట్లు కాదు.', sources: 'అధికారిక ఫారాలు మరియు సేవల మూలాలు', sourcesNote: 'తాజా వివరాలను సంబంధిత ప్రభుత్వ శాఖతో నిర్ధారించండి.', noResults: 'సరిపోలే ఫారాలు కనబడలేదు.', uploadReady: 'అప్‌లోడ్ చేయడానికి పత్రాన్ని ఎంచుకోండి.', uploadBusy: 'అప్‌లోడ్ అవుతోంది…', uploadDone: 'అప్‌లోడ్ పూర్తయింది', schemesPrompt: 'తెలంగాణ ప్రభుత్వ పథకాల గురించి అధికారిక మూలాల ఆధారంగా వివరించండి.', appsPrompt: 'తెలంగాణలో ప్రభుత్వ సేవకు ఎలా దరఖాస్తు చేయాలో వివరించండి.', otherPrompt: 'తెలంగాణ ప్రభుత్వ సేవకు నాకు సహాయం కావాలి.' }
};

const cards = [
  ['📝', 'forms', 'Government Forms'], ['📜', 'cert', 'Certificates'], ['🌾', 'schemes', 'Government Schemes'],
  ['✍️', 'apps', 'Applications'], ['🪪', 'docs', 'Documents'], ['🤝', 'other', 'Other Help']
] as const;

const voiceHint: Record<Lang, string> = {
  en: 'Listening — your words and the agent\'s reply will appear here.',
  hi: 'सुन रहा हूँ — आपके शब्द और उत्तर यहाँ दिखेंगे।',
  te: 'వింటున్నాను — మీ మాటలు మరియు సమాధానం ఇక్కడ కనిపిస్తాయి.'
};

export default function App() {
  const [lang, setLang] = useState<Lang>('en');
  const [mode, setMode] = useState<Mode>('home');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<FormItem[]>([]);
  const [selectedForm, setSelectedForm] = useState<FormItem | null>(null);
  const [detailReturnMode, setDetailReturnMode] = useState<'forms' | 'documents'>('forms');
  const [formsError, setFormsError] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceConnected, setVoiceConnected] = useState(false);
  const [agentConnected, setAgentConnected] = useState(false);
  const [audioReceived, setAudioReceived] = useState(false);
  const [audioNeedsTap, setAudioNeedsTap] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [uploadStatus, setUploadStatus] = useState('');
  const [transcript, setTranscript] = useState<Turn[]>([]);
  const [draft, setDraft] = useState<FormDraft | null>(null);
  const liveKitRoomRef = useRef<Room | null>(null);
  const t = copy[lang];

  useEffect(() => {
    if (mode !== 'forms' && mode !== 'documents') return;
    let cancelled = false;
    fetch(`${API}/forms?state=Telangana`).then(async response => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || `Could not load official form catalogue (HTTP ${response.status}).`);
      if (!cancelled) { setItems(data.items || []); setFormsError(''); }
    }).catch(e => { if (!cancelled) setFormsError(e.message || 'Could not load the catalogue.'); });
    return () => { cancelled = true; };
  }, [mode]);

  useEffect(() => () => { void liveKitRoomRef.current?.disconnect(); }, []);

  const navigateCard = (key: string) => {
    setError(''); setStatus('');
    if (key === 'forms' || key === 'cert') { setMode('forms'); return; }
    if (key === 'docs') { setMode('documents'); return; }
    const prompt = key === 'schemes' ? t.schemesPrompt : key === 'apps' ? t.appsPrompt : t.otherPrompt;
    setQuery(prompt); setMode('chat');
  };

  const send = async (value = query) => {
    const message = value.trim();
    if (!message || busy) return;
    const next: Message[] = [...messages, { role: 'user', content: message }];
    setMessages(next); setQuery(''); setMode('chat'); setBusy(true); setStatus(t.thinking); setError('');
    try {
      const response = await fetch(`${API}/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message, language: lang, history: messages }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'AI service unavailable.');
      setMessages([...next, { role: 'assistant', content: data.reply }]); setStatus('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Something went wrong.'); setStatus(''); }
    finally { setBusy(false); }
  };

  const uploadFile = async (file?: File) => {
    if (!file) return;
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) { setUploadStatus('Please choose a PDF, JPG, PNG or WEBP file.'); return; }
    if (file.size > 12 * 1024 * 1024) { setUploadStatus('The file is larger than 12 MB.'); return; }
    const body = new FormData(); body.append('file', file); setUploadStatus(t.uploadBusy);
    try {
      const response = await fetch(`${API}/documents`, { method: 'POST', body });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || 'Upload failed.');
      setUploadStatus(`${t.uploadDone}: ${data.filename || file.name}. ${data.message || ''}`);
    } catch (e) { setUploadStatus(e instanceof Error ? e.message : 'Upload failed.'); }
  };

  const toggleVoice = async (formName?: string) => {
    if (liveKitRoomRef.current) {
      const room = liveKitRoomRef.current;
      liveKitRoomRef.current = null;
      await room.disconnect();
      setVoiceConnected(false); setListening(false);
      setAgentConnected(false); setAudioReceived(false); setAudioNeedsTap(false);
      setTranscript([]); setDraft(null);
      setStatus('Live voice disconnected.');
      return;
    }
    setError(''); setStatus('Connecting to the live voice service…');
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error('Microphone access is unavailable. Open Civic Senses in Chrome using HTTPS.');
      }

      setDraft(null);
      setStatus('Requesting microphone permission…');
      const permissionStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      permissionStream.getTracks().forEach(track => track.stop());

      setStatus('Microphone allowed. Connecting to voice service…');
      const tokenUrl = formName
        ? `${API}/voice/token?language=${lang}&form=${encodeURIComponent(formName)}`
        : `${API}/voice/token?language=${lang}`;
      const response = await fetch(tokenUrl, {
        cache: 'no-store',
        signal: AbortSignal.timeout(15000)
      });
      setStatus(`Token endpoint responded: HTTP ${response.status}.`);
      const responseText = await response.text();
      let data: { url?: string; token?: string; detail?: string; language?: string };
      try {
        data = JSON.parse(responseText);
      } catch {
        throw new Error(`Voice server returned an invalid response: ${responseText.slice(0, 150)}`);
      }
      if (!response.ok) throw new Error(data.detail || `Token request failed: HTTP ${response.status}`);
      if (!data.url || !data.token) throw new Error('Voice token is missing the LiveKit URL or token.');
      setStatus('Token received. Connecting to LiveKit…');

      const room = new Room({ adaptiveStream: true, dynacast: true });

      setAgentConnected(false);
      setAudioReceived(false);
      setAudioNeedsTap(false);
      setTranscript([]); setDraft(null);

      room.on(RoomEvent.ParticipantConnected, () => {
        setAgentConnected(true);
        setStatus('Voice agent joined. Waiting for spoken response…');
      });

      // Speech-to-text and the agent's reply arrive as transcription segments.
      room.on(RoomEvent.TranscriptionReceived, (segments, participant) => {
        const role: 'user' | 'assistant' =
          participant && participant.identity === room.localParticipant.identity ? 'user' : 'assistant';
        setTranscript(previous => {
          const next = [...previous];
          for (const segment of segments) {
            const text = (segment.text || '').trim();
            if (!text) continue;
            const turn: Turn = { id: segment.id, role, text, final: segment.final };
            const existing = next.findIndex(item => item.id === segment.id);
            if (existing >= 0) next[existing] = turn;
            else next.push(turn);
          }
          return next;
        });
      });

      // The voice agent sends collected form answers on this topic.
      room.on(RoomEvent.DataReceived, (payload, _participant, _kind, topic) => {
        if (topic !== 'civic.form') return;
        try {
          const message = JSON.parse(new TextDecoder().decode(payload)) as {
            type?: string; form_name?: string; answers?: Record<string, string>;
          };
          if (message.type !== 'form_draft' || !message.answers) return;
          const fields = Object.entries(message.answers).map(([label, value]) => ({ label, value: String(value) }));
          setDraft({ formName: message.form_name || 'Form draft', fields });
          setStatus('Draft received. Review the details, edit if needed, then download the PDF.');
        } catch {
          setStatus('A form draft arrived but could not be read.');
        }
      });

      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio) {
          setAgentConnected(true);
          setAudioReceived(true);
          setStatus('Agent audio received. Starting speaker…');

          const element = track.attach();
          element.autoplay = true;
          element.setAttribute('playsinline', 'true');
          element.volume = 1;
          document.body.appendChild(element);

          void element.play()
            .then(() => {
              setAudioNeedsTap(false);
              setStatus('Agent audio is playing.');
            })
            .catch((err) => {
              console.error('Civic Senses audio playback blocked:', err);
              setAudioNeedsTap(true);
              setStatus('Agent audio arrived, but Chrome blocked playback. Tap Enable speaker.');
            });
        }
      });
      room.on(RoomEvent.TrackUnsubscribed, (track) => track.detach().forEach(element => element.remove()));
      room.on(RoomEvent.Disconnected, () => {
        setVoiceConnected(false); setListening(false);
        setAgentConnected(false); setAudioReceived(false); setAudioNeedsTap(false);
        setTranscript([]); setDraft(null);
        if (liveKitRoomRef.current === room) liveKitRoomRef.current = null;
      });
      liveKitRoomRef.current = room;
      setStatus(`Connecting to LiveKit at ${new URL(data.url).host}…`);
      await Promise.race([
        room.connect(data.url, data.token),
        new Promise<never>((_, reject) => setTimeout(
          () => reject(new Error('LiveKit connection timed out after 12 seconds. Check the LiveKit Cloud connection and try again.')),
          12000
        ))
      ]);
      setStatus('LiveKit room connected. Starting microphone…');
      setStatus('Starting microphone capture…');
      await room.localParticipant.setMicrophoneEnabled(true, {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      });

      const micPublication = room.localParticipant.getTrackPublication(Track.Source.Microphone);
      const micTrack = micPublication?.track?.mediaStreamTrack;

      if (!micPublication || !micTrack || micTrack.readyState !== 'live' || !micTrack.enabled) {
        throw new Error('LiveKit connected, but your microphone audio was not published. Please retry.');
      }

      setStatus('Microphone is LIVE and publishing audio. Speak now.');
      setMode('chat'); setVoiceConnected(true); setListening(true);
      setStatus(room.remoteParticipants.size > 0
        ? 'Connected. Voice agent joined. Speak now.'
        : 'Connected to LiveKit. Waiting for the voice agent to join…');
      if (room.remoteParticipants.size > 0) setAgentConnected(true);
      setStatus('Connected. Speak naturally; the Civic Senses voice agent will answer aloud.');
    } catch (e) {
      if (liveKitRoomRef.current) { await liveKitRoomRef.current.disconnect(); liveKitRoomRef.current = null; }
      setVoiceConnected(false); setListening(false);
      setError(e instanceof Error ? e.message : 'Could not connect to LiveKit.');
      setStatus('');
    }
  };

  const enableSpeaker = async () => {
    try {
      const room = liveKitRoomRef.current;
      if (room) await room.startAudio();

      const audioElements = Array.from(document.querySelectorAll('audio'));
      if (!audioElements.length) {
        setStatus('No agent audio track has arrived yet. Speak once and wait for the agent.');
        return;
      }

      await Promise.all(audioElements.map(element => {
        element.muted = false;
        element.volume = 1;
        return element.play();
      }));

      setAudioNeedsTap(false);
      setStatus('Speaker enabled. You should hear Civic Senses now.');
    } catch (e) {
      setAudioNeedsTap(true);
      setError('Chrome could not start audio. Check your Mac output volume and Chrome site sound settings.');
    }
  };

  const filteredItems = items.filter(item => `${item.name} ${item.notes} ${item.category}`.toLowerCase().includes(query.toLowerCase()));
  const goBack = () => { if (liveKitRoomRef.current) { void liveKitRoomRef.current.disconnect(); liveKitRoomRef.current = null; setVoiceConnected(false); setListening(false); setTranscript([]); setDraft(null); } setMode('home'); setSelectedForm(null); setError(''); setStatus(''); };
  const openFormDetails = (item: FormItem, from: 'forms' | 'documents') => { setSelectedForm(item); setDetailReturnMode(from); setMode('formDetail'); };
  const backFromDetails = () => { setMode(detailReturnMode); setSelectedForm(null); };

  return <main className="page">
    <header className="top"><div className="brand"><span>🏛️</span> Civic <b>Senses</b></div><nav className="langs">{(['en', 'hi', 'te'] as Lang[]).map(language => <button key={language} className={lang === language ? 'active' : ''} onClick={() => setLang(language)}>{language === 'en' ? 'English' : language === 'hi' ? 'हिन्दी' : 'తెలుగు'}</button>)}</nav><button className="help" aria-label="Help" onClick={() => setError(t.safe)}><HelpCircle /></button></header>

    {mode === 'home' && <section className="layout"><div className="left"><h1>{t.hello}</h1><p className="sub">{t.sub}</p><button className={`speak ${listening ? 'listening' : ''}`} onClick={() => void toggleVoice()}><Mic size={40} /><span>{voiceConnected ? t.stop : t.speak}</span></button>{status && <p className="notice">{status}</p>}<label className="secondary"><Camera /><span>{t.photo}</span><input type="file" accept="image/*,.pdf" capture="environment" onChange={event => uploadFile(event.target.files?.[0])} /></label><button className="secondary type" onClick={() => setMode('chat')}>Type a question</button>{uploadStatus && <p className="notice">{uploadStatus}</p>}{error && <p className="error">{error}</p>}</div><div className="right"><h2>{t.choose}</h2><div className="cards">{cards.map(([emoji, key]) => <button key={key} className="tile" onClick={() => navigateCard(key)}><span>{emoji}</span><strong>{(t as Record<string, string>)[key]}</strong></button>)}</div></div></section>}

    {mode === 'forms' && <section className="panel"><button className="back" onClick={goBack}><ArrowLeft /> {t.back}</button><h1>{t.find}</h1><input className="search" placeholder={t.search} value={query} onChange={event => setQuery(event.target.value)} />{formsError && <p className="error">{formsError}</p>}<div className="formlist">{filteredItems.map(item => <article className="formitem" key={item.id}><div className="fileicon"><FileText /></div><div className="forminfo"><b>{item.name}</b><small>{item.state} · {item.department}</small><small>{item.status}</small></div><button className="detail-button" onClick={() => openFormDetails(item, 'forms')}>View details</button></article>)}{!formsError && filteredItems.length === 0 && <p>{t.noResults}</p>}</div><p className="footnote">{t.sourcesNote}</p></section>}

    {mode === 'formDetail' && selectedForm && <section className="panel"><button className="back" onClick={backFromDetails}><ArrowLeft /> {t.back}</button><h1>{selectedForm.name}</h1><button type="button" onClick={() => void toggleVoice(selectedForm.name)} style={{display:'flex', alignItems:'center', gap:'8px', margin:'0 0 16px', padding:'12px 18px', border:0, borderRadius:'10px', background:'#1261cc', color:'white', fontWeight:700, fontSize:'16px', cursor:'pointer'}}><Mic size={18} /> Fill this form by voice</button><div className="detail-card"><p><strong>State</strong><span>{selectedForm.state}</span></p><p><strong>Category</strong><span>{selectedForm.category}</span></p><p><strong>Department</strong><span>{selectedForm.department}</span></p><p><strong>Language</strong><span>{selectedForm.language || 'Not specified in catalogue'}</span></p><p><strong>Catalogue status</strong><span>{selectedForm.status}</span></p><div className="detail-notes"><strong>Available information</strong><p>{selectedForm.notes || 'No additional instructions are included in the current catalogue entry.'}</p></div><div className="detail-notes"><strong>Next step</strong><p>Review the latest requirements and application process with the department or official MeeSeva service before submitting. This catalogue entry does not contain a verified downloadable application PDF or a complete eligibility checklist.</p></div></div></section>}

    {mode === 'documents' && <section className="panel"><button className="back" onClick={goBack}><ArrowLeft /> {t.back}</button><h1>{t.documentsTitle}</h1><p className="sub">{t.documentsIntro}</p><label className="upload-card"><UploadCloud size={30} /><strong>{t.upload}</strong><small>{t.supported}</small><input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={event => uploadFile(event.target.files?.[0])} /></label>{uploadStatus && <p className="notice">{uploadStatus}</p>}<p className="warning-note">{t.noOcr}</p><h2>{t.sources}</h2><p className="footnote">{t.sourcesNote}</p>{formsError && <p className="error">{formsError}</p>}<div className="formlist">{items.map(item => <article className="formitem" key={item.id}><div className="fileicon"><FileText /></div><div className="forminfo"><b>{item.name}</b><small>{item.department}</small><small>{item.status}</small></div><button className="detail-button" onClick={() => openFormDetails(item, 'documents')}>View details</button></article>)}</div></section>}

    {mode === 'chat' && <section className="chat"><button className="back" onClick={goBack}><ArrowLeft /> {t.back}</button><h1>Civic Senses</h1><div className="messages">{messages.map((message, index) => <div key={`${message.role}-${index}`} className={`bubble ${message.role}`}>{message.content}</div>)}{transcript.map(turn => <div key={turn.id} className={`bubble ${turn.role}`}>{turn.text}</div>)}{voiceConnected && transcript.length === 0 && <p className="notice">{voiceHint[lang]}</p>}{busy && <div className="bubble assistant"><LoaderCircle className="spin" /> {status}</div>}</div>{error && <p className="error">{error}</p>}{status && !busy && <p className="notice">{status}</p>}
      {voiceConnected && <div style={{padding:'12px', margin:'10px 0', border:'1px solid #cbd5e1', borderRadius:'12px'}}>
        <p style={{margin:'4px 0'}}>LiveKit: Connected</p>
        <p style={{margin:'4px 0'}}>Voice agent: {agentConnected ? 'Joined' : 'Waiting to join'}</p>
        <p style={{margin:'4px 0'}}>Agent audio: {audioReceived ? 'Received' : 'Not received yet'}</p>
        <button type="button" onClick={() => void enableSpeaker()} style={{padding:'12px 18px', marginTop:'8px', border:0, borderRadius:'9px', background:'#1261cc', color:'white', fontWeight:700}}>
          {audioNeedsTap ? 'Enable speaker' : 'Test / enable speaker'}
        </button>
      </div>}
      {draft && <div style={{padding:'14px', margin:'10px 0', border:'1px solid #cbd5e1', borderRadius:'12px'}}>
        <p style={{margin:'0 0 4px', fontWeight:800}}>{draft.formName}</p>
        <p style={{margin:'0 0 10px', color:'#475569', fontSize:'14px'}}>Draft for your review — nothing has been submitted. Correct any detail below before downloading.{hasFormTemplate(draft.formName) ? ' Your answers will be printed onto the official form.' : ''}</p>
        {draft.fields.map((field, index) => <label key={`${field.label}-${index}`} style={{display:'block', marginBottom:'8px'}}>
          <span style={{display:'block', fontSize:'13px', color:'#64748b', marginBottom:'2px'}}>{field.label.replace(/_/g, ' ')}</span>
          <input value={field.value} onChange={event => setDraft(current => current ? {
            ...current,
            fields: current.fields.map((item, position) => position === index ? { ...item, value: event.target.value } : item)
          } : current)} style={{width:'100%', padding:'8px 10px', border:'1px solid #cbd5e1', borderRadius:'8px'}} />
        </label>)}
        <button type="button" onClick={() => { void (async () => {
          try {
            const filled = await downloadFilledFormPdf(draft.formName, draft.fields);
            if (!filled) downloadDraftPdf(draft.formName, draft.fields, 'Draft prepared by Civic Senses from your spoken answers. Confirm every entry with the issuing department or MeeSeva before submitting. This is not a submitted application.');
            setStatus(filled ? 'Filled form downloaded. Print it, sign it and submit it with the required documents.' : 'Draft PDF downloaded.');
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not build the PDF.');
          }
        })(); }} style={{padding:'12px 18px', marginTop:'8px', border:0, borderRadius:'9px', background:'#0b8b68', color:'white', fontWeight:700, cursor:'pointer'}}>
          {hasFormTemplate(draft.formName) ? 'Download filled form PDF' : 'Download PDF'}
        </button>
      </div>}
      <div className="composer"><button type="button" aria-label={voiceConnected ? "Stop voice" : "Start voice"} onClick={() => void toggleVoice()}><Mic size={18} /></button><input value={query} onChange={event => setQuery(event.target.value)} placeholder={t.placeholder} onKeyDown={event => { if (event.key === 'Enter') void send(); }} /><button onClick={() => void send()} disabled={busy || !query.trim()}><Send size={18} /> {t.send}</button></div></section>}

    <footer>{t.safe}</footer>
  </main>;
}

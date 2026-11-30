import { AccessToken } from 'livekit-server-sdk';
import { RoomAgentDispatch, RoomConfiguration } from '@livekit/protocol';

interface Env {
  AI: Ai;
  DB: D1Database;
  DOCUMENTS: R2Bucket;
  ASSETS: Fetcher;
  LIVEKIT_URL?: string;
  LIVEKIT_API_KEY?: string;
  LIVEKIT_API_SECRET?: string;
  FREE_CHAT_REQUESTS_PER_DAY?: string;
  MAX_UPLOAD_MB?: string;
}

type Form = { id:string; name:string; category:string; state:string; department:string; language:string; source_url:string; detail_url?:string; status:string; notes:string };
const SYSTEM = `You are Civic Senses, a patient civic-help assistant for Indian citizens. Explain in simple everyday language. Support English, Hindi and Telugu; respond in the selected language. Ask only one necessary question at a time. Treat the supplied government forms catalogue as source references, not proof of current eligibility, fees or deadlines. Never invent official rules, fees, deadlines, required documents or form versions. Say when information needs confirmation with the issuing authority. Never request OTPs, passwords or full Aadhaar numbers. Never claim an application was submitted. Require citizen review and explicit confirmation before consequential actions. Use the eight-role workflow: (1) intent classifier, (2) Civic Mentor, (3) RAG/knowledge source reviewer, (4) form intelligence, (5) document intelligence, (6) rejection shield for missing/inconsistent information, (7) application journey guide, and (8) response composer. Do not claim OCR or legal validation has occurred unless a connected service actually performed it.`;
const json = (data:unknown, status=200) => new Response(JSON.stringify(data), {status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
const cors = (r:Response) => { const h=new Headers(r.headers); h.set('access-control-allow-origin','*'); h.set('access-control-allow-methods','GET,POST,OPTIONS'); h.set('access-control-allow-headers','Content-Type,Authorization'); return new Response(r.body,{status:r.status,headers:h}); };
async function forms(env:Env,url:URL) {
  const rows=await env.DB.prepare('SELECT id,name,category,state,department,language,source_url,detail_url,status,notes FROM forms ORDER BY name').all<Form>();
  let items=rows.results||[]; const q=(url.searchParams.get('q')||'').toLowerCase(); const category=url.searchParams.get('category'); const state=url.searchParams.get('state');
  if(q) items=items.filter(f=>(f.name+' '+f.notes+' '+f.category).toLowerCase().includes(q));
  if(category) items=items.filter(f=>f.category.toLowerCase()===category.toLowerCase());
  if(state) items=items.filter(f=>f.state.toLowerCase()===state.toLowerCase());
  return json({items,count:items.length});
}
async function chat(req:Request,env:Env) {
  let body:any; try { body=await req.json(); } catch { return json({detail:'Invalid JSON request.'},400); }
  if(typeof body.message!=='string'||!body.message.trim()||body.message.length>6000) return json({detail:'Message must contain 1–6000 characters.'},400);
  const day=new Date().toISOString().slice(0,10); const quota=Math.max(1,Number(env.FREE_CHAT_REQUESTS_PER_DAY||'100'));
  await env.DB.prepare('INSERT OR IGNORE INTO usage_daily (usage_date,request_count) VALUES (?,0)').bind(day).run();
  const updated=await env.DB.prepare('UPDATE usage_daily SET request_count=request_count+1 WHERE usage_date=? AND request_count < ?').bind(day,quota).run();
  if((updated.meta?.changes||0)===0) return json({detail:`The free AI daily limit (${quota} requests) has been reached. Please try again after the quota resets. No paid fallback is enabled.`,code:'FREE_QUOTA_EXCEEDED'},429);
  const catalogue=await env.DB.prepare('SELECT name,state,source_url,status FROM forms ORDER BY name').all<{name:string;state:string;source_url:string;status:string}>();
  const history=Array.isArray(body.history)?body.history.slice(-10).filter((m:any)=>['user','assistant'].includes(m?.role)&&typeof m?.content==='string').map((m:any)=>({role:m.role,content:m.content.slice(0,6000)})):[];
  try {
    const result:any=await env.AI.run('@cf/meta/llama-3.1-8b-instruct',{messages:[{role:'system',content:SYSTEM+'\nSelected language: '+String(body.language||'en')+'\nForm source catalogue:\n'+(catalogue.results||[]).map(f=>`- ${f.name} | ${f.state} | ${f.source_url} | ${f.status}`).join('\n')},...history,{role:'user',content:body.message}],temperature:0.3,max_tokens:900});
    const reply=result.response||result.choices?.[0]?.message?.content;
    if(!reply) throw new Error('Workers AI returned an empty response');
    return json({reply,quota:{daily_limit:quota,remaining:Math.max(0,quota-(Number((await env.DB.prepare('SELECT request_count FROM usage_daily WHERE usage_date=?').bind(day).first<{request_count:number}>())?.request_count)||0))}});
  } catch(e) {
    await env.DB.prepare('UPDATE usage_daily SET request_count=MAX(0,request_count-1) WHERE usage_date=?').bind(day).run();
    console.error('Workers AI error',e); return json({detail:'Cloudflare Workers AI is temporarily unavailable. No paid provider fallback is configured.'},502);
  }
}
async function upload(req:Request,env:Env) {
  const fd=await req.formData(); const file=fd.get('file');
  if(!(file instanceof File)) return json({detail:'Choose a document to upload.'},400);
  const allowed=['application/pdf','image/jpeg','image/png','image/webp'];
  if(!allowed.includes(file.type)) return json({detail:'Upload a PDF, JPG, PNG or WEBP file.'},415);
  const maxMb=Math.max(1,Number(env.MAX_UPLOAD_MB||'12')); if(file.size>maxMb*1024*1024) return json({detail:`File exceeds ${maxMb} MB.`},413);
  const id=crypto.randomUUID(); const ext=(file.name.match(/\.[a-zA-Z0-9]{1,8}$/)||[''])[0];
  await env.DOCUMENTS.put(`citizen-uploads/${id}${ext}`,file.stream(),{httpMetadata:{contentType:file.type},customMetadata:{originalFilename:file.name,uploadedAt:new Date().toISOString()}});
  return json({document_id:id,filename:file.name,status:'uploaded',message:'Document securely stored in the configured private R2 bucket. OCR/text extraction is not enabled yet; no text has been analysed.'});
}
async function voiceToken(env:Env,url:URL) {
  if(!env.LIVEKIT_URL||!env.LIVEKIT_API_KEY||!env.LIVEKIT_API_SECRET) return json({detail:'LiveKit is not configured by the application operator yet.'},503);
  const identity=`citizen-${crypto.randomUUID().slice(0,12)}`; const room=`civic-${crypto.randomUUID().slice(0,10)}`;
  const token=new AccessToken(env.LIVEKIT_API_KEY,env.LIVEKIT_API_SECRET,{identity,name:'Civic Senses Citizen',ttl:'15m'});
  token.addGrant({roomJoin:true,room,canPublish:true,canSubscribe:true});
  const requestedLanguage=url.searchParams.get('language')||'en';
  const language=['en','hi','te'].includes(requestedLanguage)?requestedLanguage:'en';
  const requestedForm=(url.searchParams.get('form')||'').replace(/<[^>]*>/g,'').replace(/[^\p{L}\p{N} .&()\/-]/gu,'').replace(/\s+/g,' ').trim().slice(0,120);
  const metadata:Record<string,string>={language};
  if(requestedForm) metadata.form=requestedForm;
  token.roomConfig=new RoomConfiguration({agents:[new RoomAgentDispatch({agentName:'civic-senses-agent',metadata:JSON.stringify(metadata)})]});
  return json({url:env.LIVEKIT_URL,token:await token.toJwt(),room,language,form:requestedForm||null});
}
export default { async fetch(req:Request,env:Env):Promise<Response> {
  if(req.method==='OPTIONS') return cors(new Response(null,{status:204}));
  const url=new URL(req.url); let response:Response;
  try {
    if(url.pathname==='/api/health'&&req.method==='GET') response=json({status:'ok',ai_provider:'Cloudflare Workers AI',ai_configured:true,free_quota_per_day:Number(env.FREE_CHAT_REQUESTS_PER_DAY||'100'),paid_fallback:false,livekit_configured:!!(env.LIVEKIT_URL&&env.LIVEKIT_API_KEY&&env.LIVEKIT_API_SECRET)});
    else if(url.pathname==='/api/forms'&&req.method==='GET') response=await forms(env,url);
    else if(url.pathname==='/api/chat'&&req.method==='POST') response=await chat(req,env);
    else if(url.pathname==='/api/documents'&&req.method==='POST') response=await upload(req,env);
    else if(url.pathname==='/api/voice/token'&&req.method==='GET') response=await voiceToken(env,url);
    else response=await env.ASSETS.fetch(req);
  } catch(e) { console.error(e); response=json({detail:'Unexpected server error.'},500); }
  return cors(response);
} };

import { requireAdmin } from './_auth.js';

const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
const clean=(v,max=1000)=>String(v??'').trim().slice(0,max);
const bool=v=>v===true||v===1||v==='1'||String(v).toLowerCase()==='true';
const digits=v=>String(v??'').replace(/\D/g,'');
function normalizePhone(v){let d=digits(v);if(d.startsWith('00'))d=d.slice(2);if(d.startsWith('0'))d=`972${d.slice(1)}`;else if(d.length===9&&!d.startsWith('972'))d=`972${d}`;return d.length>=10&&d.length<=15?d:''}
function contactKey(p,e){const phone=normalizePhone(p),email=clean(e,200).toLowerCase();return phone?`p:${phone}`:email?`e:${email}`:''}
function stage(v,def='interested'){const x=clean(v,30).toLowerCase();const map={lead:'lead',interested:'interested',registered:'registered',past:'past',inactive:'inactive','ליד':'lead','מתעניין':'interested','מתעניינים':'interested','נרשם':'registered','נרשמו':'registered','רשום':'registered','רשומים':'registered','עבר':'past','נרשם בעבר':'past','נרשמי עבר':'past'};return map[x]||def}
async function ensure(env){
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS crm_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    contact_key TEXT NOT NULL UNIQUE,
    parent_name TEXT NOT NULL DEFAULT '',
    child_name TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    stage TEXT NOT NULL DEFAULT 'interested',
    source TEXT NOT NULL DEFAULT 'ידני',
    camp_year TEXT NOT NULL DEFAULT '',
    grade TEXT NOT NULL DEFAULT '',
    whatsapp_opt_in INTEGER NOT NULL DEFAULT 0,
    email_opt_in INTEGER NOT NULL DEFAULT 0,
    tags TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    last_seen_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS crm_campaigns (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    link TEXT NOT NULL DEFAULT '',
    audience TEXT NOT NULL DEFAULT 'whatsapp',
    status TEXT NOT NULL DEFAULT 'draft',
    recipient_count INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`).run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_crm_contacts_stage ON crm_contacts(stage,id)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_crm_contacts_source ON crm_contacts(source,id)').run();
  await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_crm_contacts_optin ON crm_contacts(whatsapp_opt_in,id)').run();
}
async function syncLegacy(env){
  try{
    const rows=await env.DB.prepare(`SELECT name,phone,email,status,source,consent,created_at,updated_at FROM subscribers ORDER BY id ASC`).all();
    for(const r of rows.results||[]){
      const key=contactKey(r.phone,r.email);if(!key)continue;
      const phone=normalizePhone(r.phone)||clean(r.phone,40), email=clean(r.email,200).toLowerCase();
      await env.DB.prepare(`INSERT INTO crm_contacts(contact_key,parent_name,phone,email,stage,source,whatsapp_opt_in,email_opt_in,created_at,updated_at)
        VALUES(?,?,?,?,?,?,?,?,COALESCE(?,CURRENT_TIMESTAMP),COALESCE(?,CURRENT_TIMESTAMP))
        ON CONFLICT(contact_key) DO NOTHING`)
        .bind(key,clean(r.name,160),phone,email,r.status==='unsubscribed'?'inactive':'lead',clean(r.source,160)||'רשימת תפוצה קיימת',0,bool(r.consent)?1:0,r.created_at||null,r.updated_at||null).run();
    }
  }catch{}
}
async function parseBody(request){try{return await request.json()}catch{return {}}}
function publicContact(row){return {...row,whatsapp_opt_in:Boolean(row.whatsapp_opt_in),email_opt_in:Boolean(row.email_opt_in)}}
function filters(url){const q=new URL(url).searchParams;return {search:clean(q.get('search'),120),stage:clean(q.get('stage')||q.get('status'),30),source:clean(q.get('source'),80),preset:clean(q.get('preset'),30),optin:q.get('optin')==='1'||q.get('optin')==='true',limit:Math.min(2000,Math.max(1,Number(q.get('limit')||500)))}}
function whereFor(f){const clauses=[],binds=[];if(f.search){clauses.push(`(parent_name LIKE ? OR child_name LIKE ? OR phone LIKE ? OR email LIKE ? OR notes LIKE ?)`);const s=`%${f.search}%`;binds.push(s,s,s,s,s)}if(f.stage){clauses.push('stage=?');binds.push(f.stage)}if(f.source){if(f.source==='site')clauses.push(`source LIKE '%אתר%'`);else if(f.source==='excel')clauses.push(`source LIKE '%אקסל%'`);else if(f.source==='manual')clauses.push(`source LIKE '%ידני%'`);else {clauses.push('source=?');binds.push(f.source)}}if(f.optin)clauses.push('whatsapp_opt_in=1');if(f.preset==='site')clauses.push(`source LIKE '%אתר%'`);if(f.preset==='interested')clauses.push(`stage='interested'`);if(f.preset==='registered')clauses.push(`stage='registered'`);if(f.preset==='past')clauses.push(`stage='past'`);if(f.preset==='whatsapp')clauses.push('whatsapp_opt_in=1');return {sql:clauses.length?' WHERE '+clauses.join(' AND '):'',binds}}
async function stats(env){
  const r=await env.DB.prepare(`SELECT COUNT(*) total,
    SUM(CASE WHEN stage='interested' THEN 1 ELSE 0 END) interested,
    SUM(CASE WHEN stage='registered' THEN 1 ELSE 0 END) registered,
    SUM(CASE WHEN stage='past' THEN 1 ELSE 0 END) past,
    SUM(CASE WHEN whatsapp_opt_in=1 THEN 1 ELSE 0 END) whatsapp,
    SUM(CASE WHEN source LIKE '%אתר%' THEN 1 ELSE 0 END) site
    FROM crm_contacts`).first();
  return {total:Number(r?.total||0),interested:Number(r?.interested||0),registered:Number(r?.registered||0),past:Number(r?.past||0),whatsapp:Number(r?.whatsapp||0),site:Number(r?.site||0)};
}
async function upsert(env,p,defaults={}){
  const parent=clean(p.parent_name??p.name,160),child=clean(p.child_name,160),phone=normalizePhone(p.phone)||clean(p.phone,40),email=clean(p.email,200).toLowerCase();const key=contactKey(phone,email);if(!key)return {ok:false,error:'חובה להזין מספר טלפון תקין או אימייל.'};
  const st=stage(p.stage,defaults.stage||'interested'),source=clean(p.source,160)||defaults.source||'ידני',year=clean(p.camp_year??p.year,60),grade=clean(p.grade,80),notes=clean(p.notes,2000),tags=clean(p.tags,500),wa=bool(p.whatsapp_opt_in??defaults.whatsapp_opt_in),em=bool(p.email_opt_in??defaults.email_opt_in);
  await env.DB.prepare(`INSERT INTO crm_contacts(contact_key,parent_name,child_name,phone,email,stage,source,camp_year,grade,whatsapp_opt_in,email_opt_in,tags,notes,last_seen_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,CURRENT_TIMESTAMP)
    ON CONFLICT(contact_key) DO UPDATE SET
      parent_name=CASE WHEN excluded.parent_name<>'' THEN excluded.parent_name ELSE crm_contacts.parent_name END,
      child_name=CASE WHEN excluded.child_name<>'' THEN excluded.child_name ELSE crm_contacts.child_name END,
      phone=CASE WHEN excluded.phone<>'' THEN excluded.phone ELSE crm_contacts.phone END,
      email=CASE WHEN excluded.email<>'' THEN excluded.email ELSE crm_contacts.email END,
      stage=CASE WHEN excluded.stage<>'' THEN excluded.stage ELSE crm_contacts.stage END,
      source=CASE WHEN excluded.source<>'' THEN excluded.source ELSE crm_contacts.source END,
      camp_year=CASE WHEN excluded.camp_year<>'' THEN excluded.camp_year ELSE crm_contacts.camp_year END,
      grade=CASE WHEN excluded.grade<>'' THEN excluded.grade ELSE crm_contacts.grade END,
      whatsapp_opt_in=MAX(crm_contacts.whatsapp_opt_in,excluded.whatsapp_opt_in),
      email_opt_in=MAX(crm_contacts.email_opt_in,excluded.email_opt_in),
      tags=CASE WHEN excluded.tags<>'' THEN excluded.tags ELSE crm_contacts.tags END,
      notes=CASE WHEN excluded.notes<>'' THEN excluded.notes ELSE crm_contacts.notes END,
      last_seen_at=CURRENT_TIMESTAMP,updated_at=CURRENT_TIMESTAMP`)
    .bind(key,parent,child,phone,email,st,source,year,grade,wa?1:0,em?1:0,tags,notes).run();
  const row=await env.DB.prepare('SELECT * FROM crm_contacts WHERE contact_key=?').bind(key).first();return {ok:true,contact:publicContact(row)};
}
export async function onRequestGet({request,env}){const auth=await requireAdmin(request,env);if(auth.response)return auth.response;if(!env.DB)return json({error:'db_binding_missing'},503);await ensure(env);await syncLegacy(env);const u=new URL(request.url);if(u.searchParams.get('mode')==='campaigns'){const rows=await env.DB.prepare('SELECT * FROM crm_campaigns ORDER BY updated_at DESC,id DESC LIMIT 100').all();return json({campaigns:rows.results||[]})}const f=filters(request.url),w=whereFor(f);const rows=await env.DB.prepare(`SELECT * FROM crm_contacts${w.sql} ORDER BY updated_at DESC,id DESC LIMIT ?`).bind(...w.binds,f.limit).all();return json({contacts:(rows.results||[]).map(publicContact),stats:await stats(env)});}
export async function onRequestPost({request,env}){const auth=await requireAdmin(request,env,{csrf:true});if(auth.response)return auth.response;if(!env.DB)return json({error:'db_binding_missing'},503);await ensure(env);const p=await parseBody(request);if(p.action==='import'){let inserted=0,updated=0,invalid=0;for(const row of Array.isArray(p.rows)?p.rows.slice(0,100):[]){const key=contactKey(row.phone,row.email);if(!key){invalid++;continue}const exists=await env.DB.prepare('SELECT id FROM crm_contacts WHERE contact_key=?').bind(key).first();const result=await upsert(env,{...row,stage:row.stage||p.default_stage||'past',source:row.source||p.source||'ייבוא אקסל',whatsapp_opt_in:bool(row.whatsapp_opt_in)||bool(p.whatsapp_opt_in),email_opt_in:bool(row.email_opt_in)});if(!result.ok){invalid++;continue}exists?updated++:inserted++}return json({ok:true,inserted,updated,invalid,total:inserted+updated+invalid})}if(p.action==='campaign'){const title=clean(p.title,200),message=clean(p.message,5000),link=clean(p.link,500),audience=clean(p.audience,30)||'whatsapp';if(message.length<2)return json({message:'יש לכתוב הודעה.'},400);const id=Number(p.id||0);if(id){await env.DB.prepare('UPDATE crm_campaigns SET title=?,message=?,link=?,audience=?,recipient_count=?,updated_at=CURRENT_TIMESTAMP WHERE id=?').bind(title,message,link,audience,Number(p.recipient_count||0),id).run();return json({ok:true,id})}const r=await env.DB.prepare('INSERT INTO crm_campaigns(title,message,link,audience,recipient_count) VALUES(?,?,?,?,?)').bind(title,message,link,audience,Number(p.recipient_count||0)).run();return json({ok:true,id:r.meta?.last_row_id})}const result=await upsert(env,p,{source:'ידני',stage:'interested'});return result.ok?json(result):json({message:result.error},400)}
export async function onRequestPatch({request,env}){const auth=await requireAdmin(request,env,{csrf:true});if(auth.response)return auth.response;if(!env.DB)return json({error:'db_binding_missing'},503);await ensure(env);const p=await parseBody(request),id=Number(p.id);if(!id)return json({message:'חסר מזהה.'},400);const current=await env.DB.prepare('SELECT * FROM crm_contacts WHERE id=?').bind(id).first();if(!current)return json({message:'איש הקשר לא נמצא.'},404);const merged={...current,...p};const parent=clean(merged.parent_name,160),child=clean(merged.child_name,160),phone=normalizePhone(merged.phone)||clean(merged.phone,40),email=clean(merged.email,200).toLowerCase(),key=contactKey(phone,email);if(!key)return json({message:'חובה טלפון תקין או אימייל.'},400);await env.DB.prepare(`UPDATE crm_contacts SET contact_key=?,parent_name=?,child_name=?,phone=?,email=?,stage=?,source=?,camp_year=?,grade=?,whatsapp_opt_in=?,email_opt_in=?,tags=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).bind(key,parent,child,phone,email,stage(merged.stage,'interested'),clean(merged.source,160),clean(merged.camp_year,60),clean(merged.grade,80),bool(merged.whatsapp_opt_in)?1:0,bool(merged.email_opt_in)?1:0,clean(merged.tags,500),clean(merged.notes,2000),id).run();return json({ok:true});}
export async function onRequestDelete({request,env}){const auth=await requireAdmin(request,env,{csrf:true});if(auth.response)return auth.response;if(!env.DB)return json({error:'db_binding_missing'},503);await ensure(env);const p=await parseBody(request);if(p.action==='campaign'){await env.DB.prepare('DELETE FROM crm_campaigns WHERE id=?').bind(Number(p.id)).run();return json({ok:true})}const id=Number(p.id);if(!id)return json({message:'חסר מזהה.'},400);await env.DB.prepare('DELETE FROM crm_contacts WHERE id=?').bind(id).run();return json({ok:true});}

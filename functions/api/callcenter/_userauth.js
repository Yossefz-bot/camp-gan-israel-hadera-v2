import {constantTimeEqual,newPasswordSalt,pbkdf2Hex} from '../admin/_auth.js';
const clean=(v,n=500)=>String(v??'').trim().slice(0,n);
const hex=bytes=>[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
const legacyHash=async(password,salt)=>hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(`${salt}:${password}`)));
/* New users get a PBKDF2 hash. Existing users keep working and are upgraded on their next login. */
export async function createPassword(password){const salt=newPasswordSalt();return {salt,hash:await pbkdf2Hex(password,salt)}}
export const isLegacySalt=salt=>!/^i\d+:/.test(String(salt||''));
export async function verifyPassword(password,user){const actual=isLegacySalt(user.password_salt)?await legacyHash(password,user.password_salt):await pbkdf2Hex(password,user.password_salt);return constantTimeEqual(actual,user.password_hash)}
export function newToken(){const a=new Uint8Array(32);crypto.getRandomValues(a);return hex(a)}
export function cookieToken(request){const c=request.headers.get('cookie')||'';const m=c.match(/(?:^|;\s*)camp_callcenter=([^;]+)/);return m?decodeURIComponent(m[1]):''}
export async function getUser(request,env){const token=cookieToken(request);if(!token||!env.DB)return null;const now=Math.floor(Date.now()/1000);const u=await env.DB.prepare(`SELECT u.id,u.name,u.username,u.role,u.is_active,s.token,s.expires_at FROM app_user_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token=? AND s.expires_at>? AND u.is_active=1`).bind(token,now).first();if(!u)return null;await env.DB.prepare(`UPDATE app_user_sessions SET last_seen_at=CURRENT_TIMESTAMP WHERE token=?`).bind(token).run();await env.DB.prepare(`UPDATE app_users SET last_seen_at=CURRENT_TIMESTAMP WHERE id=?`).bind(u.id).run();return u}
export async function requireUser(request,env){const u=await getUser(request,env);return u?{user:u}:{response:Response.json({message:'יש להתחבר מחדש'},{status:401})}}
export async function audit(env,user,action,entityType='',entityId='',details=''){await env.DB.prepare(`INSERT INTO user_audit_log(user_id,user_name,action,entity_type,entity_id,details) VALUES(?,?,?,?,?,?)`).bind(user.id,clean(user.name,120),clean(action,120),clean(entityType,60),clean(entityId,60),clean(details,1000)).run()}

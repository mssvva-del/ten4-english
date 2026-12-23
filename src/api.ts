import type { Lang } from './strings';
import { BASE, SRC, query } from './plat';
export type Verdict = 'clear' | 'partial' | 'no';
export type Reply = { verdict: Verdict | 'unclear'; heard: string; tip: string; say: string };
export const PAY_ON = process.env.EXPO_PUBLIC_PAY === 'on';
const once = new Set<string>(), sid = Math.random().toString(36).slice(2, 10);
const src = SRC || query().get('utm_source') || query().get('s') || '';
export function event(e: string, lang: Lang, more: object = {}) { if (e !== 'misheard' && e !== 'wrong' && once.has(e)) return; once.add(e); fetch(BASE + '/api/event', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ e, lang, src, sid, ...more }) }).catch(() => {}); }
export async function send(b: object): Promise<Reply> {
  const c = new AbortController(), k = setTimeout(() => c.abort(), 45000);
  try { const r = await fetch(BASE + '/api/answer', { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); if (!r.ok) throw new Error(r.status === 429 ? 'limit' : 'net'); return await r.json(); } finally { clearTimeout(k); }
}
export type Access = { token: string; end: number; payment: string };
export async function pay(b: object): Promise<any> {
  const r = await fetch(BASE + '/api/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'net'); return j;
}

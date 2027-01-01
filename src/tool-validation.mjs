// Module: tool-validation ? shared argument validators at the tool seam.
export const SORTS = ['popular', 'recent', 'trending', 'updated'];
export const CATS = ['hero','section','button','card','background','header','logo','feature','pricing','testimonial','footer','form','heading'];
export function bad(msg) { const e = new Error(msg); e.code = 'BAD_ARGS'; throw e; }
export function str(v, name) { if (v !== undefined && typeof v !== 'string') bad(name + ' must be a string'); return v; }
export function num(v, name) { if (v !== undefined && typeof v !== 'number') bad(name + ' must be a number'); return v; }
export function bool(v, name) { if (v !== undefined && typeof v !== 'boolean') bad(name + ' must be a boolean'); return v; }
export function sort(v) { if (v !== undefined && !SORTS.includes(v)) bad('sort must be one of ' + SORTS.join('|')); return v; }
export function theme(v) { if (v !== undefined && v !== 'dark' && v !== 'light') bad('theme must be dark|light'); return v; }
export function normRefs(v, name) {
  if (v === undefined) return v;
  let preview = '';
  try { preview = JSON.stringify(v).slice(0, 120); } catch { preview = String(v).slice(0, 120); }
  const ex = name + ' must be an array like ["732","1364"] or [{id:"732"}] — got ' + preview;
  if (!Array.isArray(v) || !v.length || v.length > 8) bad(ex);
  const out = [];
  for (const e of v) {
    if (typeof e === 'string' && e) out.push(e);
    else if (typeof e === 'number' && Number.isFinite(e)) out.push(String(e));
    else if (e && typeof e === 'object' && !Array.isArray(e)) {
      if (typeof e.id === 'string' && e.id) out.push(e.id);
      else if (typeof e.id === 'number' && Number.isFinite(e.id)) out.push(String(e.id));
      else if (typeof e.slug === 'string' && e.slug) out.push(e.slug);
      else bad(ex);
    } else bad(ex);
  }
  if (!out.length) bad(ex);
  return out;
}
export function cat(v) { if (v !== undefined && !CATS.includes(v)) bad('category must be one of ' + CATS.join('|')); return v; }
export function awardMode(v, allowed, name) { if (v === undefined) bad(name + ' is required'); if (!allowed.includes(v)) bad(name + ' must be one of ' + allowed.join('|')); return v; }
export function awardLimit(v, def, max) { if (v === undefined) return def; if (typeof v !== 'number' || !Number.isFinite(v)) bad('limit must be a number'); return Math.max(1, Math.min(Math.floor(v), max)); }
export function awardStrArr(v, name, max) { if (v === undefined) return undefined; if (!Array.isArray(v)) bad(name + ' must be an array of strings'); if (v.length > max) bad(name + ' holds max ' + max + ' entries'); for (const e of v) if (typeof e !== 'string' || !e.trim()) bad(name + ' must hold non-empty strings'); return v.map((e) => e.trim()); }


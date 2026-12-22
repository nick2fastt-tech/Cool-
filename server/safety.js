// Text safety: names and chat. Conservative on purpose, because young players will be in the same rooms.
const BAD = ['fuck', 'fuk', 'shit', 'bitch', 'cunt', 'nigg', 'fagg', 'fag', 'retard', 'whore', 'slut', 'rape', 'rapist', 'penis', 'vagina', 'dick', 'cock', 'pussy', 'porn', 'nude', 'nazi', 'hitler', 'kys', 'killyourself', 'suicide', 'asshole', 'bastard', 'tranny', 'chink', 'spic', 'kike', 'molest', 'pedo', 'sexy', 'cum', 'wank', 'twat'];
const SHORT = new Set(['fag', 'kys', 'cum', 'spic', 'dick', 'cock', 'rape', 'sexy', 'nude', 'kike', 'chink', 'pedo', 'slut', 'twat', 'wank', 'nazi']);
const ALLOW = /\b(scunthorpe|penistone|shitake|therapist|cockpit|peacocks?|hancock|dickens|raccoon|cucumber|document)\w*\b/g;
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't' };
const norm = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[013457 8@$!|+]/g, c => LEET[c] ?? c);
const squeeze = s => s.replace(/(.)\1+/g, '$1');

export function isRude(text) {
  const n = norm(text).replace(ALLOW, ' '), words = n.split(/[^a-z]+/).filter(Boolean), joined = squeeze(n.replace(/[^a-z]/g, '')), spaced = words.every(w => w.length <= 2) ? joined : '';
  for (const b of BAD) { const q = squeeze(b); if (SHORT.has(b)) { if (words.some(w => squeeze(w) === q || squeeze(w) === q + 's' || squeeze(w) === q + 'ing') || spaced.includes(q)) return true; } else if (words.some(w => squeeze(w).includes(q)) || spaced.includes(q)) return true; }
  return false;
}
// contact details and links are how people get moved off-platform, so they are never relayed
const PRIVATE = [/https?:|www\.|\b[a-z0-9-]+\s*(\.|\bdot\b)\s*(com|net|org|gg|io|me|tv|co|app|xyz|link|ru)\b/i, /[\w.+-]+\s*(@|\bat\b)\s*[\w-]+\s*(\.|\bdot\b)\s*\w+/i, /(\d[\s().-]*){7,}/, /\b(snap(chat)?|insta(gram)?|discord|whats ?app|telegram|tik ?tok|kik)\b/i, /\b(what'?s|send|give) (me )?(ur|your) (address|number|phone|age|pic|photo|school)\b/i, /\b(how old (are|r) (you|u)|where do (you|u) live)\b/i];
export function filterChat(raw) {
  if (typeof raw !== 'string') return { ok: false }; const text = raw.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim().slice(0, 100); if (!text) return { ok: false };
  if (PRIVATE.some(r => r.test(text))) return { ok: false, why: 'Links, contact details and personal questions are not allowed in chat.' }; if (isRude(text)) return { ok: false, why: 'That message was blocked. Keep it friendly.' };
  return { ok: true, text };
}
export function cleanName(raw, fallback = 'Player') { const s = String(raw ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14); return s.length < 2 || isRude(s) || /^(bot|keeper|admin|moderator|system|server)\b/i.test(s) ? fallback : s; }
export const QUICK = ['Nice shot!', 'Good game!', 'Pass!', "I'm open!", 'Defence!', 'My bad', 'Run it back?', 'Come to the field!', 'Come to the gym!', 'Hello!'];

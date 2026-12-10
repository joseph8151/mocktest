// Public endpoints: exam structure (for the info pages) and a free 5-question sample test (no login).
import { Hono } from 'hono';
import { EXAMS, bankOf } from '../lib/exam.js';
import { buildReport } from './exams.js';
import { sha256hex, now, numEqual } from '../lib/util.js';
import { clientIp, rateLimited, tooMany, audit } from '../lib/security.js';
import { audioIndex, audioUrl } from '../lib/listening.js';
import { readyExams } from './shop.js';

const app = new Hono();

// exams whose bank is still under review stay unlisted (same gate as the shop)
app.get('/exam-info', async (c) => { const ready = await readyExams(c.env); return c.json({
  exams: Object.entries(EXAMS).filter(([type]) => ready.has(type)).map(([type, e]) => ({
    type, title: e.title, adaptive: !!e.adaptive, category: e.category || 'us', levels: e.levels || [],
    sections: e.sections.map((s) => ({ key: s.key, name: s.name, n: s.n, nMax: Math.max(s.n, ...(e.levels || []).map((l) => l.n?.[s.key] || 0)), minutes: s.minutes, manual: !!s.manual })),
  })),
}); });

// The free sample only ever shows and grades the sample pool (ids ending in '0' or '8'); paid attempts never use those questions,
// so revealing sample answers cannot leak answers of a paid test.
const publicQ = (q, aud) => ({ id: q.id, section: q.section, listening: /listen/i.test(q.section), audio: audioUrl(aud, q.exam_type, q), passage: q.passage, stem: q.stem, image_svg: q.image_svg, kind: q.kind, choices: q.kind === 'num' ? null : JSON.parse(q.choices) }); // short-answer: accepted answers stay on the server

/** 5 auto-graded questions: one per difficulty band (1..5 where available) from the exam's graded sections. */
app.get('/sample/:exam', async (c) => {
  const exam = c.req.param('exam').toUpperCase();
  if (!EXAMS[exam] || !(await readyExams(c.env)).has(exam)) return c.json({ error: 'unknown exam' }, 404);
  const secs = EXAMS[exam].sections.filter((s) => !s.manual).map((s) => s.key);
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM questions WHERE exam_type=? AND kind IN ('mcq','num') AND active=1 AND substr(id,-1) IN ('0','8') AND section IN (${secs.map(() => '?').join(',')}) ORDER BY RANDOM() LIMIT 400`).bind(bankOf(exam), ...secs).all();
  const picked = [], used = new Set();
  // tiered contests (Kangaroo, 성대경시) spread difficulty over grade levels: sample one middle level, easy → hard tier
  const ex = EXAMS[exam], mid = ex.tiers && ex.levels?.length ? ex.levels[Math.floor((ex.levels.length - 1) / 2)] : null;
  for (const d of mid ? [0, 0, 1, 1, 2].map((t) => mid.dmin + t) : [1, 2, 3, 4, 5]) { // difficulty ramp, spread across sections
    const cands = results.filter((q) => q.difficulty === d && !used.has(q.id)).sort((a, b) => Number(picked.some((p) => p.section === a.section)) - Number(picked.some((p) => p.section === b.section)));
    if (cands[0]) { picked.push(cands[0]); used.add(cands[0].id); }
  }
  for (const q of results) { if (picked.length >= 5) break; if (!used.has(q.id) && (!mid || (q.difficulty >= mid.dmin && q.difficulty <= mid.dmax))) { picked.push(q); used.add(q.id); } }
  const aud = await audioIndex(c.env);
  return c.json({ exam, title: EXAMS[exam].title, questions: picked.map((q) => publicQ(q, aud)) });
});

app.post('/sample/grade', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const ans = Array.isArray(b.answers) ? b.answers.slice(0, 10) : [];
  const out = [];
  for (const a of ans) {
    const q = await c.env.DB.prepare(`SELECT id,kind,answer,explanation,choices FROM questions WHERE id=? AND kind IN ('mcq','num') AND active=1 AND substr(id,-1) IN ('0','8')`).bind(String(a.id)).first();
    if (q?.kind === 'num') { const acc = JSON.parse(q.choices); out.push({ id: q.id, correct: numEqual(String(a.text ?? ''), acc), answer: null, accepted: acc, explanation: q.explanation }); }
    else if (q) out.push({ id: q.id, correct: Number.isInteger(a.choice) && a.choice === q.answer, answer: q.answer, explanation: q.explanation });
  }
  return c.json({ results: out, score: out.filter((x) => x.correct).length, total: out.length });
});

// Recorded listening audio (public: the script itself is shown with the answers after grading). Supports Range,
// which iOS Safari needs before it will play an <audio> source.
app.get('/listening/:file', async (c) => {
  const key = c.req.param('file').replace(/\.mp3$/, '');
  if (!/^[a-z0-9_]+-[0-9a-f]{8}$/.test(key)) return c.json({ error: 'not found' }, 404);
  const row = await c.env.DB.prepare('SELECT content_type,data FROM listening_audio WHERE key=?').bind(key).first();
  if (!row) return c.json({ error: 'not found' }, 404);
  const bin = Uint8Array.from(atob(row.data), (ch) => ch.charCodeAt(0));
  const headers = { 'Content-Type': row.content_type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=31536000, immutable' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(c.req.header('range') || '');
  if (m && (m[1] || m[2])) {
    let start = m[1] ? +m[1] : Math.max(0, bin.length - +m[2]), end = m[1] && m[2] ? Math.min(+m[2], bin.length - 1) : bin.length - 1;
    if (start >= bin.length || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${bin.length}` } });
    return new Response(bin.slice(start, end + 1), { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${bin.length}`, 'Content-Length': String(end - start + 1) } });
  }
  return new Response(bin, { headers: { ...headers, 'Content-Length': String(bin.length) } });
});

// Read-only report opened from a share link (parents / tutors). Token is stored hashed; expired or revoked links 404.
app.get('/shared/:token', async (c) => {
  if (await rateLimited(c.env, `shared|${clientIp(c)}`, 60, 600000)) return tooMany(c);
  const token = c.req.param('token');
  if (!/^[0-9a-f]{48}$/.test(token)) return c.json({ error: '링크가 만료되었거나 공유가 중지되었습니다.' }, 404);
  const link = await c.env.DB.prepare('SELECT attempt_id FROM share_links WHERE token_hash=? AND expires_at>? AND revoked_at IS NULL').bind(await sha256hex(token), now()).first();
  const a = link && (await c.env.DB.prepare(`SELECT * FROM attempts WHERE id=? AND status!='in_progress'`).bind(link.attempt_id).first());
  if (!a) return c.json({ error: '링크가 만료되었거나 공유가 중지되었습니다.' }, 404);
  await audit(c, 'shared.view', a.id, { ua: String(c.req.header('user-agent') || '').slice(0, 100) }, null); // who opened a parent link, and when
  return c.json(await buildReport(c.env, a, { shared: true }));
});

export default app;

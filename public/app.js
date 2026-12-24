/* MockTest Lab SPA — no framework, no innerHTML with user data (everything goes through h()/text). */
document.querySelectorAll('link[data-font]').forEach((l) => (l.media = 'all')); // fonts were fetched without blocking the first paint
const $app = document.getElementById('app');
const $nav = document.getElementById('nav');
let me = null;
let timerInt = null;

/* ---------- helpers ---------- */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'disabled' || k === 'hidden') el[k] = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(Infinity)) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  return el;
}
// Every call has a deadline (a stalled request on a weak phone connection must never leave the page spinning);
// reads are retried once, writes never (no double orders).
const api = async (method, path, body, tries = method === 'GET' ? 2 : 1) => {
  let r;
  for (let i = 0; ; i++) {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), method === 'GET' ? 12000 : 90000);
    try { r = await fetch('/api' + path, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined, signal: ac.signal }); break; }
    catch (e) { if (i + 1 >= tries) throw new Error(e.name === 'AbortError' ? '연결이 느립니다. 잠시 후 다시 시도해 주세요.' : '네트워크 연결을 확인해 주세요.'); }
    finally { clearTimeout(t); }
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || `오류 (${r.status})`); e.status = r.status; e.data = j; if (j.lockedElsewhere && location.hash.startsWith('#/exam/')) setTimeout(route, 30); throw e; }
  return j;
};
// Android WebView (KakaoTalk / Naver / Instagram in-app browsers) has no speech synthesis or clipboard API:
// always go through these helpers, never the bare globals (a bare undeclared global throws and blanks the page).
const inApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|; wv\)/i.test(navigator.userAgent);
const canSpeak = () => !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
let listenAudio = null; // recorded listening audio (관리자 → 리스닝 음원); plays in in-app browsers too, unlike TTS
const stopSpeech = () => { try { window.speechSynthesis?.cancel(); } catch {} try { listenAudio?.pause(); } catch {} };
/** Listening scripts are written with speaker labels ("Teacher: …", "Woman: …", "Mia: …"). Read them like audio would:
 * role labels are not spoken (a one-person talk just plays; in a dialogue each speaker gets a different voice pitch,
 * women/girls higher, men/boys lower, so "the woman"/"the man" questions work by ear); name labels are spoken
 * ("Mia: …") because questions ask about those names. Lines are queued, so there is a natural pause between turns. */
const ROLE_LABELS = new Set(['Teacher', 'Woman', 'Man', 'Boy', 'Girl', 'Lecturer', 'Librarian', 'Announcement', 'Announcer', 'Radio', 'Speaker', 'Narrator', 'Principal', 'Ranger', 'Coach', 'Guide', 'Student', 'Professor', 'Officer', 'Nurse', 'Doctor', 'Host', 'Reporter', 'Clerk']);
const HIGH = /^(Woman|Girl|Mom|Mother|Grandma|Anna|Lily|Mia|Lena|Sara|Chloe|Emma|Maria|Priya|Sofia|Nadia|Ms|Mrs)\b/, LOW = /^(Man|Boy|Dad|Father|Grandpa|Tom|Ben|Sam|Jake|Daniel|Leo|Noah|Mr)\b/;
const speak = (text) => {
  stopSpeech();
  const lines = String(text).split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const parsed = lines.map((l) => { const m = l.match(/^([A-Z][a-z]+(?: [A-Z][a-z]+)?):\s+(.+)$/); return m ? { who: m[1], say: m[2] } : { who: null, say: l }; });
  const speakers = [...new Set(parsed.map((x) => x.who).filter(Boolean))];
  parsed.forEach(({ who, say }) => {
    const role = who && ROLE_LABELS.has(who);
    const u = new window.SpeechSynthesisUtterance(who && !role ? `${who}: ${say}` : say);
    u.lang = 'en-US'; u.rate = 0.9;
    if (who && speakers.length > 1) u.pitch = HIGH.test(who) ? 1.3 : LOW.test(who) ? 0.75 : [1, 0.85, 1.15, 0.95][speakers.indexOf(who) % 4];
    window.speechSynthesis.speak(u);
  });
};
/** Play a listening passage: the uploaded recording when there is one, otherwise read the script aloud. false = could not play. */
const playListening = (q) => {
  stopSpeech();
  if (q.audio) {
    listenAudio = new Audio(q.audio);
    listenAudio.play().catch(() => { if (canSpeak()) speak(q.passage); else toast('음원을 재생하지 못했습니다. 잠시 후 다시 눌러 주세요.'); });
    return true;
  }
  if (!canSpeak()) { noSpeech(); return false; }
  speak(q.passage); return true;
};
const openExternal = () => { const url = location.href; if (/KAKAOTALK/i.test(navigator.userAgent)) location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(url); else window.open(url, '_blank'); };
const noSpeech = () => { if (confirm('이 앱 안의 브라우저는 듣기 음성을 재생할 수 없습니다.\n크롬·사파리 같은 기본 브라우저로 열까요? (로그인 후 이어서 응시할 수 있습니다)')) openExternal(); };
const noRecord = () => { if (confirm('이 브라우저에서는 녹음을 할 수 없습니다.\n크롬·사파리 같은 기본 브라우저로 열까요? (로그인 후 이어서 응시할 수 있습니다)')) openExternal(); };
const toast = (m) => { const t = document.getElementById('toast'); t.textContent = m; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 3000); };
const money = (n, cur) => (cur === 'USD' ? `$${(n / 100).toFixed(2)}` : `${n.toLocaleString()}원`);
const date = (ms) => (ms ? new Date(ms).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '-');
const svgUri = (s) => 'data:image/svg+xml;utf8,' + encodeURIComponent(s);
// Question text: `__words__` marks an underlined part (ACT English, HSPT, vocabulary-in-context). Built from text nodes only.
const inl = (t) => String(t ?? '').split(/__(.+?)__/).map((x, i) => (i % 2 ? h('u', {}, x) : x));
// Rich text: __underline__, and runs of 2+ lines whose columns are separated by tabs / 2+ spaces become a real table
// (bank tables and logs are written as aligned plain text, which misaligns in a proportional font).
const COLS = /\t+| {2,}/;
const isRow = (l) => COLS.test(l.trim());
function rt(t) {
  const s = String(t ?? '');
  if (!s.includes('\n') || !/\S(\t| {2,})\S/.test(s)) return inl(s);
  const lines = s.split('\n'), out = [];
  let text = [];
  const flush = (last) => { if (text.length) out.push(...inl(text.join('\n') + (last ? '' : '\n'))); text = []; };
  for (let i = 0; i < lines.length;) {
    let j = i; while (j < lines.length && isRow(lines[j])) j++;
    if (j - i >= 2) {
      flush(true);
      const rows = lines.slice(i, j).map((l) => (/^\s+\S/.test(l) ? [''] : []).concat(l.trim().split(COLS)));
      const n = Math.max(...rows.map((r) => r.length)), head = rows[0][0] === '' || !/\d/.test(rows[0].join(''));
      out.push(h('div', { class: 'ptable-wrap' }, h('table', { class: 'ptable' }, rows.map((r, k) => h('tr', {}, Array.from({ length: n }, (_, c) => h(k === 0 && head ? 'th' : 'td', {}, inl(r[c] ?? ''))))))));
      i = j;
    } else { text.push(lines[i]); i++; if (i === lines.length) flush(true); }
  }
  return out;
}
const choiceNode = (c) => (c.startsWith('svg:') ? h('img', { src: svgUri(c.slice(4)), alt: 'option' }) : h('span', {}, rt(c)));
const mount = (...n) => { clearInterval(timerInt); if (window._kh) { document.removeEventListener('keydown', window._kh); window._kh = null; } stopSpeech(); $app.replaceChildren(...n.flat(Infinity).filter((x) => x != null && x !== false)); window.scrollTo(0, 0); };
const guard = (fn) => async (...a) => { try { await fn(...a); } catch (e) { toast(e.message); } };
const examName = { MAP: 'MAP', CAT4: 'CAT4', WIDA: 'WIDA' };
const field = (label, input) => h('div', {}, h('label', {}, label), input);
/* Cloudflare Turnstile (only when the server has it configured): renders into the form, adds a cf-turnstile-response field. */
function botCheck() {
  if (!cfg.turnstile) return null;
  const box = h('div', { class: 'turnstile' });
  const draw = () => window.turnstile.render(box, { sitekey: cfg.turnstile });
  if (window.turnstile) setTimeout(draw); else if (!document.getElementById('ts-js')) {
    const sc = h('script', { id: 'ts-js', src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: true }); sc.onload = draw; document.head.append(sc);
  } else document.getElementById('ts-js').addEventListener('load', draw);
  return box;
}
const ACTION_KO = {
  'user.register': '회원가입', 'login.success': '로그인', 'admin.login': '관리자 로그인', 'login.fail': '로그인 실패', 'login.2fa_failed': '2단계 인증 실패', logout: '로그아웃',
  'password.change': '비밀번호 변경', 'password.reset_request': '비밀번호 찾기 요청', 'password.reset': '비밀번호 재설정', 'profile.update': '회원정보 수정',
  'account.delete': '탈퇴·삭제(익명화)', '2fa.enable': '2단계 인증 켬', '2fa.disable': '2단계 인증 끔', 'session.revoke': '기기 로그아웃', 'admin.bootstrap': '첫 관리자 생성',
  'exam.start': '시험 시작', 'exam.section_submit': '영역 제출', 'exam.finish': '시험 종료', 'exam.audio_upload': '녹음 제출', 'share.create': '리포트 공유', 'report.email': '결과지 메일 발송', 'share.revoke': '공유 중지', 'shared.view': '공유 리포트 열람',
  'order.create': '결제 시작', 'order.paid': '결제 완료', 'order.failed': '결제 실패·취소', 'order.refunded': '환불 완료', 'refund.request': '환불 요청',
  'admin.post': '관리자 작업', 'admin.patch': '관리자 수정', 'admin.put': '관리자 수정', 'admin.delete': '관리자 삭제', 'admin.get': '데이터 내보내기',
};
const actionTone = (a) => (/fail|delete|disable|revoke|refund/.test(a) ? 'bad' : /^order\.paid|success|register|enable|finish/.test(a) ? 'ok' : /^admin/.test(a) ? 'warn' : '');
const fmtDetail = (d) => {
  if (!d) return '';
  let o; try { o = JSON.parse(d); } catch { return d; }
  if (!o || typeof o !== 'object') return String(o);
  const flat = (v) => (v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => `${k}=${typeof x === 'object' && x ? JSON.stringify(x) : x}`).join(', ') : String(v));
  return Object.entries(o).filter(([, v]) => v !== null && v !== '' && v !== undefined).map(([k, v]) => `${k}: ${flat(v)}`).join(' · ');
};
const logRows = (events, { who = true } = {}) => h('table', { class: 'logtable' }, h('tr', {}, ['시각', '활동', who ? '사용자' : null, '대상', 'IP', '내용'].filter(Boolean).map((x) => h('th', {}, x))),
  events.map((l) => h('tr', {}, h('td', { class: 'small nowrap' }, date(l.at)), h('td', {}, h('span', { class: 'badge ' + actionTone(l.action) }, ACTION_KO[l.action] || l.action)),
    who ? h('td', { class: 'small' }, l.actor_email || '-') : null, h('td', { class: 'mono small' }, l.target || ''), h('td', { class: 'mono small' }, l.ip || ''), h('td', { class: 'small muted' }, fmtDetail(l.detail)))));
const resetBotCheck = () => { try { window.turnstile?.reset(); } catch {} };
const copyText = async (t) => { try { await navigator.clipboard.writeText(t); toast('복사되었습니다.'); } catch { prompt('아래 주소를 복사하세요', t); } };
const uaName = (ua = '') => `${/iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '기기'} · ${/Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : '브라우저'}`;

function renderNav() {
  $nav.classList.remove('open'); $nav.parentElement.classList.remove('nav-on');
  $nav.replaceChildren(...[
    h('button', { class: 'menu-toggle', 'aria-label': '메뉴', onclick: (e) => { e.stopPropagation(); $nav.parentElement.classList.toggle('nav-on', $nav.classList.toggle('open')); } }, h('span'), h('span'), h('span')),
    h('a', { href: '#/' }, '미국 시험'),
    apLive() ? h('a', { href: '#/ap' }, 'AP') : null,
    h('a', { href: '#/kr' }, '레테'),
    ...(me ? [
      h('a', { class: 'keep', href: '#/me' }, me.isChild ? `내 시험 (${me.name})` : '내 시험'),
      h('a', { href: '#/practice' }, '연습'),
      h('a', { href: '#/mistakes' }, '오답노트'),
      me.role === 'teacher' ? h('a', { href: '#/classes' }, '내 반') : null,
      me.isChild ? null : h('a', { href: '#/support' }, '문의'),
      me.role === 'admin' ? h('a', { href: '#/admin' }, '관리자') : null,
      h('button', { onclick: guard(async () => { await api('POST', '/auth/logout'); me = null; renderNav(); location.hash = '#/'; }) }, `로그아웃 (${me.name})`),
    ] : [h('a', { href: '#/contact' }, '고객센터'), h('a', { class: 'keep', href: '#/login' }, '로그인'), h('a', { class: 'cta', href: '#/register' }, '시작하기')]),
  ].filter(Boolean));
}

/* ---------- pages ---------- */
const EXAM_META = {
  KR_ENG: { kr: true, name: '영어 레테', ico: 'E', accent: 'var(--brand)', sub: '입학 레벨테스트 · Reading / Vocabulary / Grammar / Writing',
    points: ['9세 SR 3.5 · 10세 SR 4.5 · 11세 SR 5.5 · 12세 SR 6.5 기준 출제', '350–400단어 픽션·논픽션 지문 (미국 교과 기반)', 'Creative · Expository 라이팅을 선생님이 채점', '추정 SR과 반 배정 판정'] },
  KR_KOR: { kr: true, name: '국어 문해력 레테', ico: '국', accent: 'var(--ink)', sub: '7–12세 · 비문학 / 문학 / 어휘·어법 / 서술형',
    points: ['나이별로 길어지는 비문학·문학 지문', '중심 내용·추론·어휘·표현까지 문해력 전 영역', '서술형은 선생님이 채점', '최상위~기초 5단계 판정과 추천 과정'] },
  KR_MATH: { kr: true, name: '수학 사고력 레테', ico: '수', accent: 'var(--navy-2)', sub: '7–12세 · 수 감각 / 도형·공간 / 규칙·추론 / 문제해결',
    points: ['교과 진도를 넘어 생각하는 힘을 보는 사고력 문항', '도형·쌓기나무·전개도 그림 문항', '객관식 + 단답형', '최상위~기초 5단계 판정과 추천 과정'] },
  MAP: { name: 'MAP Growth', ico: 'M', accent: 'var(--map)', soft: 'var(--map-soft)', sub: '적응형 · Reading / Language Usage / Math',
    points: ['정답이면 어려워지고 오답이면 쉬워지는 적응형 출제', '영역별 RIT 유사 추정 점수와 성취 수준', '응시를 거듭할수록 보이는 성장 추이'] },
  CAT4: { name: 'CAT4', ico: 'C', accent: 'var(--cat4)', soft: 'var(--cat4-soft)', sub: '추론력 · Verbal / Quant / Non-verbal / Spatial',
    points: ['4개 영역 추론 능력 진단 (그림 문항 포함)', '표준연령점수(SAS)와 스태나인 추정', '영역별 강점·약점 한눈에 보는 리포트'] },
  WIDA: { name: 'WIDA ACCESS', ico: 'W', accent: 'var(--wida)', soft: 'var(--wida-soft)', sub: '영어 숙달도 · Listening / Reading / Writing / Speaking',
    points: ['듣기·읽기 자동 채점, 쓰기·말하기는 교사 채점', '1–6 Proficiency Level 과 영역별 가중 종합 레벨', '브라우저 녹음으로 실제 말하기 응시'] },
};
Object.assign(EXAM_META, {
  SCAT: { name: 'SCAT', ico: 'S', accent: 'var(--scat)', soft: 'var(--scat-soft)', sub: '영재 선발 · Verbal / Quantitative',
    points: ['유추(Analogy)와 수량 비교(Quantitative Comparison) 문항', '그래프·도형 문제는 SVG 그림으로 제공', '영역별 척도 점수 추정과 종합 점수'] },
  SSAT: { name: 'SSAT', ico: 'S', accent: 'var(--ssat)', soft: 'var(--ssat-soft)', sub: '사립학교 입시 · Writing / Quant / Reading / Verbal',
    points: ['동의어·유추 어휘, 독해, 수학(그래프·도형 포함)', '라이팅 샘플은 교사 채점(1–6점)', 'Middle·Upper는 오답 −¼ 공식 채점, 레벨별 척도 점수'] },
  ISEE: { name: 'ISEE', ico: 'I', accent: 'var(--isee)', soft: 'var(--isee-soft)', sub: '사립학교 입시 · Verbal / Quant / Reading / Math / Essay',
    points: ['Sentence Completion · Synonym 어휘 문항', 'Quantitative Reasoning · Mathematics Achievement', '영역별 척도 점수(760–940)·백분위·스태나인'] },
});
Object.assign(EXAM_META, {
  COGAT: { name: 'CogAT', ico: 'C', accent: 'var(--cogat)', sub: '인지능력 · Verbal / Quantitative / Nonverbal',
    points: ['미국 영재·사립학교 선발에 쓰이는 3개 배터리(언어·수리·비언어)', '유추·분류·문장완성, 수 계열·수 유추, 도형 매트릭스·종이접기', '표준연령점수(SAS, 평균 100)와 스태나인 추정'] },
  SAT: { name: 'SAT', ico: 'S', accent: 'var(--sat)', sub: '대학입시 · Reading & Writing / Math',
    points: ['디지털 SAT 형식의 Reading & Writing 27문항, Math 22문항', '그래프·표·도형은 SVG 그림으로 제공', '영역별 200–800 척도 점수와 합산 점수(400–1600) 추정'] },
  TOEFLJ: { name: 'TOEFL Junior', ico: 'T', accent: 'var(--toeflj)', sub: '영어 숙달도 · Listening / Language Form & Meaning / Reading',
    points: ['듣기는 음성으로 재생(최대 2회), 문법·어휘, 독해 3개 영역', '영역별 200–300 척도 점수와 합산 점수(600–900) 추정', 'CEFR A2–B2 수준 문항'] },
  TOEICB: { name: 'TOEIC Bridge', ico: 'B', accent: 'var(--toeicb)', sub: '기초 실용 영어 · Listening / Reading',
    points: ['듣기 4파트(사진 고르기·응답·대화·담화)와 읽기 3파트(문장·글 완성·독해)', '듣기는 음성으로 재생(최대 2회)', '영역별 15–50 척도 점수와 합산 점수(30–100) 추정'] },
});
Object.assign(EXAM_META, {
  TOSEL: { kr: true, label: '검정', name: 'TOSEL', ico: 'T', accent: 'var(--tosel)', sub: '국제토셀 · Listening & Speaking / Reading & Writing',
    points: ['Pre-Starter부터 High Junior까지 레벨별 응시', '듣기는 음성으로 재생(최대 2회)', '영역별 100점 환산 점수와 레벨 적합도 판정'] },
  KHIST: { kr: true, label: '검정', name: '한국사능력검정', ico: '史', accent: 'var(--khist)', sub: '기본(4–6급) 4지선다 · 심화(1–3급) 5지선다',
    points: ['선사·고대부터 현대까지 실제 출제 비율대로', '사료·연표·인물·문화유산 제시형 문항', '100점 만점 · 실제 기준으로 급수 판정'] },
  AMC8: { name: 'AMC 8', ico: '8', accent: 'var(--amc)', sub: '수학경시 · 25문항 · 40분 · 5지선다',
    points: ['MAA 경시 형식의 사고력 문제 (쉬움 → 어려움)', '정답 1점 채점, 문항별 풀이 해설', '수 이론·경우의 수·기하·확률 고르게'] },
  AMC10: { name: 'AMC 10', ico: '10', accent: 'var(--amc)', sub: '수학경시 · 25문항 · 75분 · 5지선다',
    points: ['정답 6점 · 무응답 1.5점 · 오답 0점 실전 채점', 'AIME 진출을 겨냥한 고난도 문항 포함', '대수·기하·정수론·조합 고르게'] },
  KANGAROO: { name: 'Math Kangaroo', ico: 'K', accent: 'var(--kangaroo)', sub: '국제 수학경시 · 5지선다 · 75분',
    points: ['레벨 1–2부터 11–12까지 학년별 6단계', '3점 · 4점 · 5점 문항 묶음으로 실전 채점 (감점 없음)', '그림·논리·경우의 수 중심의 사고력 문제'] },
  SKKU: { kr: true, label: '경시', name: '성대경시', ico: '成', accent: 'var(--skku)', sub: '초1–고2 학년별 · 30문항 단답형 · 90분',
    points: ['학년 교육과정 범위의 심화·사고력 문제', '모든 문항 단답형(답을 직접 입력)', '100점 환산 점수와 예상 수상권 (참고)'] },
  NNAT: { name: 'NNAT', ico: 'N', accent: 'var(--nnat)', sub: '영재 선발 · 비언어 도형 추론',
    points: ['패턴 완성·유추·계열·공간 시각화 4가지 유형', '언어 없이 도형만으로 푸는 문항 (모두 그림)', 'NAI(평균 100)와 백분위 추정'] },
  OLSAT: { name: 'OLSAT', ico: 'O', accent: 'var(--olsat)', sub: '영재 선발 · Verbal / Nonverbal',
    points: ['언어 이해·언어 추론, 도형·수량 추론', '레벨 A–G 학년별 난이도', 'SAI(평균 100)와 백분위 추정'] },
  STARR: { name: 'Star Reading', ico: '★R', accent: 'var(--star)', sub: '적응형 진단 · Star Reading 단독',
    points: ['정답이면 어려워지는 적응형 출제', 'Scaled Score · 학년 환산(GE) · 백분위(PR)', '읽기 영역만 따로 응시'] },
  STARM: { name: 'Star Math', ico: '★M', accent: 'var(--star)', sub: '적응형 진단 · Star Math 단독',
    points: ['정답이면 어려워지는 적응형 출제', 'Scaled Score · 학년 환산(GE) · 백분위(PR)', '수학 영역만 따로 응시'] },
  STAR: { name: 'Star Reading + Math', ico: '★', accent: 'var(--star)', sub: '적응형 진단 · Reading·Math 세트',
    points: ['정답이면 어려워지는 적응형 출제', 'Scaled Score · 학년 환산(GE) · 백분위(PR)', '미국 학교 정기 진단평가 대비'] },
  IREADY: { name: 'i-Ready', ico: 'i', accent: 'var(--iready)', sub: '적응형 진단 · Reading / Math',
    points: ['정답이면 어려워지는 적응형 출제', 'Scale Score와 학년 대비 배치 수준(Placement)', '파닉스부터 고등 수준 독해·수학까지'] },
  HSPT: { name: 'HSPT', ico: 'H', accent: 'var(--hspt)', sub: '가톨릭 사립고 입시 · 5개 영역',
    points: ['Verbal · Quantitative · Reading · Math · Language', '논리·수열·비교 등 HSPT 고유 유형', '영역별 200–800 점수와 종합 점수 추정'] },
  AP_CALCAB: { ap: true, label: 'AP', name: 'AP Calculus AB', ico: '∫', accent: 'var(--ap-math)', sub: 'Section I 객관식 · Part A(계산기 불가) + Part B(계산기)',
    points: ['극한·미분·적분 8개 단원을 실제 출제 비율대로', 'Part B는 그래핑 계산기(Desmos 등) 사용', '객관식 정답률로 예상 AP 점수(1–5) 산출'] },
  AP_PRECALC: { ap: true, label: 'AP', name: 'AP Precalculus', ico: 'ƒ', accent: 'var(--ap-math)', sub: 'Section I 객관식 · Part A(계산기 불가) + Part B(계산기)',
    points: ['다항·유리·지수·로그·삼각·극좌표 함수 (Units 1–3)', '그래프·표로 주어진 함수 해석 문항', '객관식 정답률로 예상 AP 점수(1–5) 산출'] },
  AP_STAT: { ap: true, label: 'AP', name: 'AP Statistics', ico: 'σ', accent: 'var(--ap-stat)', sub: 'Section I 객관식 · 42문항 · 90분',
    points: ['자료 탐색·표본 설계·확률·추론 전 단원', '그래프·표 해석 중심 (계산기 사용 가능)', '객관식 정답률로 예상 AP 점수(1–5) 산출'] },
  AP_BIO: { ap: true, label: 'AP', name: 'AP Biology', ico: '🧬', accent: 'var(--ap-sci)', sub: 'Section I 객관식 · 60문항 · 90분',
    points: ['생명의 화학부터 생태까지 8개 단원', '실험 설계·데이터 해석 문항 중심', '객관식 정답률로 예상 AP 점수(1–5) 산출'] },
  AP_CHEM: { ap: true, label: 'AP', name: 'AP Chemistry', ico: '⚗', accent: 'var(--ap-sci)', sub: 'Section I 객관식 · 60문항 · 90분 · 계산기 불가',
    points: ['원자 구조부터 전기화학까지 9개 단원', '입자 모형·PES·그래프 해석 문항', '객관식 정답률로 예상 AP 점수(1–5) 산출'] },
  AP_PSYCH: { ap: true, label: 'AP', name: 'AP Psychology', ico: 'Ψ', accent: 'var(--ap-soc)', sub: 'Section I 객관식 · 75문항 · 90분 (2025 개편)',
    points: ['생물학적 기초·인지·발달·사회·정신건강 5개 단원', '상황 적용형 문항과 연구 방법·자료 해석', '객관식 정답률로 예상 AP 점수(1–5) 산출'] },
  AP_CYBER: { ap: true, label: 'AP', name: 'AP Cybersecurity', ico: '🔒', accent: 'var(--ap-cyber)', sub: 'Section I 객관식 · 60문항 (2027 첫 시행)',
    points: ['위험 분석 · 위험 완화 · 공격 탐지 3가지 기술', '로그·방화벽 규칙·위험 매트릭스 해석', '객관식 정답률로 예상 AP 점수(1–5) 산출'] },
  ACT: { name: 'ACT', ico: 'A', accent: 'var(--act)', sub: '대학입시 · English / Math / Reading / Science',
    points: ['2025년 개편 ACT 형식 (모두 4지선다)', '밑줄 수정형 English, 데이터 해석 Science', 'Composite(1–36)·STEM 점수 추정'] },
});
const FAQ = [
  ['결제하면 바로 시험을 볼 수 있나요?', '결제가 확인되면 이용권이 지급되어 “내 시험”에서 바로 시작할 수 있습니다. 무통장입금은 입금 후 30분~1시간 안에 확인해 지급하고, 지급되면 이메일로 알려 드립니다.'],
  ['어떤 결제 방법이 있나요?', '현재는 무통장입금만 가능합니다 (카드 결제는 준비 중입니다). 주문하면 입금 계좌와 금액이 화면과 이메일로 안내되고, 3일 안에 입금하시면 됩니다. 현금영수증도 신청할 수 있습니다.'],
  ['시험 도중 나가면 어떻게 되나요?', '진행 상황이 저장되어 같은 계정으로 다시 접속하면 이어서 풀 수 있습니다. 단, 영역별 제한 시간은 계속 흘러갑니다.'],
  ['실제 시험 점수와 같은가요?', '아니요. 형식을 참고해 만든 연습용 문제이며 점수는 학습 참고용 추정치입니다. NWEA · GL Assessment · WIDA와 무관합니다.'],
  ['WIDA 쓰기·말하기 결과는 언제 나오나요?', '교사가 채점을 마치면 이메일로 알려드리고, 리포트에 종합 레벨이 표시됩니다.'],
  ['환불이 가능한가요?', '결제 후 7일 이내 미사용 이용권은 전액 환불됩니다. “내 시험 > 결제 내역”에서 환불을 요청하세요.'],
];
const EXAM_TAGS = { MAP: ['K–G12', '학년별 13단계'], CAT4: ['Level A', 'B/C', 'D', 'E–G'], COGAT: ['L7–8', 'L9–11', 'L12–14', 'L15–18'], SCAT: ['Elementary', 'Intermediate', 'Advanced'], SSAT: ['Elementary', 'Middle', 'Upper'], ISEE: ['Lower', 'Middle', 'Upper'], SAT: ['PSAT 8/9', 'PSAT 10', 'SAT'], KR_ENG: ['9세 SR3.5', '10세 SR4.5', '11세 SR5.5', '12세 SR6.5'], KR_KOR: ['7세', '8세', '9세', '10세', '11세', '12세'], KR_MATH: ['7세', '8세', '9세', '10세', '11세', '12세'], TOEFLJ: ['Primary 1', 'Primary 2', 'Junior'], TOEICB: ['Listening & Reading', 'CEFR Pre-A1–B1'], WIDA: ['G1', 'G2–3', 'G4–5', 'G6–8', 'G9–12'], TOSEL: ['Pre-Starter', 'Starter', 'Basic', 'Junior', 'High Junior'], KHIST: ['기본 4–6급', '심화 1–3급'], AMC8: ['8학년 이하', '25문항'], AMC10: ['10학년 이하', '25문항'], KANGAROO: ['Levels 1–2', '3–4', '5–6', '7–8', '9–10', '11–12'], SKKU: ['초1', '초2', '초3', '초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2'], NNAT: ['Level A–B', 'C–D', 'E–F', 'G'], OLSAT: ['Level A–B', 'C–D', 'E–F', 'G'], STAR: ['K–G12', 'Reading + Math'], STARR: ['K–G12', 'Reading'], STARM: ['K–G12', 'Math'], IREADY: ['K–G12', '학년별 13단계'], HSPT: ['8학년', '5개 영역'], ACT: ['10–12학년', 'Composite 1–36'], AP_CALCAB: ['45문항', 'AP 1–5'], AP_PRECALC: ['40문항', 'AP 1–5'], AP_STAT: ['42문항', 'AP 1–5'], AP_BIO: ['60문항', 'AP 1–5'], AP_CHEM: ['60문항', 'AP 1–5'], AP_PSYCH: ['75문항', 'AP 1–5'], AP_CYBER: ['60문항', 'AP 1–5'] };
// Extra words people type when looking for a test (Korean spellings, publishers, purposes).
const EXAM_ALIASES = {
  MAP: '맵 맵테스트 nwea growth 미국 학교 학년 적응형 국제학교', CAT4: '캣포 캣4 cat 인지능력 영국 국제학교 gl', COGAT: '코그앳 코갯 영재 인지능력 gifted',
  SCAT: '스캣 영재 cty 존스홉킨스 johns hopkins gifted', SSAT: '에스에스에이티 사립 보딩 boarding 입시', ISEE: '아이시 아이에스이이 사립 erb 입시',
  SAT: '에스에이티 sat psat 피샛 대학 입시 칼리지보드', TOEFLJ: '토플 토플주니어 토플프라이머리 primary 프라이머리 ets 영어', TOEICB: '토익 토익브릿지 브릿지 bridge ets 영어',
  WIDA: '위다 와이다 access ell esl 영어능력 국제학교', KR_ENG: '영어 레테 레벨테스트 학원 리딩 sr 어학원', KR_KOR: '국어 문해력 레테 레벨테스트 독해 어휘', KR_MATH: '수학 사고력 레테 레벨테스트 경시',
  TOSEL: '토셀 tosel 국제토셀 영어 인증 초등 중등', KHIST: '한국사 한능검 한국사능력검정 역사 급수 자격증', AMC8: 'amc amc8 수학경시 경시대회 maa 올림피아드', AMC10: 'amc amc10 수학경시 경시대회 maa aime 올림피아드', KANGAROO: '캥거루 매스캥거루 수학캥거루 math kangaroo 국제 수학경시 경시대회', SKKU: '성대경시 성대 경시 성균관대 수학경시 학력경시 경시대회 초등 중등 고등',
  NNAT: '엔냇 nnat 나글리에리 naglieri 영재 비언어 gifted', OLSAT: '올샛 olsat 오티스 otis 영재 gifted', STAR: '스타 star renaissance 르네상스 진단 미국 학교 리딩 수학 세트', STARR: '스타 리딩 star reading renaissance 르네상스 진단 읽기', STARM: '스타 매스 star math renaissance 르네상스 진단 수학', IREADY: '아이레디 아이레디 iready curriculum 진단 미국 학교',
  HSPT: 'hspt 가톨릭 사립고 고등학교 입시', ACT: '에이씨티 act 대학 입시 칼리지',
  AP_CALCAB: 'ap 에이피 미적분 미적 캘큘러스 calculus calc ab 수학 칼리지보드 대학과목', AP_PRECALC: 'ap 에이피 프리캘 프리캘큘러스 precalculus precalc 수학 함수 칼리지보드',
  AP_STAT: 'ap 에이피 통계 스탯 statistics stats 수학 칼리지보드', AP_BIO: 'ap 에이피 생물 바이오 biology bio 과학 칼리지보드', AP_CHEM: 'ap 에이피 화학 케미 chemistry chem 과학 칼리지보드',
  AP_PSYCH: 'ap 에이피 심리 심리학 사이크 psychology psych 칼리지보드', AP_CYBER: 'ap 에이피 사이버보안 보안 사이버 cybersecurity cyber security 네트워크 칼리지보드',
};
const norm = (x) => String(x).toLowerCase().replace(/[\s·\-–/&()]+/g, '');
const examHaystack = (type, m) => norm([type, m.name, m.sub, ...(m.points || []), ...(EXAM_TAGS[type] || []), EXAM_ALIASES[type] || ''].join(' '));
/** Search box over every exam (US + 국내 레테). Empty query → this page's own cards; otherwise matches from both lists. */
function examSearch(grid, cardsFor, own) {
  const all = Object.entries(EXAM_META);
  const msg = h('p', { class: 'muted small search-empty', hidden: true });
  const input = h('input', { type: 'search', class: 'exam-search-in', placeholder: '시험 검색 — 예: 토플, 사립, 영재, 7세, 국어', 'aria-label': '시험 검색', autocomplete: 'off', maxlength: 40 });
  const run = () => {
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean).map(norm).filter(Boolean);
    const list = words.length ? all.filter(([t, m]) => { const hay = examHaystack(t, m); return words.every((w) => hay.includes(w)); }) : all.filter(own);
    grid.replaceChildren(...cardsFor(list));
    msg.hidden = !!(list.length || !words.length);
    msg.textContent = list.length ? '' : `“${input.value.trim()}”에 맞는 시험이 없습니다. 다른 단어로 찾아보세요.`;
  };
  input.addEventListener('input', run);
  input.addEventListener('keydown', (e) => { if (e.key === 'Escape') { input.value = ''; run(); } });
  return h('div', { class: 'exam-search', role: 'search' }, h('span', { class: 'ico', 'aria-hidden': 'true' }, '⌕'), input, msg);
}
// An exam appears once something is on sale for it (new exams stay hidden until their question bank is live). While prices are loading, show all.
const onSale = (list, products) => (products.length ? list.filter(([t]) => products.some((p) => p.exam_type === t)) : list);
function examCard(type, m, i, products, payment) {
  return h('div', { class: 'exam-card', style: `--accent:${m.accent}` },
      h('div', { class: 'idx' }, h('span', {}, h('b', {}), `0${i + 1}`), h('span', {}, m.label || (m.kr ? '레테' : type))),
      h('h3', {}, m.name), h('div', { class: 'sub' }, m.sub),
      h('div', { class: 'card-links' }, h('a', { href: `#/info/${type}` }, '시험 안내'), h('a', { class: 'try', href: `#/sample/${type}` }, '무료 샘플 5문항 →')),
      h('div', { class: 'tags' }, (EXAM_TAGS[type] || []).map((x) => h('span', {}, x))),
      h('ul', {}, m.points.map((x) => h('li', {}, x))),
      h('div', { class: 'push' }, payment.bank === undefined ? h('p', { class: 'small muted price-loading' }, '가격 불러오는 중…') : null, (() => {
        const mine = products.filter((p) => p.exam_type === type), one = mine.find((x) => x.attempts === 1);
        return mine.length ? h('div', { class: 'plans' }, mine.map((p) => {
          const off = one && p.attempts > 1 ? Math.round((1 - p.price_krw / (one.price_krw * p.attempts)) * 100) : 0;
          return h('button', { type: 'button', class: 'plan-tile' + (off > 0 ? ' best' : ''), onclick: () => buy(p, payment), 'aria-label': `${m.name} ${p.attempts}회권 ${money(p.price_krw, 'KRW')} 구매` },
            h('span', { class: 'pt' }, p.id === 'p-test' ? '결제 테스트' : `${p.attempts}회권`, off > 0 ? h('em', { class: 'save' }, `−${off}%`) : null),
            h('span', { class: 'price' }, money(p.price_krw, 'KRW')),
            h('span', { class: 'pd' }, p.attempts > 1 ? `회당 ${money(Math.round(p.price_krw / p.attempts / 100) * 100, 'KRW')}` : `${p.valid_days}일 이용`),
            h('span', { class: 'go' }, '구매 →'));
        })) : null;
      })()),
    );
}

// AP shows up in the menu and tabs once an AP product is on sale (its banks are verified).
const apLive = () => !!productsCache?.v?.products?.some((p) => /^AP_/.test(p.exam_type));
const catTabs = (cur) => h('div', { class: 'cattabs', role: 'tablist' }, [['us', '#/', '미국 시험', 'MAP · SSAT · ISEE · SAT …'], ...(apLive() || cur === 'ap' ? [['ap', '#/ap', 'AP', 'Calculus · Statistics · Biology …']] : []), ['kr', '#/kr', '국내 레테 · 검정', '영어 · 국어 · 수학 레테 · 검정']].map(([k, href, t, d]) => h('a', { href, class: k === cur ? 'on' : '', role: 'tab', 'aria-selected': k === cur ? 'true' : 'false' }, h('b', {}, t), h('span', {}, d))));

async function pageKr() {
  const { products, payment } = await getProducts();
  const krTypes = Object.entries(EXAM_META).filter(([, m]) => m.kr);
  const head = (n, k, t, d) => h('div', { class: 'section-title' }, h('div', {}, h('div', { class: 'kicker' }, `${n} — ${k}`), h('h2', {}, t), d ? h('p', {}, d) : null));
  mount(
    h('section', { class: 'hero kr-hero' },
      h('div', {},
        h('span', { class: 'eyebrow' }, '★ 국내 학원 레벨테스트 · 검정 시험'),
        h('h1', {}, '레테, ', h('span', { class: 'hl' }, '미리'), ' 보고 가세요.', h('em', {}, '영어 9–12세 · 국어 문해력 7–12세 · 수학 사고력 7–12세 · TOSEL · 한국사능력검정')),
        h('p', { class: 'lead' }, '학원 입학 레벨테스트와 같은 구성과 시간으로 미리 풀어 보고, 나이별 기준에 맞춘 판정과 보완할 영역을 바로 확인하세요. ' + (essayOn() ? '라이팅·서술형은 선생님이 채점합니다.' : '결과는 시험이 끝나는 즉시 확인할 수 있습니다.')),
        h('div', { class: 'row' }, h('a', { class: 'btn lg', href: '#kr-tests', onclick: (e) => { e.preventDefault(); document.getElementById('kr-tests')?.scrollIntoView({ behavior: 'smooth' }); } }, '레테 고르기 →'), me ? h('a', { class: 'btn lg alt', href: '#/me' }, '내 시험') : h('a', { class: 'btn lg alt', href: '#/register' }, '회원가입'))),
      h('div', { class: 'kr-levels', 'aria-hidden': 'true' },
        h('div', { class: 'kicker' }, '영어 레테 기준 리딩 레벨'),
        [[9, '3.5'], [10, '4.5'], [11, '5.5'], [12, '6.5']].map(([a, sr], i) => h('div', { class: 'krl' }, h('b', {}, `${a}세`), h('span', { class: 'bar' }, h('i', { style: `width:${30 + i * 22}%` })), h('em', {}, `SR ${sr}`))),
        h('p', { class: 'small muted' }, 'SR = 미국 학년 기준 독해 수준 (3.5 = 3학년 5개월)'))),
    catTabs('kr'),
    h('div', { id: 'kr-tests' }), head('01', 'Level tests', '레테 · 검정 고르기', '시험을 시작할 때 아이 나이에 맞는 레벨을 고릅니다. 회원정보에 학년(예: 초3)이나 나이(예: 10세)를 적어 두면 자동으로 추천합니다.'),
    (() => { const grid = h('div', { class: 'index kr-index' }); const cards = (l) => onSale(l, products).map(([type, m], i) => examCard(type, m, i, products, payment)); grid.replaceChildren(...cards(krTypes)); return [examSearch(grid, cards, ([, m]) => m.kr), grid]; })(),
    payment.bank === undefined || products.some((p) => krTypes.some(([t]) => t === p.exam_type)) ? null : h('p', { class: 'notice' }, '레테 문항을 검수하고 있습니다. 곧 구매하실 수 있습니다.'),
    head('02', 'Structure', '구성과 시간'),
    h('div', { class: 'kr-tables' },
      h('div', { class: 'card' }, h('h3', {}, '영어 레테'), h('table', {}, [['Reading', '지문 3개 · 15문항', '30분'], ['Vocabulary', '15문항', '10분'], ['Grammar', '15문항', '12분']].concat(essayOn() ? [['Writing · Creative', '1편 (선생님 채점)', '15분'], ['Writing · Expository', '1편 (선생님 채점)', '15분']] : []).map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))),
        h('p', { class: 'small muted' }, '나이별 기준: 9세 SR 3.5 · 10세 SR 4.5 · 11세 SR 5.5 · 12세 SR 6.5. 지문은 350–400단어, 픽션과 논픽션을 섞어 출제합니다.')),
      h('div', { class: 'card' }, h('h3', {}, '국어 문해력 레테'), h('table', {}, [['비문학 독해', '지문 2개 · 8문항', '20분'], ['문학 독해', '지문 2개 · 8문항', '20분'], ['어휘·어법', '10문항', '10분']].concat(essayOn() ? [['서술형', '1문항 (선생님 채점)', '15분']] : []).map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))),
        h('p', { class: 'small muted' }, '지문 길이: 7세 250–350자 → 12세 1,500–1,900자로 나이에 따라 길어집니다.')),
      h('div', { class: 'card' }, h('h3', {}, '수학 사고력 레테'), h('table', {}, [['수·연산 감각', '6문항', '12분'], ['도형·공간', '6문항', '12분'], ['규칙·추론', '6문항', '12분'], ['문제해결', '6문항', '14분']].map((r) => h('tr', {}, r.map((c) => h('td', {}, c))))),
        h('p', { class: 'small muted' }, '객관식과 단답형(숫자 입력)을 섞어 출제하며, 도형 문항은 그림으로 제시합니다.'))),
    head('03', 'Result', '결과는 이렇게 나옵니다'),
    h('div', { class: 'steps' }, [['영역별 점수', '영역마다 100점 환산 점수와 정답 수'], ['판정', '영어: 추정 SR과 반 판정 · 국어·수학: 최상위~기초 5단계'], ['보완 영역', '가장 약한 영역과 문항별 해설']].concat(essayOn() ? [['선생님 채점', '라이팅·서술형 점수와 코멘트 (채점 후 알림)']] : [['바로 확인', '시험이 끝나는 즉시 결과와 해설 확인']]).map(([t, d]) => h('div', { class: 'step' }, h('h3', {}, t), h('p', {}, d)))),
    h('p', { class: 'small muted', style: 'margin-top:18px' }, '※ 이 레테는 형식과 난이도를 참고해 새로 만든 연습용 시험이며 특정 학원과 무관합니다. 실제 반 배정 기준은 학원마다 다릅니다.'),
  );
}

async function pageAp() {
  const { products, payment } = await getProducts();
  const apTypes = Object.entries(EXAM_META).filter(([, m]) => m.ap);
  const head = (n, k, t, d) => h('div', { class: 'section-title' }, h('div', {}, h('div', { class: 'kicker' }, `${n} — ${k}`), h('h2', {}, t), d ? h('p', {}, d) : null));
  const rows = [['AP Calculus AB', 'Part A 30문항 · 60분 (계산기 불가)', 'Part B 15문항 · 45분 (그래핑 계산기)'], ['AP Precalculus', 'Part A 28문항 · 80분 (계산기 불가)', 'Part B 12문항 · 40분 (그래핑 계산기)'], ['AP Statistics', '42문항 · 90분', '계산기 사용 가능'], ['AP Biology', '60문항 · 90분', '4지선다'], ['AP Chemistry', '60문항 · 90분', '계산기 불가'], ['AP Psychology', '75문항 · 90분', '4지선다'], ['AP Cybersecurity', '60문항 · 80분', '4지선다']];
  mount(
    h('section', { class: 'hero kr-hero' },
      h('div', {},
        h('span', { class: 'eyebrow' }, '★ Advanced Placement · Section I'),
        h('h1', {}, 'AP, ', h('span', { class: 'hl' }, '5점'), '을 향해.', h('em', {}, 'Calculus AB · Precalculus · Statistics · Biology · Chemistry · Psychology · Cybersecurity')),
        h('p', { class: 'lead' }, 'AP 시험의 객관식(Section I)을 실제와 같은 문항 수와 시간으로 풀어 보세요. 끝나는 즉시 단원별 해설과 함께 예상 AP 점수(1–5)를 알려 드립니다.'),
        h('div', { class: 'row' }, h('a', { class: 'btn lg', href: '#ap-tests', onclick: (e) => { e.preventDefault(); document.getElementById('ap-tests')?.scrollIntoView({ behavior: 'smooth' }); } }, '과목 고르기 →'), me ? h('a', { class: 'btn lg alt', href: '#/me' }, '내 시험') : h('a', { class: 'btn lg alt', href: '#/register' }, '회원가입'))),
      h('div', { class: 'kr-levels', 'aria-hidden': 'true' },
        h('div', { class: 'kicker' }, '예상 AP 점수'),
        [['5', '매우 우수', 92], ['4', '우수', 74], ['3', '학점 인정선', 56], ['2', '보통', 38]].map(([a, t, w]) => h('div', { class: 'krl' }, h('b', {}, a), h('span', { class: 'bar' }, h('i', { style: `width:${w}%` })), h('em', {}, t))),
        h('p', { class: 'small muted' }, '객관식 정답률로 추정합니다. 서술형(FRQ)은 포함하지 않습니다.'))),
    catTabs('ap'),
    h('div', { id: 'ap-tests' }), head('01', 'Subjects', 'AP 과목 고르기', '각 과목은 1회 응시마다 겹치지 않는 문항으로 출제됩니다. 계산기 파트에서는 본인의 그래핑 계산기나 Desmos 계산기를 쓰세요.'),
    (() => { const grid = h('div', { class: 'index kr-index' }); const cards = (l) => onSale(l, products).map(([type, m], i) => examCard(type, m, i, products, payment)); grid.replaceChildren(...cards(apTypes)); return [examSearch(grid, cards, ([, m]) => m.ap), grid]; })(),
    payment.bank === undefined || products.some((p) => apTypes.some(([t]) => t === p.exam_type)) ? null : h('p', { class: 'notice' }, 'AP 문항을 검수하고 있습니다. 곧 구매하실 수 있습니다.'),
    head('02', 'Structure', '구성과 시간 (Section I)'),
    h('div', { class: 'card' }, h('table', {}, rows.map((r) => h('tr', {}, r.map((c, i) => (i ? h('td', {}, c) : h('td', {}, h('b', {}, c)))))))),
    head('03', 'Result', '결과는 이렇게 나옵니다'),
    h('div', { class: 'steps' }, [['예상 AP 점수', '객관식 정답률을 1–5점 척도로 환산'], ['파트별 정답률', 'Calculus·Precalculus는 계산기 불가/가능 파트를 따로'], ['문항별 해설', '틀린 문제는 오답 노트로 다시 풀기']].map(([t, d]) => h('div', { class: 'step' }, h('h3', {}, t), h('p', {}, d)))),
    h('p', { class: 'small muted', style: 'margin-top:18px' }, '※ AP®는 College Board의 등록상표이며, 이 사이트는 College Board와 무관합니다. 모든 문항은 과목 체계와 난이도를 참고해 새로 만든 연습용 문항입니다.'),
  );
}

let prefetchProducts = null;
// The home pages never wait long for prices: after 1.5 s they render with "가격 불러오는 중" and redraw when the list arrives.
let productsCache = null;
const getProducts = async () => {
  if (productsCache && Date.now() - productsCache.at < 60000) return productsCache.v;
  const pre = prefetchProducts; prefetchProducts = null;
  const p = (pre ? pre.then((v) => v || Promise.reject(new Error('products'))) : api('GET', '/products')).then((v) => { productsCache = { at: Date.now(), v }; if (apLive() && !$nav.querySelector('a[href="#/ap"]')) renderNav(); return v; });
  const quick = await Promise.race([p, new Promise((r) => setTimeout(() => r(null), 1500))]);
  if (quick) return quick;
  const hash = location.hash;
  p.then(async () => { if (location.hash !== hash || document.querySelector('.modal')) return; const y = window.scrollY; await route(); window.scrollTo(0, y); })
    .catch(() => { document.querySelectorAll('.price-loading').forEach((x) => { x.textContent = '가격을 불러오지 못했습니다. 새로고침해 주세요.'; }); });
  return { products: [], payment: {}, loading: true };
};
async function pageHome() {
  const { products, payment } = await getProducts();
  const toExams = () => document.getElementById('exams')?.scrollIntoView({ behavior: 'smooth' });
  const head = (n, k, t, d) => h('div', { class: 'section-title' }, h('div', {}, h('div', { class: 'kicker' }, `${n} — ${k}`), h('h2', {}, t), d ? h('p', {}, d) : null));
  const live = onSale(Object.entries(EXAM_META).filter(([, m]) => !m.kr && !m.ap), products).map(([, m]) => m.name);
  mount(
    h('section', { class: 'hero' },
      h('div', {},
        h('span', { class: 'eyebrow' }, '★ U.S. admissions test prep'),
        h('h1', {}, 'Practice like', h('br'), 'it\'s ', h('span', { class: 'hl it' }, 'test day'), '.', h('em', {}, live.join(' / '))),
        h('p', { class: 'lead' }, '실제 시험과 같은 형식, 같은 시간 압박. 결제하면 곧바로 응시할 수 있고, 끝나는 즉시 영역별 점수와 문항별 해설이 나옵니다.'),
        h('div', { class: 'row' }, h('button', { class: 'btn lg', onclick: toExams }, 'Browse tests →'), me ? h('a', { class: 'btn lg alt', href: '#/me' }, '내 시험') : h('a', { class: 'btn lg alt', href: '#/register' }, '회원가입')),
        h('div', { class: 'chips' }, [['10,000+', 'original questions'], [String(onSale(Object.entries(EXAM_META), products).length), 'test types'], ['0s', 'wait for your score']].map(([b, t]) => h('div', {}, h('b', {}, b), t)))),
      h('div', { class: 'mock', 'aria-hidden': 'true' },
        h('div', { class: 'mrow' }, h('b', { style: 'font-weight:500' }, 'Verbal / 03'), h('span', {}, '08:42')),
        h('div', { class: 'mq' }, 'Author is to book as composer is to ___'),
        [['A', 'song', true], ['B', 'piano'], ['C', 'concert'], ['D', 'singer']].map(([l, t, sel]) => h('div', { class: 'mc' + (sel ? ' sel' : '') }, h('b', {}, l), t)),
        h('div', { class: 'mbar' }, h('i'))),
    ),
    h('div', { class: 'marquee', 'aria-hidden': 'true' }, h('div', {}, [0, 1].map(() => live.map((x) => h('span', {}, x, h('i', {}, '★')))))),
    h('div', { id: 'exams' }), catTabs('us'), head('01', 'Exams', 'Choose your test', '원하는 시험과 횟수권을 고르세요. 결제가 확인되면 이용권이 즉시 지급됩니다.'),
    (() => { const grid = h('div', { class: 'index' }); const cards = (l) => onSale(l, products).map(([type, m], i) => examCard(type, m, i, products, payment)); grid.replaceChildren(...cards(Object.entries(EXAM_META).filter(([, m]) => !m.kr && !m.ap))); return [examSearch(grid, cards, ([, m]) => !m.kr && !m.ap), grid]; })(),
    head('02', 'Process', 'How it works', '가입부터 리포트까지, 군더더기 없이.'),
    h('div', { class: 'steps' }, [['회원가입', '이메일로 가입하고 학년을 입력합니다.'], ['결제', '결제가 확인되면 이용권이 바로 지급됩니다. 무통장입금은 입금 확인 후 지급됩니다.'], ['응시', '영역별 타이머와 함께 실전처럼 응시합니다.'], ['리포트', '점수·해설·성장 추이를 확인하고 PDF로 저장합니다.']].map(([t, d]) => h('div', { class: 'step' }, h('h3', {}, t), h('p', {}, d)))),
    head('03', 'Features', 'What you get'),
    h('div', { class: 'features' }, [['실전형 출제', '서버가 한 문항씩 출제하고 정답은 노출되지 않습니다. 새로고침해도 이어서 풀 수 있습니다.'], ['성장 추이', '같은 시험을 반복 응시하면 점수 변화를 그래프로 보여줍니다.'], ['해설 리포트', '문항별 정답·내 답·해설과 영역별 강약점을 제공합니다.'], ['듣기 · 말하기', '듣기는 음성으로 재생하고, 말하기는 브라우저에서 바로 녹음합니다.'], ['안전한 결제', '금액은 서버에서 검증하고, 결제·입금이 확인되면 이용권을 지급하고 메일로 알려 드립니다.'], ['PDF 저장', '리포트를 인쇄하거나 PDF로 저장해 상담에 활용하세요.']].map(([t, d], i) => h('div', { class: 'feature' }, h('div', { class: 'fi' }, `0${i + 1}`), h('div', {}, h('b', {}, t), h('span', {}, d))))),
    head('04', 'FAQ', 'Questions, answered'),
    FAQ.map(([q, a]) => h('details', { class: 'faq' }, h('summary', {}, q), h('p', {}, a))),
    h('div', { class: 'cta-band' }, h('div', {}, h('h2', {}, 'Ready for test day?'), h('p', {}, '결제 확인 후 바로 시작 · 결과는 즉시 확인')), h('button', { class: 'btn lg', onclick: toExams }, 'Choose your test →')),
  );
}

const PAY_METHODS = [['CARD', '신용·체크카드'], ['VIRTUAL_ACCOUNT', '가상계좌'], ['TRANSFER', '실시간 계좌이체'], ['MOBILE', '휴대폰 결제']];
let paying = false;
const once = (fn) => async (...a) => { if (paying) return; paying = true; try { await fn(...a); } finally { paying = false; } };
function buy(p, payment) {
  if (!me) { toast('먼저 로그인해 주세요.'); location.hash = '#/login'; return; }
  const close = () => modal.remove();
  let method = 'CARD';
  // Customers get one KRW option (KCP direct if configured, else PortOne); admins see every configured provider to try them.
  const krw = [payment.kcp && ['kcp', 'NHN KCP 결제'], payment.portone && ['portone', '포트원 결제 (KCP 등)']].filter(Boolean);
  const shown = me.role === 'admin' ? krw : krw.slice(0, 1);
  const methodBtns = PAY_METHODS.filter(([k]) => !(k === 'VIRTUAL_ACCOUNT' && shown[0]?.[0] === 'kcp')).map(([k, l]) => h('button', { type: 'button', class: 'btn alt sm' + (k === method ? ' on' : ''), onclick: (e) => { method = k; methodBtns.forEach((b) => b.classList.toggle('sel', b === e.currentTarget)); } }, l));
  methodBtns[0].classList.add('sel');
  // Coupon: checked server-side, the discounted price is shown on the pay buttons and re-validated when the order is created.
  let coupon = null, gift = false;
  const priceKs = [], priceU = h('span', {}, money(p.price_usd_cents, 'USD'));
  const newPriceK = () => { const x = h('span', {}, money(p.price_krw, 'KRW')); priceKs.push(x); return x; };
  const showPrice = (r) => { // r = coupon check result, or null for list price
    priceKs.forEach((x) => x.replaceChildren(...(r ? [h('s', { class: 'muted' }, money(p.price_krw, 'KRW')), ' ', money(r.krw, 'KRW')] : [money(p.price_krw, 'KRW')])));
    priceU.textContent = money(r ? r.usd : p.price_usd_cents, 'USD');
  };
  const cpIn = h('input', { placeholder: '쿠폰 코드', class: 'grow', autocomplete: 'off', style: 'text-transform:uppercase' });
  const cpMsg = h('div', { class: 'small' });
  const cpBox = p.id === 'p-test' ? null : h('div', { class: 'coupon' }, h('label', {}, '쿠폰'), h('div', { class: 'row', style: 'flex-wrap:nowrap' }, cpIn,
    h('button', { type: 'button', class: 'btn sm alt', onclick: guard(async () => {
      cpMsg.className = 'small'; cpMsg.textContent = ''; coupon = null; showPrice(null);
      if (!cpIn.value.trim()) return;
      try { const r = await api('POST', '/coupons/check', { code: cpIn.value, productId: p.id }); coupon = r.coupon; showPrice(r); cpMsg.className = 'small ok-text'; cpMsg.textContent = `✓ ${r.label} 적용`; }
      catch (e) { cpMsg.className = 'small err'; cpMsg.textContent = e.message; }
    }) }, '적용')), cpMsg);
  // 무통장입금: depositor name + optional cash receipt, then the account details page
  const bankBox = payment.bank && p.id !== 'p-test' ? (() => {
    const dep = h('input', { value: me.name || '', maxlength: 20, placeholder: '입금하실 분 이름' });
    const crType = h('select', {}, [['none', '현금영수증 신청 안 함'], ['personal', '소득공제용 (휴대폰 번호)'], ['business', '지출증빙용 (사업자등록번호)']].map(([v, l]) => h('option', { value: v }, l)));
    const crNum = h('input', { inputmode: 'numeric', placeholder: '번호 (숫자만)', hidden: true });
    crType.onchange = () => { crNum.hidden = crType.value === 'none'; };
    return h('div', { class: 'notice', hidden: !!(shown.length || payment.stripe), style: 'margin-top:14px' },
      h('b', {}, '무통장입금'), h('p', { class: 'small' }, (shown.length ? '' : '현재는 무통장입금만 가능합니다. ') + '주문 후 안내되는 계좌로 입금하시면 30분~1시간 안에 확인하고 이용권을 지급해 드립니다. (입금 기한 3일)'),
      field('입금자명', dep), field('현금영수증', h('div', { class: 'row', style: 'gap:8px' }, crType, crNum)),
      h('button', { class: 'btn', onclick: guard(once(async () => {
        const r = await api('POST', '/pay/bank/order', { productId: p.id, coupon, gift, depositor: dep.value, cashReceipt: { type: crType.value, number: crNum.value } });
        close(); location.hash = `#/pay/bank?order=${r.orderId}`;
      })) }, '주문하고 계좌 받기'));
  })() : null;
  const modal = h('div', { class: 'modal', onclick: (e) => e.target === modal && close() }, h('div', { class: 'card' },
    h('div', { class: 'kicker' }, 'Checkout'), h('h3', {}, p.title), h('p', { class: 'muted small' }, `${p.attempts}회 응시 · 유효기간 구매일로부터 ${p.valid_days}일 (기간 내 미사용 분은 소멸)`),
    shown.length ? h('div', {}, h('label', {}, '결제 수단'), h('div', { class: 'row paymethods' }, methodBtns)) : null,
    shown.length || payment.stripe || payment.bank ? cpBox : null,
    (shown.length || payment.stripe || payment.bank) && p.id !== 'p-test' ? h('label', { class: 'giftchk' }, h('input', { type: 'checkbox', style: 'width:auto', onchange: (e) => (gift = e.target.checked) }), ' 선물하기 — 이용권 대신 ', h('b', {}, '선물 코드'), '를 이메일로 받습니다') : null,
    h('div', { class: 'row', style: 'margin-top:18px' },
      shown.map(([k, l], i) => h('button', { class: 'btn', onclick: guard(once(() => (k === 'kcp' ? payKcp(p, close, method, coupon, gift) : payPortone(p, close, method, coupon, gift)))) }, me.role === 'admin' ? l + ' · ' : '결제하기 · ', newPriceK())),
      payment.stripe ? h('button', { class: 'btn alt', onclick: guard(once(() => payStripe(p, coupon, gift))) }, 'International card · ', priceU) : null,
      payment.bank && p.id !== 'p-test' ? h('button', { class: 'btn alt', onclick: () => { bankBox.hidden = false; bankBox.querySelector('input')?.focus(); } }, '무통장입금 · ', newPriceK()) : null,
    ),
    bankBox,
    !shown.length && !payment.stripe && !payment.bank ? (me.role === 'admin'
      ? (() => { // admin, nothing connected yet: start selling right here with 무통장입금
        const f = h('form', { onsubmit: guard(async (e) => { e.preventDefault(); await api('POST', '/admin/bank-account', { bank: f.bank.value, account: f.account.value, holder: f.holder.value }); productsCache = null; toast('저장됨 · 이제 무통장입금으로 판매할 수 있습니다'); close(); const r = await getProducts(); buy(p, r.payment); }) },
          h('div', { class: 'row', style: 'gap:8px' }, h('input', { name: 'bank', placeholder: '은행 (예: 국민은행)', required: true, style: 'flex:1 1 120px' }), h('input', { name: 'holder', placeholder: '예금주', required: true, style: 'flex:1 1 100px' })),
          h('input', { name: 'account', placeholder: '계좌번호', inputmode: 'numeric', required: true, style: 'margin-top:8px' }),
          h('button', { class: 'btn', style: 'margin-top:10px' }, '저장하고 무통장입금 시작'));
        return h('div', { class: 'notice' }, h('b', {}, '아직 결제 수단이 없습니다 — 무통장입금으로 바로 시작하세요.'),
          h('p', { class: 'small' }, '입금받을 계좌를 넣으면 이 창에 무통장입금이 나타납니다. 고객이 주문하면 관리자 → 주문에서 “입금 확인”을 눌러 이용권을 지급합니다. (카드 결제는 PG 계약 후 결제설정에서 추가)'), f,
          h('a', { class: 'small', href: '#/admin/payments', onclick: close }, '결제설정 보기 →'));
      })()
      : h('p', { class: 'err' }, '지금은 결제를 받을 수 없습니다. 잠시 후 다시 시도하거나 고객센터로 문의해 주세요.')) : null,
    h('p', { style: 'margin-top:16px' }, h('button', { class: 'btn alt sm', onclick: close }, '닫기')),
  ));
  document.body.append(modal);
}
async function payStripe(p, coupon, gift) { const { url } = await api('POST', '/pay/stripe/checkout', { productId: p.id, coupon, gift }); location.href = url; }
async function payKcp(p, close, method, coupon, gift) {
  if (method === 'VIRTUAL_ACCOUNT') throw new Error('가상계좌는 무통장입금을 이용해 주세요. 카드·계좌이체·휴대폰 중에서 선택해 주세요.');
  const mobile = /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const r = await api('POST', '/pay/kcp/register', { productId: p.id, payMethod: method, coupon, gift, mobile });
  document.forms.order_info?.remove();
  const f = h('form', { name: 'order_info', method: r.form.method, action: r.form.action, style: 'display:none' },
    Object.entries(r.form.fields).map(([k, v]) => h('input', { type: 'hidden', name: k, value: v })));
  document.body.append(f);
  if (r.mode === 'mobile') { f.submit(); return; }
  close(); // KCP's layer must not sit under our modal
  // PC: KCP's script opens its window; m_Completepayment receives the result and we POST it to our server for approval.
  if (!window.KCP_Pay_Execute_Web) await new Promise((res, rej) => { const s = h('script', { src: r.script }); s.onload = res; s.onerror = () => rej(new Error('KCP 결제창을 불러오지 못했습니다.')); document.head.append(s); });
  window.m_Completepayment = (FormOrJson, closeEvent) => {
    window.GetField(f, FormOrJson);
    if (f.res_cd.value === '0000') f.submit();
    else { toast(f.res_msg.value ? `[${f.res_cd.value}] ${f.res_msg.value}` : '결제가 취소되었습니다.'); closeEvent(); }
  };
  // kcp_spay_hub.js loads its helper scripts asynchronously; a call made before they are in place does nothing, so retry until the window frame shows up.
  const before = new Set(document.querySelectorAll('iframe')), opened = () => [...document.querySelectorAll('iframe')].some((x) => !before.has(x));
  for (let i = 0; i < 8 && !opened(); i++) {
    try { window.KCP_Pay_Execute_Web(f); } catch { /* KCP throws to end the script when its window opens */ }
    for (let w = 0; w < 10 && !opened(); w++) await new Promise((r) => setTimeout(r, 100));
  }
  if (!opened()) throw new Error('KCP 결제창을 열지 못했습니다. 팝업·광고 차단을 끄고 다시 시도해 주세요.');
}
async function payPortone(p, close, method = 'CARD', coupon, gift) {
  const o = await api('POST', '/pay/portone/prepare', { productId: p.id, coupon, gift });
  if (!window.PortOne) await new Promise((res, rej) => { const s = h('script', { src: 'https://cdn.portone.io/v2/browser-sdk.js' }); s.onload = res; s.onerror = () => rej(new Error('결제 모듈을 불러오지 못했습니다.')); document.head.append(s); });
  const req = {
    storeId: o.storeId, channelKey: o.channelKey, paymentId: o.paymentId, orderName: o.orderName, totalAmount: o.totalAmount,
    currency: 'CURRENCY_KRW', payMethod: method, customer: o.customer, redirectUrl: `${location.origin}/?portone_order=${o.orderId}`,
  };
  if (method === 'VIRTUAL_ACCOUNT') req.virtualAccount = { accountExpiry: { validHours: 72 } };
  if (method === 'MOBILE') req.productType = 'PRODUCT_TYPE_DIGITAL';
  const resp = await window.PortOne.requestPayment(req);
  if (resp?.code) { toast(resp.message || '결제가 취소되었습니다.'); return; }
  close();
  location.hash = `#/pay/success?order=${o.orderId}&provider=portone`;
}

async function pagePayBank(q) {
  const v = await api('GET', `/pay/bank/${encodeURIComponent(q.order || '')}`);
  const a = v.account || {};
  const copy = (t) => h('button', { class: 'btn sm alt', onclick: () => copyText(t) }, '복사');
  const head = { awaiting_deposit: ['Awaiting deposit', '입금을 기다리고 있습니다.'], paid: ['Payment complete', '입금이 확인되었습니다.'], failed: ['Cancelled', '취소된 주문입니다.'], refunded: ['Refunded', '환불된 주문입니다.'] }[v.status] || ['Order', v.status];
  mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, head[0]), h('h2', {}, head[1]),
    v.status === 'awaiting_deposit' ? h('p', {}, '아래 계좌로 입금해 주시면 30분~1시간 안에 확인하고 이용권을 지급한 뒤 이메일로 알려 드립니다. 같은 안내를 이메일로도 보내 드렸습니다.') : null,
    v.status === 'paid' ? h('p', {}, '이용권이 지급되었습니다.') : null,
    h('table', {}, [['상품', v.title], ['입금액', h('b', {}, money(v.amount, 'KRW'))], ['은행', a.bank], ['계좌번호', h('span', {}, h('b', {}, a.account), ' ', copy(String(a.account || '').replace(/-/g, '')))], ['예금주', a.holder], ['입금자명', v.depositor],
      ['현금영수증', v.cashReceipt ? `${v.cashReceipt.type === 'business' ? '지출증빙' : '소득공제'} · ${v.cashReceipt.number}` : '신청 안 함'], v.status === 'awaiting_deposit' ? ['입금기한', date(v.expiresAt)] : null]
      .filter(Boolean).map(([k, x]) => h('tr', {}, h('th', {}, k), h('td', {}, x)))),
    v.status === 'awaiting_deposit' ? h('p', { class: 'small muted' }, '입금자명과 금액이 주문과 같아야 빨리 확인됩니다. 기한 안에 입금이 없으면 주문은 자동 취소됩니다.') : null,
    h('div', { class: 'row' }, h('a', { class: 'btn', href: v.status === 'paid' ? '#/me' : '#/me' }, '내 시험 →'),
      v.status === 'awaiting_deposit' ? h('button', { class: 'btn alt', onclick: guard(async () => { if (!confirm('이 주문을 취소할까요?')) return; await api('POST', `/pay/bank/${v.orderId}/cancel`); toast('주문을 취소했습니다.'); pagePayBank(q); }) }, '주문 취소') : null)));
}
async function pagePaySuccess(q) {
  mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Payment'), h('h2', {}, '결제 확인 중'), h('p', { class: 'muted' }, '잠시만 기다려 주세요.')));
  const done = () => mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Payment complete'), h('h2', {}, '결제가 완료되었습니다.'), h('p', {}, '이용권이 지급되었습니다. 지금 바로 시험을 시작할 수 있습니다.'), h('a', { class: 'btn', href: '#/me' }, '내 시험으로 가기 →')));
  for (let i = 0; i < 8; i++) {
    try {
      if (q.provider === 'kcp') { if ((await api('GET', `/orders/${q.order}/status`)).status === 'paid') return done(); }
      else {
        const r = await api('POST', q.provider === 'portone' ? '/pay/portone/complete' : '/pay/stripe/confirm', { orderId: q.order });
        if (r.ok || r.status === 'paid') return done();
        if (r.pending) { // virtual account issued, waiting for the deposit
          const a = r.account || {};
          return mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Awaiting deposit'), h('h2', {}, '입금 대기 중입니다.'),
            h('p', {}, '입금이 확인되면 이용권이 자동으로 지급됩니다. 입금 후 “내 시험”에서 확인하세요.'),
            a.number ? h('table', {}, [['은행', a.bank], ['계좌번호', a.number], ['예금주', a.holder], ['입금액', a.amount ? money(a.amount, 'KRW') : null], ['입금기한', a.expiresAt ? date(Date.parse(a.expiresAt)) : null]].filter((x) => x[1]).map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v)))) : null,
            h('p', {}, h('a', { class: 'btn', href: '#/me' }, '내 시험 →'))));
        }
      }
    } catch (e) { if (q.provider === 'portone') return mount(h('div', { class: 'card intro' }, h('h2', { class: 'err' }, '결제 확인 실패'), h('p', {}, e.message), h('a', { class: 'btn alt', href: '#/' }, '돌아가기'))); }
    await new Promise((r) => setTimeout(r, 1500));
  }
  mount(h('div', { class: 'card intro' }, h('h2', {}, '결제 처리 중'), h('p', {}, '결제 승인이 지연되고 있습니다. 잠시 후 “내 시험”에서 확인해 주세요.'), h('a', { class: 'btn', href: '#/me' }, '내 시험')));
}

function authForm(kind, q = {}) {
  const reg = kind === 'register';
  const err = h('div', { class: 'err' }, q.msg || '');
  const codeBox = h('div', { hidden: true }, field('2단계 인증 코드 (인증 앱의 6자리)', h('input', { name: 'code', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, pattern: '[0-9]{6}' })));
  const f = h('form', { onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    const d = Object.fromEntries(new FormData(f));
    if (codeBox.hidden) delete d.code;
    try {
      await api('POST', reg ? '/auth/register' : '/auth/login', { ...d, agree: !!d.agree });
      me = (await api('GET', '/auth/me')).user; renderNav(); location.hash = me.role === 'admin' && !me.twofa ? '#/me?secure=1' : '#/me';
    } catch (ex) {
      if (ex.data?.need2fa && codeBox.hidden) { codeBox.hidden = false; f.code.focus(); err.textContent = ''; return; }
      err.textContent = ex.message; resetBotCheck();
    }
  } },
    h('h2', {}, reg ? '회원가입' : '로그인'),
    reg ? field('이름(학생/학부모)', h('input', { name: 'name', required: true, maxlength: 60 })) : null,
    field('이메일', h('input', { name: 'email', type: 'email', required: true, autocomplete: 'email' })),
    field('비밀번호' + (reg ? ' (8자 이상, 영문+숫자 섞어서)' : ''), h('input', { name: 'password', type: 'password', required: true, minlength: reg ? 8 : 1, autocomplete: reg ? 'new-password' : 'current-password' })),
    reg ? field('학년 (선택)', h('input', { name: 'grade', placeholder: '예: G5' })) : null,
    reg ? (() => {
      const g = h('div', { hidden: true }, field('보호자(부모님) 이메일', h('input', { name: 'guardian_email', type: 'email', placeholder: '동의 요청 메일을 보냅니다' })),
        h('p', { class: 'small muted' }, '만 14세 미만은 법에 따라 보호자 동의가 필요합니다. 보호자가 메일의 링크에서 동의하면 결제·응시를 할 수 있습니다.'));
      return h('div', { class: 'under14' }, h('label', {}, h('input', { type: 'checkbox', name: 'under14', style: 'width:auto', onchange: (e) => { g.hidden = !e.target.checked; g.querySelector('input').required = e.target.checked; } }), ' 만 14세 미만입니다'), g,
        h('p', { class: 'small muted' }, '부모님이 자녀 여러 명을 관리하려면 부모님 이름으로 가입한 뒤 ', h('b', {}, '내 시험 → 자녀 프로필'), '에서 추가하세요. 자녀는 따로 가입할 필요가 없습니다.'));
    })() : null,
    reg ? h('label', {}, h('input', { type: 'checkbox', name: 'agree', required: true, style: 'width:auto' }), ' ', h('a', { href: '#/terms', target: '_blank' }, '이용약관'), ' 및 ', h('a', { href: '#/privacy', target: '_blank' }, '개인정보처리방침'), '에 동의합니다. (만 14세 미만은 보호자 동의 필요)') : null,
    reg ? null : codeBox, reg ? botCheck() : null,
    err, h('button', { class: 'btn' }, reg ? '가입하기' : '로그인'),
    cfg.kakao ? h('a', { class: 'btn kakao', href: '/api/auth/kakao/start' }, h('span', { class: 'kk' }, '●'), reg ? ' 카카오로 3초 만에 시작하기' : ' 카카오로 로그인') : null,
    h('p', { class: 'small' }, reg ? h('a', { href: '#/login' }, '이미 계정이 있나요?') : [h('a', { href: '#/register' }, '회원가입'), ' · ', h('a', { href: '#/forgot' }, '비밀번호 찾기')]),
  );
  return h('div', { class: 'auth' },
    h('div', { class: 'side' }, h('span', { class: 'eyebrow' }, 'MockTest Lab'), h('div', {}, h('h2', {}, reg ? 'Practice. Score. Improve.' : 'Welcome back.'), h('p', {}, 'MAP · CAT4 · CogAT · SCAT · SSAT · ISEE · SAT · TOEFL Junior · TOEIC Bridge · WIDA'))), f);
}
function pageForgot() {
  const msg = h('p', { class: 'muted' });
  const f = h('form', { class: 'card narrow', onsubmit: guard(async (e) => { e.preventDefault(); try { await api('POST', '/auth/forgot', { email: f.email.value, 'cf-turnstile-response': f['cf-turnstile-response']?.value }); msg.textContent = '가입된 이메일이면 재설정 링크를 보냈습니다.'; } finally { resetBotCheck(); } }) },
    h('h2', {}, '비밀번호 찾기'), field('이메일', h('input', { name: 'email', type: 'email', required: true })), botCheck(), h('button', { class: 'btn' }, '링크 보내기'), msg);
  mount(f);
}
function pageReset(token) {
  const f = h('form', { class: 'card narrow', onsubmit: guard(async (e) => { e.preventDefault(); await api('POST', '/auth/reset', { token, password: f.password.value }); toast('변경되었습니다. 로그인해 주세요.'); location.hash = '#/login'; }) },
    h('h2', {}, '새 비밀번호'), field('새 비밀번호 (8자 이상)', h('input', { name: 'password', type: 'password', minlength: 8, required: true })), h('button', { class: 'btn' }, '변경'));
  mount(f);
}

async function pageMe(q = {}) {
  if (!me) return (location.hash = '#/login');
  const [ov, ord, exs] = await Promise.all([api('GET', '/me/overview'), api('GET', '/orders'), api('GET', '/exams')]);
  const exams = exs.exams;
  const start = (type) => chooseLevel(exams.find((x) => x.type === type), ov.attempts.some((a) => a.exam_type === type && a.status === 'in_progress'));
  const statusBadge = (s) => h('span', { class: 'badge ' + (s === 'graded' ? 'ok' : s === 'submitted' ? 'warn' : '') }, { in_progress: '진행 중', submitted: '채점 대기', graded: '완료' }[s] || s);
  const prof = h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); await api('PATCH', '/auth/me', { name: prof.name.value, grade: prof.grade.value, phone: prof.phone.value }); me.name = prof.name.value; renderNav(); toast('저장되었습니다.'); }) },
    h('input', { name: 'name', class: 'grow', value: me.name, required: true }), h('input', { name: 'grade', class: 'grow', value: me.grade || '', placeholder: '학년' }), h('input', { name: 'phone', class: 'grow', value: me.phone || '', placeholder: '연락처' }), h('button', { class: 'btn sm' }, '저장'));
  const pw = h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); await api('POST', '/auth/password', { current: pw.cur.value, next: pw.nxt.value }); pw.reset(); toast('비밀번호가 변경되었습니다.'); }) },
    h('input', { name: 'cur', type: 'password', class: 'grow', placeholder: '현재 비밀번호', required: true }), h('input', { name: 'nxt', type: 'password', class: 'grow', placeholder: '새 비밀번호 (8자 이상)', minlength: 8, required: true }), h('button', { class: 'btn sm alt' }, '변경'));
  const charts = [...new Set(ov.attempts.map((a) => a.exam_type))].map((t) => ({ t, pts: ov.attempts.filter((a) => a.exam_type === t && a.status === 'graded' && a.score?.overall != null).reverse().map((a) => ({ v: a.score.overall, t: a.finished_at })) }))
    .filter((x) => x.pts.length >= 2).map((x) => growthChart(x.pts, x.t));
  const del = h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); if (!confirm('정말 탈퇴하시겠습니까? 되돌릴 수 없습니다.')) return; await api('POST', '/auth/delete', { password: del.pw.value }); me = null; renderNav(); toast('탈퇴가 완료되었습니다.'); location.hash = '#/'; }) },
    h('input', { name: 'pw', type: 'password', class: 'grow', placeholder: '비밀번호 확인', required: true }), h('button', { class: 'btn sm danger' }, '탈퇴하기'));
  const recheck = guard(async (o) => {
    const r = await api('POST', `/orders/${o.id}/recheck`);
    toast(r.status === 'paid' ? '결제가 확인되어 이용권이 지급되었습니다.' : r.status === 'awaiting_deposit' ? '아직 입금이 확인되지 않았습니다.' : r.error || (r.status === 'failed' ? '결제가 완료되지 않았습니다.' : '결제 승인을 기다리는 중입니다.'));
    pageMe();
  });
  const refund = guard(async (o) => { const reason = prompt(o.provider === 'bank' ? '환불 사유와 환불받을 계좌(은행·계좌번호·예금주)를 입력해 주세요.' : '환불 사유를 입력해 주세요 (선택)'); if (reason === null) return; await api('POST', `/orders/${o.id}/request-refund`, { reason }); toast('환불 요청이 접수되었습니다.'); pageMe(); });
  const gateBox = gateBanner();
  const extra = me.isChild ? [] : [giftCard(), joinClassCard()];
  mount(
    me.isChild ? childBanner() : null,
    gateBox,
    h('h2', {}, `안녕하세요, ${me.name}님`),
    me.isChild ? null : h('div', { class: 'quicklinks' }, [['#/family', '👨‍👩‍👧', '자녀 프로필', '자녀별 이용권·성적 관리'], ['#/practice', '✎', '영역별 연습', '약한 유형만 집중 연습'], me.role === 'teacher' ? ['#/classes', '🏫', '내 반', '학생 성적·이용권 관리'] : ['#/support', '✉', '1:1 문의', '결제·시험·계정 문의']].map(([href, ic, t, d]) => h('a', { href, class: 'ql' }, h('i', {}, ic), h('b', {}, t), h('span', {}, d)))),
    h('div', { class: 'card' }, h('h3', {}, '내 이용권'), ov.entitlements.length ? h('table', {}, h('tr', {}, h('th', {}, '상품'), h('th', {}, '남은 횟수'), h('th', {}, '만료'), h('th', {})),
      ov.entitlements.map((e) => h('tr', {}, h('td', {}, e.title), h('td', {}, e.trial ? h('span', { class: 'badge' }, '관리자 체험') : `${e.remaining}/${e.attempts_total}`), h('td', {}, e.expired ? h('span', { class: 'badge bad' }, '만료') : date(e.expires_at)),
        h('td', {}, e.remaining > 0 && !e.expired ? h('button', { class: 'btn sm', onclick: () => start(e.exam_type) }, '시험 시작') : null)))) : h('p', { class: 'muted' }, '이용권이 없습니다. ', h('a', { href: '#/' }, '시험 상품 보러가기'))),
    ov.attempts.some((a) => a.status === 'in_progress') ? h('div', { class: 'card' }, h('b', {}, '진행 중인 시험이 있습니다.'), h('div', { class: 'row', style: 'margin-top:10px' }, ov.attempts.filter((a) => a.status === 'in_progress').map((a) => h('a', { class: 'btn sm', href: `#/exam/${a.id}` }, `${a.exam_type} 이어서 풀기`)))) : null,
    h('div', { class: 'card' }, h('h3', {}, '응시 기록'), ov.attempts.length ? h('table', {}, ov.attempts.map((a) => h('tr', {}, h('td', {}, a.exam_type, a.level ? h('div', { class: 'small muted' }, (exams.find((x) => x.type === a.exam_type)?.levels || []).find((l) => l.key === a.level)?.name || '') : null), h('td', {}, date(a.started_at)), h('td', {}, statusBadge(a.status)),
      h('td', {}, a.status !== 'in_progress' ? h('a', { href: `#/report/${a.id}` }, '리포트') : null)))) : h('p', { class: 'muted' }, '아직 응시 기록이 없습니다.')),
    h('div', { class: 'card' }, h('h3', {}, '결제 내역'), ord.orders.length ? h('table', {}, ord.orders.map((o) => h('tr', {}, h('td', {}, o.title), h('td', {}, money(o.amount, o.currency)), h('td', {}, date(o.paid_at || o.created_at)), h('td', {}, h('span', { class: 'badge ' + (o.status === 'paid' ? 'ok' : ['awaiting_deposit', 'pending'].includes(o.status) ? 'warn' : 'bad') }, { paid: '결제완료', refunded: '환불', failed: '실패', awaiting_deposit: '입금 대기', pending: '결제 진행중' }[o.status] || o.status)),
      h('td', {}, o.provider === 'bank' && o.status === 'awaiting_deposit' ? h('a', { class: 'btn sm alt', href: `#/pay/bank?order=${o.id}` }, '입금 안내') : ['pending', 'awaiting_deposit'].includes(o.status) ? h('button', { class: 'btn sm alt', onclick: () => recheck(o) }, '결제 확인') : null, o.status === 'paid' && o.provider !== 'admin' ? (o.refund_status === 'pending' ? h('span', { class: 'badge warn' }, '환불 검토중') : o.refund_status === 'rejected' ? h('span', { class: 'badge' }, '환불 거절됨') : h('button', { class: 'btn sm alt', onclick: () => refund(o) }, '환불 요청')) : null)))) : h('p', { class: 'muted' }, '결제 내역이 없습니다.')),
    me.role === 'admin' ? h('div', { class: 'card' }, h('div', { class: 'kicker' }, 'Admin'), h('h3', {}, '관리자 체험 응시'), h('p', { class: 'muted small' }, '결제 없이 모든 시험을 직접 풀어 볼 수 있습니다. (횟수 제한 없음)'), h('div', { class: 'row' }, exams.map((x) => h('button', { class: 'btn sm alt', onclick: () => chooseLevel(x, false) }, x.type === 'TOEFLJ' ? 'TOEFL Jr' : EXAM_META[x.type]?.kr ? EXAM_META[x.type].name : x.type)))) : null,
    charts.length ? h('div', { class: 'card' }, h('h3', {}, '성적 추이 (종합 추정 점수)'), h('div', { class: 'grid' }, charts)) : null,
    h('div', { class: 'card' }, h('h3', {}, '회원 정보'), prof, h('h3', {}, '비밀번호 변경'), pw),
    ...extra,
    me.isChild ? null : securityCard(q),
    h('div', { class: 'card' }, h('h3', {}, '회원 탈퇴'), h('p', { class: 'muted small' }, '탈퇴하면 이름·이메일·연락처와 말하기 녹음이 삭제되고, 응시 결과·결제·활동 기록은 누구인지 알 수 없게 익명화되어 보관됩니다(전자상거래법에 따라 결제 기록 5년).'), del),
  );
}

/* ---------- growth chart (inline SVG) ---------- */
function growthChart(points, label) {
  const W = 320, H = 110, pad = 24, ns = 'http://www.w3.org/2000/svg';
  const mk = (t, a) => { const e = document.createElementNS(ns, t); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
  const ys = points.map((p) => p.v), lo = Math.min(...ys) - 5, hi = Math.max(...ys) + 5;
  const X = (i) => pad + (i * (W - 2 * pad)) / Math.max(1, points.length - 1), Y = (v) => H - pad - ((v - lo) / (hi - lo || 1)) * (H - 2 * pad);
  const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, width: '100%', style: 'max-width:360px', role: 'img', 'aria-label': `${label} 성적 추이` });
  svg.append(mk('polyline', { points: points.map((p, i) => `${X(i)},${Y(p.v)}`).join(' '), fill: 'none', stroke: 'var(--brand)', 'stroke-width': 2.5 }));
  points.forEach((p, i) => {
    svg.append(mk('circle', { cx: X(i), cy: Y(p.v), r: 4, fill: 'var(--brand)' }));
    const t = mk('text', { x: X(i), y: Y(p.v) - 8, 'text-anchor': 'middle', 'font-size': 11, fill: 'currentColor' }); t.textContent = p.v; svg.append(t);
    const d = mk('text', { x: X(i), y: H - 6, 'text-anchor': 'middle', 'font-size': 9, fill: 'var(--muted)' }); d.textContent = new Date(p.t).toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' }); svg.append(d);
  });
  return h('div', {}, h('b', {}, label), svg);
}


/* ---------- exam guides, free sample, wrong-answer notebook ---------- */
const EXAM_INFO = {
  KR_ENG: { about: '영어학원 입학 레벨테스트(레테)를 실전처럼 준비하는 모의 레테입니다. 나이별 기준 리딩 레벨(SR, 미국 학년 기준 독해 수준)에 맞춘 Reading · Vocabulary · Grammar와 Creative · Expository Writing으로 구성됩니다. 모든 지문과 문항은 미국 초등 교과 과정(Common Core)을 바탕으로 새로 만들었습니다.', who: '영어학원 입학·반 이동 레테를 앞둔 9–12세', score: '객관식 정답률로 추정 SR과 판정(상위 반 추천 · 입학 기준 충족 · 보강 후 입학 권장 · 한 단계 아래 권장)을 보여 줍니다. 라이팅은 선생님이 1–6점으로 채점합니다.',
    tips: ['Reading 지문은 350–400단어입니다. 문제를 먼저 보고 근거 문단을 찾아 읽으세요.', 'Vocabulary는 문장 속 뜻(문맥)을 묻는 문제가 많습니다. 앞뒤 문장을 단서로 쓰세요.', 'Grammar는 시제·주어-동사 일치·문장 부호를 순서대로 점검하세요.', 'Writing은 Creative는 시작-사건-마무리, Expository는 주제문-이유 2–3개-결론 틀을 지키세요.'] },
  KR_KOR: { about: '독서·논술 학원의 문해력 레벨테스트처럼, 나이에 맞는 길이의 비문학(설명문·논설문)과 문학(동화·동시·소설·수필)을 읽고 이해·추론하는 힘을 봅니다. 모든 지문은 새로 쓴 창작 글입니다.', who: '독서·논술·국어 학원 레테를 앞둔 7–12세', score: '영역별 100점 환산 점수와 종합 점수, 최상위·상위·중위·기본·기초 5단계 판정, 추천 과정을 보여 줍니다. 서술형은 선생님이 채점합니다.',
    tips: ['비문학은 문단마다 중심 문장에 표시하며 읽으세요.', '문학은 인물의 마음이 바뀌는 장면을 찾으세요.', '"까닭", "알 수 있는 것" 문제는 반드시 지문에서 근거를 찾으세요.', '서술형은 내 생각 + 까닭 + 예시 순서로 쓰세요.'] },
  KR_MATH: { about: '사고력 수학 학원의 레벨테스트처럼 교과 계산을 넘어 수 감각, 도형·공간, 규칙·추론, 문제해결 능력을 봅니다. 모든 문항은 새로 만든 창작 문항입니다.', who: '사고력 수학 학원 레테를 앞둔 7–12세', score: '영역별 100점 환산 점수와 종합 점수, 5단계 판정, 추천 과정을 보여 줍니다.',
    tips: ['그림을 그리거나 표를 만들어 경우를 빠짐없이 세어 보세요.', '규칙 문제는 차이 → 차이의 차이 → 곱 순서로 찾아보세요.', '쌓기나무는 층별로 나누어 세세요.', '답을 구한 뒤 문제 조건에 다시 넣어 확인하세요.'] },
  MAP: { about: 'NWEA가 만든 적응형 학업 진단. 정답이면 더 어려운 문제, 오답이면 더 쉬운 문제가 나와 실제 수준을 정밀하게 찾아갑니다.', who: '미국 초·중등 학생, 국제학교 입학·진급 평가(Reading · Language Usage · Math)', score: 'RIT 점수(대략 100~350)로 표시되며 같은 학생이 반복 응시해 성장 폭을 보는 데 적합합니다. 이 사이트의 점수는 RIT와 비슷한 척도로 환산한 추정치입니다.',
    tips: ['모르는 문제에 오래 머물지 마세요. 정확도가 난이도를 결정하므로 모르면 가장 그럴듯한 답을 고르고 넘어가는 편이 낫습니다.', '독해는 질문을 먼저 읽고 근거 문장을 찾아 확인하세요.', '수학은 계산 실수를 줄이려면 식을 한 줄씩 적어 보세요.'] },
  CAT4: { about: 'GL Assessment의 인지능력 검사. 학교에서 배운 지식이 아니라 추론하는 힘을 네 영역(언어·수리·비언어·공간)으로 측정합니다.', who: '영국계 국제학교 입학·배치(만 6~17세)', score: '표준연령점수(SAS) 평균 100, 표준편차 15. 스태나인 1~9에서 5가 평균이며 7 이상이면 상위권입니다. 이 사이트는 정답률을 SAS로 환산한 추정치를 보여 줍니다.',
    tips: ['영역마다 제한 시간이 짧습니다. 한 문제에 30초 이상 쓰지 않는 연습을 하세요.', '비언어·공간 문제는 도형의 "변하는 규칙(개수·방향·색)"을 하나씩 확인하세요.', '언어 영역은 단어 관계(반대·부분·기능 등)를 먼저 한 문장으로 정의한 뒤 보기를 보세요.'] },
  COGAT: { about: 'Riverside Insights의 인지능력 검사. 언어·수리·비언어 세 배터리로 구성되며 영재 선발과 사립학교 입학에 널리 쓰입니다.', who: '미국 영재 프로그램·사립학교 지원 학생(K~12)', score: '표준연령점수(SAS) 평균 100, 표준편차 16, 스태나인 1~9. 이 사이트는 정답률을 SAS로 환산한 추정치입니다.',
    tips: ['수 계열은 앞뒤 숫자의 차이→차이의 차이 순서로 규칙을 찾으세요.', '유추 문제는 두 단어의 관계를 문장으로 만들어 세 번째 단어에 그대로 적용하세요.', '도형 문제는 보기를 하나씩 소거하는 방식이 빠릅니다.'] },
  SCAT: { about: 'Johns Hopkins CTY가 영재 판별에 쓰는 상위 수준(above-level) 검사. 현재 학년보다 높은 난이도의 어휘 유추와 수량 비교로 구성됩니다.', who: '영재교육 프로그램 지원 학생(주로 초 2~중 8)', score: '영역별 척도 점수와 학년 대비 백분위로 해석합니다. 이 사이트는 영역별 200~300 척도를 가정한 추정치입니다.',
    tips: ['수량 비교는 "계산하지 않고 비교"하는 것이 핵심입니다. 같은 항을 지워 보세요.', '문자 값이 정해지지 않은 문제는 "결정할 수 없다"가 정답일 수 있습니다.', '어려운 어휘는 어근·접두사로 뜻을 추측하세요.'] },
  SSAT: { about: 'Enrollment Management Association의 사립(특히 기숙) 학교 입학 시험. Writing Sample, Quantitative, Reading, Verbal로 구성됩니다.', who: '미국 사립·기숙학교 지원 학생(초 3~고 11)', score: '영역별 440~710 척도점수의 합계와 백분위. 오답 감점이 있는 실제 시험과 달리 이 모의고사는 정답 수로 환산한 추정치입니다. 라이팅은 점수화되지 않고 학교에 전달됩니다.',
    tips: ['Verbal은 동의어·유추를 빨리 풀고 시간을 Reading에 남기세요.', 'Reading은 지문의 주제문·화자의 태도(tone)를 먼저 파악하세요.', '라이팅 샘플은 첫 문단에서 입장을 분명히 하고 구체적 예시를 쓰세요.'] },
  ISEE: { about: 'ERB가 주관하는 사립학교 입학 시험. Verbal Reasoning, Quantitative Reasoning, Reading, Mathematics Achievement, Essay로 구성됩니다.', who: '미국 사립 통학학교 지원 학생(초 2~고 12)', score: '영역별 760~940 척도점수와 스태나인, 백분위. 에세이는 점수화되지 않고 학교에 전달됩니다. 이 사이트는 추정치를 보여 줍니다.',
    tips: ['문장 완성은 빈칸 앞뒤의 접속어(however, because)로 방향을 먼저 잡으세요.', 'Quantitative는 "계산 없이 어림"으로 보기를 줄일 수 있는지 먼저 보세요.', '에세이는 도입-근거 2개-결론의 틀을 외워 두세요.'] },
  SAT: { about: 'College Board의 대학 입학 시험(디지털 SAT). Reading & Writing과 Math 두 섹션이며 응답에 따라 두 번째 모듈의 난이도가 달라집니다.', who: '고등학생(대학 지원), 국제학교 상위 학년', score: '섹션별 200~800, 합산 400~1600. 이 사이트는 정답률을 환산한 추정치이며 실제 SAT의 등화(equating)와 다릅니다.',
    tips: ['Reading & Writing은 지문을 다 읽기 전에 "무엇을 묻는지"를 먼저 보세요.', '문법 문제는 문장 경계(쉼표·접속사)→주어-동사 일치→시제 순으로 점검하세요.', 'Math는 그래프·표 문제에서 축의 단위를 먼저 확인하세요.'] },
  TOEICB: { about: 'ETS의 기초·실용 영어 평가(TOEIC Bridge Listening & Reading). 일상·학교·직장 상황의 듣기 4파트와 읽기 3파트로 구성됩니다. 실제 시험은 듣기 50문항(약 25분)·읽기 50문항(35분)이며, 이 모의고사는 같은 파트 구성의 절반 분량(각 25문항)입니다.', who: '토익 입문 전 단계의 중·고등학생과 성인 초급 학습자, 학교·기관에 영어 성적이 필요한 지원자', score: '영역별 15~50, 합산 30~100으로 보고합니다. 이 사이트는 영역별 정답률을 같은 척도로 환산한 추정치입니다.',
    tips: ['듣기는 음성이 나오기 전에 보기를 먼저 훑어 무엇을 들어야 할지 정하세요.', '질문-응답 파트는 의문사(When/Where/Who)를 놓치지 마세요. 같은 단어가 반복되는 보기는 함정인 경우가 많습니다.', '빈칸 채우기는 빈칸 앞뒤 단어로 품사·시제를 먼저 정하세요.', '독해는 질문을 먼저 읽고 지문에서 근거 문장을 찾아 표시하세요.'] },
  TOEFLJ: { about: 'ETS의 중등용 영어 숙달도 평가(TOEFL Junior Standard). 듣기 · 언어 형식과 의미(문법·어휘) · 읽기로 구성됩니다.', who: '만 11~15세 영어 학습자, 영어 성적 제출이 필요한 국제학교 지원자', score: '영역별 200~300, 합산 600~900과 CEFR(A2~B2) 수준으로 해석합니다. 이 사이트는 영역별 정답률을 환산한 추정치입니다.',
    tips: ['듣기는 질문 유형(주제·세부·의도)을 미리 떠올리고 들으세요. (이 사이트는 최대 2회 재생)', '문법 문제는 빈칸의 품사를 먼저 판단하세요.', '독해는 공지·이메일·기사 등 글의 목적을 먼저 파악하세요.'] },
  TOSEL: { about: '국제토셀위원회가 주관하는 한국 학생용 영어 능력 시험입니다. 나이와 실력에 맞춘 레벨(Pre-Starter·Starter·Basic·Junior·High Junior)별로 Listening & Speaking과 Reading & Writing을 평가합니다. 이 모의고사는 레벨별 실전 형식의 축약판(영역별 15문항)입니다.', who: '초등~고등학생, 영어 인증 점수나 학원 레벨 확인이 필요한 학생', score: '영역별 100점 환산 점수와 평균 총점, 레벨 적합도(다음 레벨 도전 · 현재 레벨 적합 · 아래 레벨 권장)를 보여 줍니다.',
    tips: ['듣기는 보기를 먼저 읽고 무엇을 들어야 할지 정하세요. (최대 2회 재생)', '대화형 문항은 마지막 말에 대한 "가장 자연스러운 응답"을 고르는 것입니다.', '읽기는 질문을 먼저 보고 지문에서 근거를 찾으세요.', '모르는 단어는 앞뒤 문장으로 뜻을 짐작해 보세요.'] },
  KHIST: { about: '국사편찬위원회가 주관하는 한국사능력검정시험 형식의 모의고사입니다. 기본(4–6급)은 4지선다, 심화(1–3급)는 5지선다이며 선사 시대부터 현대까지 실제 출제 비율대로 구성했습니다. 실제 시험은 50문항이며 이 모의고사는 25문항(문항당 4점)입니다.', who: '한능검 급수가 필요한 초·중·고등학생과 성인(공무원·공기업·교원 임용 준비 등)', score: '100점 만점으로 채점하고 실제 기준대로 급수를 판정합니다(심화 80↑ 1급 · 70↑ 2급 · 60↑ 3급 / 기본 80↑ 4급 · 70↑ 5급 · 60↑ 6급).',
    tips: ['사료 제시형은 사료 속 핵심어(인물·제도·사건)로 시대를 먼저 확정하세요.', '순서 배열 문항은 큰 사건의 연도를 기준점으로 삼으세요.', '"옳은 것"과 "옳지 않은 것"을 묻는 문항을 구분해 표시하세요.', '근현대사는 연표로 흐름을 정리해 두면 점수가 빠르게 오릅니다.'] },
  AMC8: { about: '미국수학협회(MAA)가 주관하는 중학생 수학경시 AMC 8 형식입니다. 25문항 5지선다, 40분이며 뒤로 갈수록 어려워집니다.', who: '8학년 이하 학생, 수학경시·영재 프로그램 준비 학생', score: '정답 1개당 1점(0–25점)입니다. 오답 감점은 없습니다.',
    tips: ['앞 10문항은 빠르고 정확하게 풀어 시간을 남기세요.', '경우의 수는 표나 나무 그림으로 빠짐없이 세세요.', '보기를 대입해 거꾸로 확인하는 것도 좋은 전략입니다.', '감점이 없으므로 모든 문항에 답을 쓰세요.'] },
  AMC10: { about: '미국수학협회(MAA)가 주관하는 고등학생 수학경시 AMC 10 형식입니다. 25문항 5지선다, 75분이며 상위권은 AIME에 진출합니다.', who: '10학년 이하 학생, AIME·수학 올림피아드 준비 학생', score: '정답 6점, 무응답 1.5점, 오답 0점(0–150점)입니다.',
    tips: ['확신이 없는 문제는 비워 두는 것이 기대 점수상 유리할 수 있습니다.', '처음 15문항에서 실수를 줄이는 것이 점수의 핵심입니다.', '기하 문제는 보조선과 닮음을 먼저 찾으세요.', '정수론 문제는 작은 수로 실험해 규칙을 찾으세요.'] },
  KANGAROO: { about: 'Math Kangaroo(국제 수학 캥거루 경시) 형식의 모의고사입니다. 학년별 레벨(1–2 · 3–4 · 5–6 · 7–8 · 9–10 · 11–12)로 응시하고, 쉬운 문항부터 3점·4점·5점 묶음 순서로 나옵니다. 실제 시험과 같이 75분, 1–4학년은 24문항, 5학년 이상은 30문항입니다.', who: 'Math Kangaroo 참가를 준비하는 1–12학년 학생, 사고력 수학 실력을 점검하려는 학생', score: '3점·4점·5점 문항을 합산합니다(1–4학년 24문항 96점, 5학년 이상 30문항 120점 만점). 오답 감점은 없습니다.',
    tips: ['감점이 없으니 모든 문항에 답을 고르세요.', '그림 문제는 직접 세거나 그려 보며 확인하세요.', '보기를 대입해 거꾸로 확인하면 빠른 경우가 많습니다.', '5점 문항에 시간을 남기도록 3점 문항은 빠르게 푸세요.'] },
  SKKU: { about: '성균관대 전국 수학 학력경시(성대경시) 형식의 모의고사입니다. 학년별(초1–고2)로 그 학년 교육과정 범위의 심화·사고력 문제 30문항을 90분 동안 풀며, 모든 문항이 답을 직접 쓰는 단답형입니다.', who: '성대경시 응시를 준비하는 초등 1학년–중학교 3학년 학생, 학년 심화 실력을 점검하려는 학생', score: '100점 만점으로 환산하고 예상 수상권을 참고로 보여 줍니다. 실제 시상은 회차별 상대평가입니다.',
    tips: ['답은 숫자만 입력하세요(단위·쉼표 없이).', '문제가 묻는 것이 "개수"인지 "합"인지 끝까지 확인하세요.', '경우의 수는 표나 나무 그림으로 빠짐없이 세세요.', '뒤쪽 문항일수록 어려우니 앞쪽에서 실수를 줄이세요.'] },
  NNAT: { about: 'Pearson의 Naglieri Nonverbal Ability Test 형식입니다. 글이나 숫자 없이 도형만으로 패턴 완성·유추·계열·공간 시각화를 평가해 언어 배경과 관계없이 추론 능력을 봅니다.', who: '미국 영재 프로그램(GATE·TAG) 선발을 준비하는 유치원~고등학생', score: 'NAI(Naglieri Ability Index, 평균 100·표준편차 15)와 백분위로 보고합니다.',
    tips: ['가로줄과 세로줄 규칙을 각각 따로 확인하세요.', '모양·색·방향·개수 중 무엇이 바뀌는지 하나씩 점검하세요.', '보기를 모두 대입해 보고 규칙에 어긋나는 것부터 지우세요.', '한 문제에 1분 이상 쓰지 마세요.'] },
  OLSAT: { about: 'Pearson의 Otis-Lennon School Ability Test 형식입니다. 언어(Verbal)와 비언어(Nonverbal) 영역에서 추론 능력을 측정하며 영재 프로그램 선발에 널리 쓰입니다.', who: '미국 영재 프로그램 선발·사립학교 지원 학생(K~12)', score: '영역별·전체 SAI(School Ability Index, 평균 100·표준편차 16)와 백분위로 보고합니다.',
    tips: ['유추 문제는 두 단어(도형)의 관계를 문장으로 말해 보세요.', '수 계열은 차이 → 비율 → 두 칸 건너뛰기 순서로 규칙을 찾으세요.', '분류 문제는 "나머지 셋의 공통점"을 먼저 찾으세요.', '모르는 문제는 표시하고 넘어갔다가 돌아오세요.'] },
  STARR: { about: 'Renaissance의 Star Reading 형식 적응형 진단평가(읽기 단독)입니다. 정답이면 더 어려운 문제, 오답이면 더 쉬운 문제가 나옵니다.', who: '미국 학교에서 Star Reading을 보는 K–12 학생, 국제학교 학생', score: 'Scaled Score, 학년 환산 점수(GE), 백분위(PR)를 추정합니다.',
    tips: ['빈칸 문항은 문장 전체 뜻이 통하는 단어를 고르세요.', '한 문항에 오래 머물지 마세요. 난이도는 정답률로 조정됩니다.', '모르는 문제는 찍지 말고 가장 그럴듯한 답을 고르세요. 무작위로 찍으면 점수가 크게 낮아집니다.', '반복 응시해 GE 변화를 보세요.'] },
  STARM: { about: 'Renaissance의 Star Math 형식 적응형 진단평가(수학 단독)입니다. 정답이면 더 어려운 문제, 오답이면 더 쉬운 문제가 나옵니다.', who: '미국 학교에서 Star Math를 보는 K–12 학생, 국제학교 학생', score: 'Scaled Score, 학년 환산 점수(GE), 백분위(PR)를 추정합니다.',
    tips: ['수학은 단위와 질문(무엇을 구하는지)을 꼭 다시 확인하세요.', '한 문항에 오래 머물지 마세요. 난이도는 정답률로 조정됩니다.', '모르는 문제는 찍지 말고 가장 그럴듯한 답을 고르세요. 무작위로 찍으면 점수가 크게 낮아집니다.', '반복 응시해 GE 변화를 보세요.'] },
  STAR: { about: 'Renaissance의 Star Reading·Star Math 형식의 적응형 진단평가입니다. 정답이면 더 어려운 문제, 오답이면 더 쉬운 문제가 나옵니다.', who: '미국 학교에서 Star 진단을 보는 K–12 학생, 국제학교 학생', score: '영역별 Scaled Score, 학년 환산 점수(GE), 백분위(PR)를 추정합니다.',
    tips: ['빈칸 문항은 문장 전체 뜻이 통하는 단어를 고르세요.', '한 문항에 오래 머물지 마세요. 난이도는 정답률로 조정됩니다.', '수학은 단위와 질문(무엇을 구하는지)을 꼭 다시 확인하세요.', '같은 영역을 반복 응시해 GE 변화를 보세요.'] },
  IREADY: { about: 'Curriculum Associates의 i-Ready Diagnostic 형식의 적응형 진단평가입니다. 파닉스부터 고등 수준 독해, 수와 연산부터 대수·기하까지 학년을 넘나들며 수준을 찾습니다.', who: '미국 학교에서 i-Ready 진단을 보는 K–12 학생, 국제학교 학생', score: '영역별 Scale Score(100–800)와 학년 대비 배치 수준(On grade level, 1 grade below …)을 추정합니다.',
    tips: ['지문 문항은 질문을 먼저 읽고 근거 문장을 찾으세요.', '모르는 문제가 나오면 가장 그럴듯한 답을 고르고 넘어가세요.', '수학 서술형은 식을 세운 뒤 계산하세요.', '어렵게 느껴지는 것은 정답을 잘 맞히고 있다는 신호입니다.'] },
  HSPT: { about: 'Scholastic Testing Service의 HSPT(High School Placement Test) 형식입니다. 미국 가톨릭 사립고 입학·반 배치에 쓰이며 Verbal·Quantitative·Reading·Mathematics·Language 5개 영역입니다. 실제 시험(298문항)의 축약판으로 영역별 20문항입니다.', who: '미국 가톨릭 사립고 진학을 준비하는 8학년 학생', score: '영역별 200–800 표준 점수와 종합 점수, 백분위를 추정합니다.',
    tips: ['Verbal 논리 문항은 앞의 두 문장만으로 판단하세요(상식 금지).', '수량 비교는 계산 전에 같은 부분을 지우세요.', 'Language는 "No mistakes"도 정답일 수 있습니다.', '영역마다 시간이 짧으니 쉬운 문제부터 빠르게 푸세요.'] },
  ACT: { about: 'ACT 형식의 대학 입학 시험 모의고사입니다(2025년 개편 형식, 모두 4지선다). English·Math·Reading과 선택 영역 Science로 구성되며, 이 모의고사는 각 영역의 약 절반 분량입니다.', who: '미국 대학 지원을 준비하는 고등학생', score: '영역별 1–36점, Composite(English·Math·Reading 평균)와 STEM(Math·Science 평균)을 추정합니다.',
    tips: ['English는 밑줄 부분을 바꿀 필요가 없으면 NO CHANGE를 고르세요. 짧고 명확한 표현이 대개 정답입니다.', 'Science는 배경지식보다 그래프·표 읽기가 핵심입니다. 축과 단위를 먼저 보세요.', 'Reading은 지문 하나에 9분 안팎으로 시간을 나누세요.', 'Math는 오답 감점이 없으니 모든 문항에 답하세요.'] },
  AP_CALCAB: { about: 'College Board AP Calculus AB 시험의 객관식(Section I) 형식입니다. Part A는 계산기 없이 30문항 60분, Part B는 그래핑 계산기를 써서 15문항 45분입니다. 극한·미분·적분 8개 단원을 실제 출제 비율대로 냅니다.', who: 'AP Calculus AB를 듣거나 5월 시험을 준비하는 9–12학년 학생', score: '두 파트를 합한 객관식 정답률로 예상 AP 점수(1–5)를 추정합니다. 서술형(FRQ)은 포함하지 않습니다.',
    tips: ['Part A는 그래프·표에서 기울기와 넓이를 읽는 문항이 많습니다. 단위와 구간을 꼭 확인하세요.', 'Part B는 계산기(Desmos 등)로 교점·수치 미분·정적분을 빠르게 구하세요. 답은 소수 셋째 자리까지 맞춥니다.', 'f, f′, f″ 그래프 중 무엇이 주어졌는지 먼저 확인하세요.', '오답 감점이 없으니 모든 문항에 답하세요.'] },
  AP_PRECALC: { about: 'College Board AP Precalculus 시험의 객관식(Section I) 형식입니다. Part A는 계산기 없이 28문항 80분, Part B는 그래핑 계산기를 써서 12문항 40분입니다. 시험 범위인 Units 1–3(다항·유리, 지수·로그, 삼각·극좌표 함수)에서 출제합니다.', who: 'AP Precalculus를 듣거나 시험을 준비하는 9–12학년 학생', score: '두 파트를 합한 객관식 정답률로 예상 AP 점수(1–5)를 추정합니다. 서술형(FRQ)은 포함하지 않습니다.',
    tips: ['평균 변화율은 "두 점을 잇는 직선의 기울기"로 생각하세요.', '함수 변환은 안쪽(x) 변화는 반대로, 바깥 변화는 그대로 적용됩니다.', 'Part B에서는 회귀식(지수·삼각)을 계산기로 구하는 문항이 나옵니다.', '오답 감점이 없으니 모든 문항에 답하세요.'] },
  AP_STAT: { about: 'College Board AP Statistics 시험의 객관식(Section I) 형식입니다. 42문항 90분이며 자료 탐색, 표본 추출과 실험 설계, 확률과 확률분포, 통계적 추론을 다룹니다.', who: 'AP Statistics를 듣거나 시험을 준비하는 10–12학년 학생', score: '객관식 정답률로 예상 AP 점수(1–5)를 추정합니다. 서술형(FRQ)은 포함하지 않습니다.',
    tips: ['자료의 맥락(무엇을, 누구에게서 측정했는지)을 먼저 확인하세요.', '관찰 연구와 실험을 구분하세요. 인과 관계는 무작위 배정 실험에서만 결론지을 수 있습니다.', '신뢰구간·검정 문항은 조건(무작위, 10%, 정규성)부터 점검하세요.', '계산기를 쓸 수 있지만 해석 문항이 더 많습니다.'] },
  AP_BIO: { about: 'College Board AP Biology 시험의 객관식(Section I) 형식입니다. 60문항 90분이며 생명의 화학, 세포, 에너지 대사, 세포 신호, 유전, 유전자 발현, 진화, 생태 8개 단원에서 나옵니다.', who: 'AP Biology를 듣거나 시험을 준비하는 10–12학년 학생', score: '객관식 정답률로 예상 AP 점수(1–5)를 추정합니다. 서술형(FRQ)은 포함하지 않습니다.',
    tips: ['실험 문항은 독립변인·종속변인·대조군부터 찾으세요.', '그래프는 축과 단위를 읽은 뒤 추세를 말로 정리하세요.', '수분 퍼텐셜·카이제곱 같은 계산식을 익혀 두세요.', '오답 감점이 없으니 모든 문항에 답하세요.'] },
  AP_CHEM: { about: 'College Board AP Chemistry 시험의 객관식(Section I) 형식입니다. 60문항 90분, 계산기 없이 풀며 원자 구조부터 열역학·전기화학까지 9개 단원에서 나옵니다.', who: 'AP Chemistry를 듣거나 시험을 준비하는 10–12학년 학생', score: '객관식 정답률로 예상 AP 점수(1–5)를 추정합니다. 서술형(FRQ)은 포함하지 않습니다.',
    tips: ['계산기 없이 풀도록 수가 깔끔합니다. 어림셈으로 보기를 먼저 좁히세요.', '입자 모형 그림은 입자 수와 종류를 세어 확인하세요.', '평형·속도 문항은 무엇이 일정하게 유지되는지 먼저 정하세요.', '오답 감점이 없으니 모든 문항에 답하세요.'] },
  AP_PSYCH: { about: 'College Board AP Psychology(2025 개편) 시험의 객관식(Section I) 형식입니다. 75문항 90분이며 생물학적 기초, 인지, 발달과 학습, 사회 심리와 성격, 정신 건강 5개 단원에서 나옵니다.', who: 'AP Psychology를 듣거나 시험을 준비하는 9–12학년 학생', score: '객관식 정답률로 예상 AP 점수(1–5)를 추정합니다. 서술형(AAQ·EBQ)은 포함하지 않습니다.',
    tips: ['개념 정의보다 "이 상황에 해당하는 개념"을 고르는 문항이 많습니다.', '연구 방법 문항은 변인·표본·설계를 먼저 찾으세요.', '상관은 인과가 아닙니다.', '1문항에 1분 남짓이니 빠르게 넘어가세요.'] },
  AP_CYBER: { about: 'College Board가 2027년 5월 첫 시행하는 AP Cybersecurity의 객관식 형식을 참고한 모의고사입니다. 위험 분석(Analyze Risk), 위험 완화(Mitigate Risk), 공격 탐지(Detect Attacks) 세 가지 기술을 시나리오·로그·규칙표 문항으로 평가합니다.', who: 'AP Cybersecurity를 듣거나 보안·네트워크에 관심 있는 9–12학년 학생', score: '객관식 정답률로 예상 AP 점수(1–5)를 추정합니다. 첫 시행 과목이라 점수 기준은 추정치입니다.',
    tips: ['로그 문항은 시간·출발지·반복 패턴을 먼저 보세요.', '방화벽 규칙은 위에서부터 처음 일치하는 규칙이 적용됩니다.', '위험 = 가능성 × 영향. 가장 먼저 줄일 위험을 고르는 문항이 많습니다.', '방어 대책은 "가장 효과적이고 현실적인 것"을 고르세요.'] },
  WIDA: { about: 'WIDA ACCESS는 미국 K-12 영어 학습자의 영어 숙달도를 듣기·말하기·읽기·쓰기로 평가합니다.', who: '미국 공립학교 영어 학습자(ELL/EL), 영어 숙달도를 확인하려는 학생', score: '영역별 Proficiency Level 1~6. 종합 레벨은 읽기·쓰기 35%씩, 듣기·말하기 15%씩 가중합니다. 쓰기·말하기는 교사가 채점합니다.',
    tips: ['듣기는 핵심어(누가·언제·어디)를 메모하듯 들으세요.', '말하기는 완전한 문장으로 이유와 예시를 덧붙여 말해 보세요.', '쓰기는 첫 문장에 주제를 쓰고 연결어(first, then, because)를 활용하세요.'] },
};
const SCORE_HELP = {
  TOSEL: '영역별 100점 환산 점수의 평균이 총점입니다. 85점 이상이면 다음 레벨 도전을, 60점 미만이면 아래 레벨을 권합니다.',
  KHIST: '문항당 4점, 100점 만점입니다. 심화 80↑ 1급 · 70↑ 2급 · 60↑ 3급, 기본 80↑ 4급 · 70↑ 5급 · 60↑ 6급으로 판정합니다.',
  AMC8: '정답 1점, 0–25점입니다. 문항 번호가 클수록 어려워집니다.',
  AMC10: '정답 6점 · 무응답 1.5점 · 오답 0점, 0–150점입니다.',
  KANGAROO: '3점·4점·5점 문항 점수의 합입니다(1–4학년 96점, 5학년 이상 120점 만점). 오답 감점이 없습니다.',
  SKKU: '30문항 정답률을 100점 만점으로 환산합니다. 예상 수상권은 참고용입니다.',
  NNAT: 'NAI 100이 평균(표준편차 15)입니다. 영재 프로그램은 보통 백분위 95~98 이상을 기준으로 봅니다.',
  OLSAT: 'SAI 100이 평균(표준편차 16)입니다. 영재 프로그램은 보통 백분위 95~98 이상을 기준으로 봅니다.',
  STAR: 'Scaled Score와 GE(학년 환산)를 함께 보세요. GE 4.5는 4학년 5개월 수준이라는 뜻입니다.',
  STARR: 'Scaled Score와 GE(학년 환산)를 함께 보세요. GE 4.5는 4학년 5개월 수준이라는 뜻입니다.',
  STARM: 'Scaled Score와 GE(학년 환산)를 함께 보세요. GE 4.5는 4학년 5개월 수준이라는 뜻입니다.',
  IREADY: 'Scale Score와 배치 수준(Placement)을 함께 보세요. 같은 영역을 반복 응시해 변화를 확인하세요.',
  HSPT: '영역별 200–800 점수입니다. 500이 평균이며 종합 점수는 영역 평균입니다.',
  AP_CALCAB: '객관식 정답률로 예상 AP 점수를 냅니다: 68%↑ 5 · 52%↑ 4 · 40%↑ 3 · 28%↑ 2. 서술형(FRQ)은 포함하지 않습니다.',
  AP_PRECALC: '객관식 정답률로 예상 AP 점수를 냅니다: 65%↑ 5 · 52%↑ 4 · 40%↑ 3 · 28%↑ 2. 서술형(FRQ)은 포함하지 않습니다.',
  AP_STAT: '객관식 정답률로 예상 AP 점수를 냅니다: 72%↑ 5 · 58%↑ 4 · 44%↑ 3 · 30%↑ 2. 서술형(FRQ)은 포함하지 않습니다.',
  AP_BIO: '객관식 정답률로 예상 AP 점수를 냅니다: 72%↑ 5 · 58%↑ 4 · 44%↑ 3 · 30%↑ 2. 서술형(FRQ)은 포함하지 않습니다.',
  AP_CHEM: '객관식 정답률로 예상 AP 점수를 냅니다: 72%↑ 5 · 58%↑ 4 · 44%↑ 3 · 30%↑ 2. 서술형(FRQ)은 포함하지 않습니다.',
  AP_PSYCH: '객관식 정답률로 예상 AP 점수를 냅니다: 78%↑ 5 · 64%↑ 4 · 50%↑ 3 · 36%↑ 2. 서술형(AAQ·EBQ)은 포함하지 않습니다.',
  AP_CYBER: '객관식 정답률로 예상 AP 점수를 냅니다: 72%↑ 5 · 58%↑ 4 · 44%↑ 3 · 30%↑ 2. 2027년 첫 시행 과목이라 기준은 추정치입니다.',
  ACT: '영역별 1–36점이며 Composite는 English·Math·Reading 평균입니다. Science는 STEM 점수에 반영됩니다.',
  KR_ENG: '추정 SR은 객관식 정답률을 해당 나이 기준 SR에 맞춰 환산한 값입니다. 정답률 70% 이상이면 입학 기준 충족, 85% 이상이면 상위 반을 추천합니다.',
  KR_KOR: '영역별 점수는 100점 환산입니다. 90점↑ 최상위 · 75↑ 상위 · 55↑ 중위 · 35↑ 기본 · 그 아래 기초로 판정합니다.',
  KR_MATH: '영역별 점수는 100점 환산입니다. 90점↑ 최상위 · 75↑ 상위 · 55↑ 중위 · 35↑ 기본 · 그 아래 기초로 판정합니다.',
  MAP: '영역 점수는 난이도를 반영한 추정치이며 Beginning → Developing → Proficient → Advanced 순으로 성취 수준을 나눕니다. 같은 영역을 반복 응시해 변화를 보세요.',
  CAT4: 'SAS 100이 평균입니다. 85 미만이면 보완이 필요하고 115 이상이면 강점 영역입니다. 스태나인 5가 평균, 7 이상이 상위권입니다.',
  COGAT: 'SAS 100이 평균입니다(표준편차 16). 스태나인 7 이상이면 상위권이고 영재 프로그램 선발은 보통 상위 3~5% 이내를 봅니다.',
  SCAT: '영역별 점수는 현재 학년보다 높은 수준의 문제를 기준으로 합니다. 절대 점수보다 영역 간 균형과 반복 응시 시 변화를 보세요.',
  SSAT: '합산 점수는 3개 점수 영역(Quantitative · Reading · Verbal)의 합입니다. 라이팅 샘플은 점수에 포함되지 않습니다.',
  ISEE: '합산 점수는 4개 점수 영역의 합이며 에세이는 점수에 포함되지 않습니다. 스태나인 5가 평균입니다.',
  SAT: '합산 점수는 Reading & Writing + Math(400~1600)입니다. 실제 SAT는 응시자 집단 기준으로 환산하므로 이 점수는 참고용입니다.',
  TOEICB: '영역별 15~50점, 합산 30~100점입니다. 듣기와 읽기 점수를 함께 보고 약한 영역을 확인하세요.',
  TOEFLJ: '영역별 200~300점, 합산 600~900점입니다. 점수대가 높을수록 CEFR 상위 수준(B1~B2)에 해당합니다.',
  WIDA: 'Level 1(Entering) → 6(Reaching). 종합 레벨은 영역별 가중 평균입니다. 쓰기·말하기는 채점 후 표시됩니다.',
};

function gateBanner() {
  if (me.gate === 'verify_email') {
    const out = h('span', { class: 'small' });
    return h('div', { class: 'notice' }, h('b', {}, '이메일 인증이 필요합니다.'), h('p', { class: 'small' }, `${me.email}로 보낸 인증 링크를 눌러 주세요. 인증 후 결제와 응시를 할 수 있습니다.`),
      h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: guard(async () => { await api('POST', '/auth/verify/resend'); out.textContent = '인증 메일을 다시 보냈습니다. 스팸함도 확인해 주세요.'; }) }, '인증 메일 다시 받기'), out));
  }
  if (me.gate === 'guardian_consent') {
    const g = h('input', { type: 'email', class: 'grow', placeholder: '보호자 이메일', value: '' });
    const out = h('span', { class: 'small' });
    return h('div', { class: 'notice' }, h('b', {}, '보호자 동의를 기다리고 있습니다.'), h('p', { class: 'small' }, `만 14세 미만 회원은 보호자 동의 후 결제·응시를 할 수 있습니다. ${me.guardianEmail ? `동의 요청을 ${me.guardianEmail}로 보냈습니다.` : ''} 메일이 오지 않았다면 다시 보내거나 다른 보호자 이메일을 입력하세요.`),
      h('div', { class: 'row' }, g, h('button', { class: 'btn sm', onclick: guard(async () => { await api('POST', '/auth/consent/resend', { guardian_email: g.value || undefined }); out.textContent = '동의 요청 메일을 보냈습니다.'; }) }, '동의 요청 보내기'), out));
  }
  return null;
}
function childBanner() {
  return h('div', { class: 'childbar' }, h('span', {}, '👧 ', h('b', {}, me.name), ' 프로필로 이용 중'),
    me.actingParent ? h('button', { class: 'btn sm alt', onclick: guard(async () => {
      const pw = prompt('보호자 계정 비밀번호를 입력하세요'); if (!pw) return;
      await api('POST', '/family/switch-back', { password: pw }); me = (await api('GET', '/auth/me')).user; renderNav(); location.hash = '#/family';
    }) }, '보호자 계정으로 돌아가기') : null);
}
function giftCard() {
  const inp = h('input', { class: 'grow', placeholder: 'GIFT-XXXX-XXXX', style: 'text-transform:uppercase;font-family:var(--mono)' });
  const mine = h('div', {});
  api('GET', '/gift/mine').then(({ codes }) => { if (codes.length) mine.replaceChildren(h('h4', {}, '내가 산 선물 코드'), h('table', {}, codes.map((g) => h('tr', {}, h('td', { class: 'mono' }, g.code), h('td', {}, g.title),
    h('td', {}, g.revoked ? h('span', { class: 'badge bad' }, '취소됨') : g.redeemed_at ? h('span', { class: 'badge ok' }, `사용됨${g.redeemed_name ? ' · ' + g.redeemed_name : ''}`) : h('span', { class: 'badge' }, '미사용')),
    h('td', {}, !g.redeemed_at && !g.revoked ? h('button', { class: 'btn sm alt', onclick: () => copyText(g.code) }, '복사') : null))))); }).catch(() => {});
  return h('div', { class: 'card' }, h('h3', {}, '선물 코드 등록'), h('p', { class: 'muted small' }, '선물 받은 코드를 입력하면 이용권이 바로 지급됩니다.'),
    h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); const r = await api('POST', '/gift/redeem', { code: inp.value }); toast(`${r.title} 이용권이 지급되었습니다.`); pageMe(); }) }, inp, h('button', { class: 'btn sm' }, '등록')), mine);
}
function joinClassCard() {
  const inp = h('input', { class: 'grow', placeholder: '반 코드 6자리', maxlength: 6, style: 'text-transform:uppercase;font-family:var(--mono)' });
  const list = h('div', {});
  api('GET', '/classes').then(({ joined }) => { if (joined.length) list.replaceChildren(h('table', {}, joined.map((k) => h('tr', {}, h('td', {}, k.name), h('td', { class: 'small muted' }, `${k.teacher} 선생님`),
    h('td', {}, h('button', { class: 'btn sm alt', onclick: guard(async () => { if (!confirm(`${k.name} 반에서 나갈까요? 선생님이 더 이상 내 성적을 볼 수 없습니다.`)) return; await api('POST', `/classes/${k.id}/leave`); pageMe(); }) }, '나가기')))))); }).catch(() => {});
  return h('div', { class: 'card' }, h('h3', {}, '학원·반 참여'), h('p', { class: 'muted small' }, '선생님께 받은 반 코드를 입력하면 선생님이 내 시험 결과를 보고 이용권을 나눠 줄 수 있습니다.'),
    h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); const r = await api('POST', '/classes/join', { code: inp.value }); toast(`${r.name} 반에 참여했습니다.`); pageMe(); }) }, inp, h('button', { class: 'btn sm' }, '참여')), list);
}

/* ---------- family ---------- */
async function pageFamily() {
  if (!me) return (location.hash = '#/login');
  if (me.isChild) return (location.hash = '#/me');
  const [{ children }, { tickets }] = await Promise.all([api('GET', '/family'), api('GET', '/tickets/mine')]);
  const add = h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); await api('POST', '/family/children', { name: add.n.value, grade: add.g.value }); toast('자녀 프로필을 추가했습니다.'); pageFamily(); }) },
    h('input', { name: 'n', class: 'grow', placeholder: '자녀 이름', required: true, maxlength: 40 }), h('input', { name: 'g', class: 'grow', placeholder: '학년 (예: G4, K)' }), h('button', { class: 'btn sm' }, '자녀 추가'));
  const giveForm = (kid) => {
    if (!tickets.length) return h('p', { class: 'small muted' }, '나눠 줄 이용권이 없습니다. 시험 상품을 구매하면 자녀에게 나눠 줄 수 있습니다.');
    const sel = h('select', {}, tickets.map((t) => h('option', { value: t.id }, `${t.title} (남은 ${t.left}회)`)));
    const n = h('input', { type: 'number', min: 1, value: 1, style: 'width:80px' });
    return h('div', { class: 'row' }, sel, n, h('button', { class: 'btn sm', onclick: guard(async () => { await api('POST', '/tickets/transfer', { entitlementId: sel.value, toUserId: kid.id, count: +n.value }); toast(`${kid.name}에게 이용권을 줬습니다.`); pageFamily(); }) }, '이용권 주기'));
  };
  mount(h('div', { class: 'kicker' }, 'Family'), h('h2', {}, '자녀 프로필'),
    h('p', { class: 'muted' }, '부모님 계정 하나로 자녀 여러 명의 이용권과 성적을 관리합니다. 결제는 부모님 계정에서 하고, 이용권을 자녀에게 나눠 주세요. 자녀는 “이 프로필로 전환”을 눌러 직접 응시합니다.'),
    h('div', { class: 'card' }, h('h3', {}, '자녀 추가'), add, h('p', { class: 'small muted' }, '자녀 프로필을 만들면 보호자 동의가 완료된 것으로 기록됩니다. 자녀 결과 메일은 부모님 이메일로 갑니다.')),
    children.length ? children.map((k) => h('div', { class: 'card kid' },
      h('div', { class: 'row', style: 'justify-content:space-between' }, h('h3', { style: 'margin:0' }, k.name, k.grade ? h('span', { class: 'muted small' }, ` · ${k.grade}`) : null),
        h('button', { class: 'btn sm', onclick: guard(async () => { await api('POST', '/family/switch', { childId: k.id }); me = (await api('GET', '/auth/me')).user; renderNav(); location.hash = '#/me'; }) }, '이 프로필로 전환 →')),
      h('h4', {}, '이용권'), k.tickets.length ? h('table', {}, k.tickets.map((t) => h('tr', {}, h('td', {}, t.title), h('td', {}, `${t.attempts_total - t.attempts_used}/${t.attempts_total}회 남음`), h('td', { class: 'small muted' }, `~${date(t.expires_at)}`)))) : h('p', { class: 'small muted' }, '이용권 없음'),
      giveForm(k),
      h('h4', {}, '최근 시험'), k.attempts.length ? h('table', {}, k.attempts.map((a) => h('tr', {}, h('td', {}, a.exam_type), h('td', {}, date(a.started_at)), h('td', {}, a.headline ?? (a.status === 'in_progress' ? '진행 중' : '-')), h('td', {}, a.status !== 'in_progress' ? h('a', { href: `#/report/${a.id}` }, '리포트') : null)))) : h('p', { class: 'small muted' }, '아직 응시 기록이 없습니다.'))) : h('div', { class: 'card' }, h('p', { class: 'muted' }, '등록된 자녀가 없습니다.')));
}

/* ---------- classes (teacher) ---------- */
async function pageClasses(id) {
  if (!me) return (location.hash = '#/login');
  if (me.role !== 'teacher' && me.role !== 'admin') return mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'For schools'), h('h2', {}, '학원·기관 계정'), h('p', {}, '반을 만들고 학생 성적을 한눈에 보려면 선생님 계정이 필요합니다. 1:1 문의(기관·단체)로 신청해 주세요.'), h('a', { class: 'btn', href: '#/support?cat=기관·단체' }, '기관 계정 신청')));
  if (id) return pageClassDetail(id);
  const { teaching } = await api('GET', '/classes');
  const f = h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); const r = await api('POST', '/classes', { name: f.n.value }); toast(`반을 만들었습니다. 코드: ${r.code}`); pageClasses(); }) }, h('input', { name: 'n', class: 'grow', placeholder: '반 이름 (예: 토요 SSAT 반)', required: true }), h('button', { class: 'btn sm' }, '반 만들기'));
  mount(h('div', { class: 'kicker' }, 'Classes'), h('h2', {}, '내 반'), h('p', { class: 'muted' }, '학생에게 반 코드를 알려 주면 학생이 내 시험 → 학원·반 참여에서 입력합니다. 구매한 이용권을 학생에게 나눠 주고, 결과와 시험 중 화면 이탈 기록을 확인할 수 있습니다.'),
    h('div', { class: 'card' }, f),
    teaching.length ? h('div', { class: 'card' }, h('table', {}, h('tr', {}, ['반', '코드', '학생', ''].map((x) => h('th', {}, x))), teaching.map((k) => h('tr', { class: k.archived ? 'muted' : '' }, h('td', {}, h('a', { href: `#/classes/${k.id}` }, k.name), k.archived ? ' (보관됨)' : ''), h('td', { class: 'mono' }, k.code), h('td', {}, `${k.members}명`),
      h('td', {}, h('button', { class: 'btn sm alt', onclick: guard(async () => { await api('POST', `/classes/${k.id}/archive`); pageClasses(); }) }, k.archived ? '다시 열기' : '보관')))))) : null);
}
async function pageClassDetail(id) {
  const [{ class: k, members }, { tickets }] = await Promise.all([api('GET', `/classes/${id}`), api('GET', '/tickets/mine')]);
  const pick = new Set();
  const sel = h('select', {}, tickets.map((t) => h('option', { value: t.id }, `${t.title} (남은 ${t.left}회)`)));
  const give = guard(async () => {
    if (!pick.size) return toast('학생을 선택하세요.');
    for (const uid of pick) await api('POST', '/tickets/transfer', { entitlementId: sel.value, toUserId: uid, count: 1 });
    toast(`${pick.size}명에게 1회씩 나눠 줬습니다.`); pageClassDetail(id);
  });
  const flags = (a) => { const i = a.integrity ? JSON.parse(a.integrity) : {}; const n = (i.leave || 0) + (i.copy || 0) + (i.device_switch || 0); return n ? h('span', { class: 'badge warn', title: JSON.stringify(i) }, `이탈 ${n}`) : null; };
  mount(h('a', { href: '#/classes', class: 'small' }, '← 내 반'), h('h2', {}, k.name), h('p', {}, '반 코드 ', h('b', { class: 'mono' }, k.code), ' ', h('button', { class: 'btn sm alt', onclick: () => copyText(k.code) }, '복사')),
    tickets.length ? h('div', { class: 'card row' }, h('span', {}, '선택한 학생에게 1회씩:'), sel, h('button', { class: 'btn sm', onclick: give }, '이용권 나눠 주기')) : h('p', { class: 'small muted' }, '나눠 줄 이용권이 없습니다. 시험 상품을 구매하면 학생에게 나눠 줄 수 있습니다(대량 구매는 1:1 문의).'),
    members.length ? h('div', { class: 'card' }, h('table', {}, h('tr', {}, ['', '학생', '남은 이용권', '최근 결과', ''].map((x) => h('th', {}, x))), members.map((m) => h('tr', {},
      h('td', {}, h('input', { type: 'checkbox', style: 'width:auto', onchange: (e) => (e.target.checked ? pick.add(m.id) : pick.delete(m.id)) })),
      h('td', {}, m.name, m.grade ? h('span', { class: 'small muted' }, ` · ${m.grade}`) : null),
      h('td', { class: 'small' }, m.tickets.filter((t) => t.left > 0).map((t) => `${t.exam_type} ${t.left}`).join(' · ') || '-'),
      h('td', { class: 'small' }, m.attempts.slice(0, 3).map((a) => h('div', {}, h('a', { href: `#/report/${a.id}` }, `${a.exam_type} ${a.headline ?? ''}`), ' ', h('span', { class: 'muted' }, date(a.finished_at)), ' ', flags(a)))),
      h('td', {}, h('button', { class: 'btn sm alt', onclick: guard(async () => { if (!confirm(`${m.name} 학생을 반에서 뺄까요?`)) return; await api('POST', `/classes/${id}/remove`, { userId: m.id }); pageClassDetail(id); }) }, '빼기')))))) : h('div', { class: 'card' }, h('p', { class: 'muted' }, '아직 참여한 학생이 없습니다. 반 코드를 알려 주세요.')));
}

/* ---------- practice ---------- */
async function pagePractice(q = {}) {
  if (!me) return (location.hash = '#/login');
  const { exams, stats } = await api('GET', '/practice/options');
  if (!exams.length) return mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Practice'), h('h2', {}, '영역별 연습'), h('p', {}, '구매(또는 선물·나눠 받은) 시험의 영역별 문제를 시간 제한 없이 풀고 바로 채점받는 연습 모드입니다.'), h('a', { class: 'btn', href: '#/' }, '시험 상품 보기')));
  const ex = h('select', {}, exams.map((e) => h('option', { value: e.type, selected: e.type === q.exam }, e.title)));
  const sec = h('select', {}); const diff = h('select', {}, [['0', '난이도 전체'], ['1', '1 (쉬움)'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5 (어려움)']].map(([v, l]) => h('option', { value: v }, l)));
  const fill = () => sec.replaceChildren(...exams.find((e) => e.type === ex.value).sections.map((s) => h('option', { value: s.key, selected: s.key === q.section }, s.name)));
  ex.addEventListener('change', fill); fill();
  const area = h('div', {});
  const stat = (e, sk) => { const r = stats.find((x) => x.exam_type === e && x.section === sk); return r ? `${r.ok}/${r.n} (${Math.round((r.ok / r.n) * 100)}%)` : '-'; };
  const start = guard(async () => {
    const { questions } = await api('GET', `/practice/questions?exam=${ex.value}&section=${sec.value}&diff=${diff.value}`);
    let ok = 0, done = 0; const score = h('b', {}, '0 / 0');
    area.replaceChildren(h('div', { class: 'row sticky-score' }, h('span', {}, '이번 세트 ', score), h('button', { class: 'btn sm alt', onclick: start }, '새 10문항')),
      ...[].concat(questions.length ? questions.map((qq, i) => {
        const expl = h('p', { class: 'small', hidden: true });
        const box = h('div', { class: 'card' }, h('div', { class: 'small muted' }, `${i + 1}. ${diffLabel(ex.value, qq.difficulty)}`), qq.passage ? h('div', { class: 'passage' }, rt(qq.passage)) : null, qq.image_svg ? h('img', { class: 'qimg', src: svgUri(qq.image_svg), alt: '' }) : null, h('b', {}, rt(qq.stem)));
        const mark = (r) => { done++; if (r.correct) ok++; score.textContent = `${ok} / ${done}`; box.classList.add(r.correct ? 'good' : 'wrong'); expl.hidden = false; expl.replaceChildren(h('b', {}, r.correct ? '정답! ' : '오답 '), r.accepted ? `정답: ${r.accepted.join(' 또는 ')} · ` : '', r.explanation || ''); };
        if (qq.kind === 'num') {
          const inp = h('input', { class: 'gridin', inputmode: 'decimal' });
          const go = h('button', { class: 'btn sm', onclick: guard(async () => { go.disabled = inp.disabled = true; mark(await api('POST', '/practice/check', { questionId: qq.id, text: inp.value })); }) }, '확인');
          box.append(h('div', { class: 'row' }, inp, go), expl);
        } else {
          const opts = qq.choices.map((c, j) => h('button', { type: 'button', class: 'choice', onclick: guard(async () => {
            if (box.dataset.done) return; box.dataset.done = 1; const r = await api('POST', '/practice/check', { questionId: qq.id, choice: j });
            opts.forEach((o, k) => { o.disabled = true; if (k === r.answer) o.classList.add('right'); else if (k === j) o.classList.add('miss'); }); mark(r);
          }) }, h('b', {}, 'ABCDEFGH'[j]), choiceNode(c)));
          box.append(h('div', {}, opts), expl);
        }
        return box;
      }) : h('p', { class: 'muted' }, '이 조건의 문제가 없습니다. 난이도를 바꿔 보세요.')));
  });
  mount(h('div', { class: 'kicker' }, 'Practice'), h('h2', {}, '영역별 연습'), h('p', { class: 'muted' }, '시간 제한 없이 한 영역만 10문항씩 풀고 바로 채점과 해설을 봅니다. 연습은 이용권을 차감하지 않습니다.'),
    h('div', { class: 'card' }, h('div', { class: 'row' }, ex, sec, diff, h('button', { class: 'btn', onclick: start }, '연습 시작')),
      stats.length ? h('p', { class: 'small muted', style: 'margin-top:10px' }, '지금까지: ', exams.flatMap((e) => e.sections.map((s) => [e.type, s])).filter(([t, s]) => stats.some((x) => x.exam_type === t && x.section === s.key)).map(([t, s]) => `${t} ${s.name} ${stat(t, s.key)}`).join(' · ')) : null),
    area);
  if (q.exam && q.section) start();
}

/* ---------- support ---------- */
/** 고객센터: public problem report / inquiry form; answered by e-mail. Members also see their ticket history (#/support). */
const CS_CATS = ['결제·환불', '시험·채점', '계정·로그인', '문제 오류 신고', '기관·단체', '기타'];
function pageContact(q = {}) {
  const f = h('form', { class: 'card', onsubmit: guard(async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f)); d.agree = !!f.agree?.checked;
    const r = await api('POST', '/contact', { ...d, ref: q.ref || d.ref });
    mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Received'), h('h2', {}, '문의가 접수되었습니다.'),
      h('p', {}, `접수번호 ${r.no || ''} · 입력하신 이메일로 접수 확인 메일을 보냈고, 답변도 그 주소로 드립니다. 영업시간 기준 보통 하루 안에 답변드립니다.`),
      h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/' }, '처음으로'), me ? h('a', { class: 'btn alt', href: '#/support' }, '내 문의 내역') : null)));
  }) },
    h('div', { class: 'row', style: 'gap:10px' }, h('div', { class: 'grow' }, field('분류', h('select', { name: 'category' }, CS_CATS.map((c) => h('option', { selected: c === q.cat }, c))))),
      me ? null : h('div', { class: 'grow' }, field('이름', h('input', { name: 'name', required: true, maxlength: 40, autocomplete: 'name' })))),
    me ? h('p', { class: 'small muted' }, `답변은 ${me.email} 로 보내 드립니다.`) : field('답변받을 이메일', h('input', { name: 'email', type: 'email', required: true, maxlength: 120, autocomplete: 'email', inputmode: 'email' })),
    field('제목', h('input', { name: 'subject', required: true, maxlength: 120, value: q.subject || '' })),
    field('내용', h('textarea', { name: 'body', rows: 7, required: true, maxlength: 4000, placeholder: '어떤 문제가 있었는지 적어 주세요. (예: 결제 후 이용권이 보이지 않아요 · 3번 문제 정답이 이상해요 · 로그인이 안 돼요)\n주문번호, 시험 이름, 사용 중인 기기·브라우저를 함께 적어 주시면 더 빨리 해결됩니다.\n※ 비밀번호, 카드번호, 계좌 비밀번호는 절대 적지 마세요.' }, q.body || '')),
    q.ref ? h('p', { class: 'small muted' }, `참고 정보가 함께 전달됩니다: ${q.ref}`) : null,
    h('input', { name: 'website', tabindex: '-1', autocomplete: 'off', 'aria-hidden': 'true', class: 'hp' }), // honeypot
    me ? null : h('label', { class: 'giftchk', style: 'font-weight:400' }, h('input', { type: 'checkbox', name: 'agree', style: 'width:auto', required: true }),
      ' [필수] 문의 처리를 위해 이름·이메일·문의 내용을 수집하며, 처리 후 3년간 보관 뒤 파기합니다 (전자상거래법상 분쟁 처리 기록). 답변 알림을 위해 문의 내용이 이메일 서비스(Formspree·Resend)를 거쳐 전달됩니다.'),
    me ? null : botCheck(),
    h('button', { class: 'btn', style: 'margin-top:14px' }, '문의 보내기'));
  mount(h('div', { class: 'kicker' }, 'Help center'), h('h2', {}, '고객센터 · 문제 신고'),
    h('p', { class: 'muted' }, '결제·시험·로그인 등 문제가 생기면 여기에 남겨 주세요. 담당자가 확인하고 이메일로 답변드립니다. 로그인하지 않아도 접수할 수 있습니다.'),
    cfg.biz?.contact ? h('div', { class: 'card', style: 'display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap' }, h('div', {}, h('div', { class: 'kicker' }, '전화 · 문자 문의'), h('b', { style: 'font-size:1.25rem' }, cfg.biz.contact)), h('a', { class: 'btn alt', href: 'tel:' + cfg.biz.contact.replace(/[^0-9+]/g, '') }, '전화 걸기')) : null, f,
    me ? h('p', {}, h('a', { href: '#/support' }, '내 문의 내역 보기 →')) : null);
}
async function pageSupport(id, q = {}) {
  if (!me) return pageContact(q);
  if (id) {
    const { ticket, messages } = await api('GET', `/support/${id}`);
    const f = h('form', { onsubmit: guard(async (e) => { e.preventDefault(); await api('POST', `/support/${id}/reply`, { body: f.b.value }); pageSupport(id); }) }, h('textarea', { name: 'b', rows: 4, required: true, placeholder: '추가로 문의할 내용' }), h('button', { class: 'btn sm' }, '보내기'));
    return mount(h('a', { href: '#/support', class: 'small' }, '← 문의 목록'), h('h2', {}, ticket.subject), h('p', { class: 'muted small' }, `${ticket.category} · ${date(ticket.created_at)} · `, supportBadge(ticket.status)),
      messages.map((m) => h('div', { class: 'card msg ' + (m.staff ? 'staff' : '') }, h('div', { class: 'small muted' }, m.staff ? '답변 · 운영팀' : '나', ' · ', date(m.created_at)), h('div', { class: 'msgbody' }, m.body))),
      ticket.status !== 'closed' ? h('div', { class: 'card' }, f) : h('p', { class: 'muted' }, '종료된 문의입니다.'));
  }
  const { tickets } = await api('GET', '/support');
  const cats = ['결제·환불', '시험·채점', '계정', '기관·단체', '기타'];
  const f = h('form', { class: 'card', onsubmit: guard(async (e) => { e.preventDefault(); const r = await api('POST', '/support', { category: f.c.value, subject: f.s.value, body: f.b.value }); toast('문의가 접수되었습니다. 답변이 등록되면 메일로 알려 드립니다.'); location.hash = `#/support/${r.id}`; }) },
    h('h3', {}, '새 문의'), h('div', { class: 'row' }, h('select', { name: 'c' }, cats.map((c) => h('option', { selected: c === q.cat }, c))), h('input', { name: 's', class: 'grow', placeholder: '제목', required: true, maxlength: 120 })),
    h('textarea', { name: 'b', rows: 6, required: true, placeholder: q.cat === '기관·단체' ? '기관명, 담당자 연락처, 예상 학생 수, 원하는 시험을 적어 주세요.' : '문의 내용을 자세히 적어 주세요. (주문번호·시험명 등)' }), h('button', { class: 'btn' }, '문의하기'));
  mount(h('div', { class: 'kicker' }, 'Support'), h('h2', {}, '1:1 문의'), f,
    h('div', { class: 'card' }, h('h3', {}, '내 문의'), tickets.length ? h('table', {}, tickets.map((t) => h('tr', {}, h('td', {}, h('a', { href: `#/support/${t.id}` }, t.subject)), h('td', { class: 'small muted' }, t.category), h('td', {}, supportBadge(t.status)), h('td', { class: 'small' }, date(t.updated_at))))) : h('p', { class: 'muted' }, '문의 내역이 없습니다.')));
}
const supportBadge = (s) => h('span', { class: 'badge ' + (s === 'answered' ? 'ok' : s === 'open' ? 'warn' : '') }, { open: '답변 대기', answered: '답변 완료', closed: '종료' }[s] || s);

/* ---------- e-mail verification & guardian consent landing pages ---------- */
async function pageVerify(token) {
  try { await api('POST', '/auth/verify', { token }); if (me) me = (await api('GET', '/auth/me')).user;
    mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Verified'), h('h2', {}, '이메일 인증이 완료되었습니다.'), h('a', { class: 'btn', href: me ? '#/me' : '#/login' }, me ? '내 시험으로' : '로그인')));
  } catch (e) { mount(h('div', { class: 'card intro' }, h('h2', { class: 'err' }, '인증하지 못했습니다'), h('p', {}, e.message), h('a', { class: 'btn alt', href: '#/me' }, '내 시험'))); }
}
async function pageConsent(token) {
  let info;
  try { info = await api('GET', `/auth/consent/${token}`); } catch (e) { return mount(h('div', { class: 'card intro' }, h('h2', {}, '열 수 없는 링크입니다'), h('p', { class: 'muted' }, e.message))); }
  const f = h('form', { class: 'card narrow', onsubmit: guard(async (e) => { e.preventDefault(); await api('POST', '/auth/consent', { token, guardian_name: f.n.value, relation: f.r.value, agree: f.a.checked }); mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Thank you'), h('h2', {}, '동의가 완료되었습니다.'), h('p', {}, `${info.child.name} 학생이 이제 결제와 응시를 할 수 있습니다.`))); }) },
    h('div', { class: 'kicker' }, 'Guardian consent'), h('h2', {}, '법정대리인 동의'),
    h('p', {}, h('b', {}, info.child.name), ' 학생', info.child.grade ? `(${info.child.grade})` : '', '이 가입하면서 보호자 이메일로 ', info.guardian, '을(를) 입력했습니다.'),
    h('div', { class: 'passage small' }, h('b', {}, '수집·이용 항목: '), '이름, 이메일, 학년, 시험 응시 기록(답안·점수·말하기 녹음), 결제 기록', h('br'), h('b', {}, '목적: '), '회원 관리, 모의고사 응시·채점·결과 제공, 결제·환불', h('br'), h('b', {}, '보관: '), '탈퇴 시 개인정보 파기(법정 보관 기록 제외). 자세한 내용은 ', h('a', { href: '#/privacy', target: '_blank' }, '개인정보처리방침'), '을 확인하세요.'),
    field('보호자 성함', h('input', { name: 'n', required: true, maxlength: 40 })), field('관계', h('select', { name: 'r' }, ['부', '모', '조부모', '기타 법정대리인'].map((x) => h('option', {}, x)))),
    h('label', {}, h('input', { type: 'checkbox', name: 'a', required: true, style: 'width:auto' }), ' 위 내용을 확인했으며 자녀의 개인정보 수집·이용에 동의합니다.'),
    h('div', { class: 'row' }, h('button', { class: 'btn' }, '동의합니다'), h('button', { type: 'button', class: 'btn alt', onclick: guard(async () => { if (!confirm('동의하지 않으면 학생 계정을 사용할 수 없습니다. 계속할까요?')) return; await api('POST', '/auth/consent', { token, guardian_name: f.n.value || '-', agree: true, decline: true }); mount(h('div', { class: 'card intro' }, h('h2', {}, '동의하지 않음으로 처리했습니다.'))); }) }, '동의하지 않음')));
  mount(f);
}

function securityCard(q = {}) {
  const box = h('div', { class: 'card', id: 'security' }, h('div', { class: 'kicker' }, 'Security'), h('h3', {}, '로그인 보안'));
  const tfa = h('div', {}), devs = h('div', {});
  const drawTfa = () => {
    if (me.twofa) return tfa.replaceChildren(h('p', {}, h('span', { class: 'badge ok' }, '2단계 인증 사용 중'), ' 로그인할 때 인증 앱의 코드가 필요합니다.'),
      h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); const f = e.target; await api('POST', '/auth/2fa/disable', { password: f.pw.value, code: f.code.value }); me.twofa = false; toast('2단계 인증을 해제했습니다.'); drawTfa(); }) },
        h('input', { name: 'pw', type: 'password', class: 'grow', placeholder: '비밀번호', required: true }), h('input', { name: 'code', class: 'grow', placeholder: '현재 6자리 코드', inputmode: 'numeric', required: true }), h('button', { class: 'btn sm alt' }, '해제')));
    tfa.replaceChildren(...[
      me.role === 'admin' ? h('p', { class: 'notice-inline' }, '관리자 계정은 2단계 인증을 꼭 켜 두세요. 비밀번호가 유출돼도 계정을 지킬 수 있습니다.') : null,
      h('p', { class: 'muted small' }, 'Google Authenticator · Microsoft Authenticator 같은 인증 앱으로 로그인할 때 6자리 코드를 한 번 더 확인합니다.'),
      h('form', { class: 'row', onsubmit: guard(async (e) => {
        e.preventDefault(); const s = await api('POST', '/auth/2fa/setup', { password: e.target.pw.value });
        const code = h('input', { class: 'grow', placeholder: '앱에 표시된 6자리', inputmode: 'numeric', maxlength: 6, required: true });
        tfa.replaceChildren(h('ol', { class: 'small' },
          h('li', {}, '인증 앱에서 “설정 키 입력”(키 직접 입력)을 고릅니다.'),
          h('li', {}, '계정 이름: ', h('b', {}, me.email), ' · 키: ', h('code', { class: 'secret' }, s.secret.replace(/(.{4})/g, '$1 ').trim()), ' ', h('button', { type: 'button', class: 'btn sm alt', onclick: () => copyText(s.secret) }, '키 복사')),
          h('li', {}, '휴대폰에서 이 화면을 보고 있다면 ', h('a', { href: s.uri }, '인증 앱으로 바로 열기'), '를 눌러도 됩니다.'),
          h('li', {}, '앱에 나온 6자리 코드를 입력해 확인합니다.')),
          h('form', { class: 'row', onsubmit: guard(async (ev) => { ev.preventDefault(); await api('POST', '/auth/2fa/enable', { code: code.value }); me.twofa = true; toast('2단계 인증이 켜졌습니다. 다른 기기는 로그아웃되었습니다.'); drawTfa(); loadDevs(); }) }, code, h('button', { class: 'btn sm' }, '확인하고 켜기')));
      }) }, h('input', { name: 'pw', type: 'password', class: 'grow', placeholder: '비밀번호 확인', required: true }), h('button', { class: 'btn sm' }, '2단계 인증 켜기'))].filter(Boolean));
  };
  const loadDevs = guard(async () => {
    const { sessions } = await api('GET', '/auth/sessions');
    devs.replaceChildren(h('table', {}, h('tr', {}, ['기기', 'IP', '마지막 사용', ''].map((x) => h('th', {}, x))), sessions.map((x) => h('tr', {},
      h('td', {}, uaName(x.ua), x.current ? h('span', { class: 'badge ok', style: 'margin-left:6px' }, '현재 기기') : null), h('td', { class: 'mono small' }, x.ip || '-'), h('td', {}, date(x.last_seen || x.created_at)),
      h('td', {}, x.current ? null : h('button', { class: 'btn sm alt', onclick: guard(async () => { await api('POST', '/auth/sessions/revoke', { id: x.id }); loadDevs(); }) }, '로그아웃'))))),
      sessions.length > 1 ? h('p', {}, h('button', { class: 'btn sm danger', onclick: guard(async () => { await api('POST', '/auth/sessions/revoke', { all: true }); toast('다른 기기에서 모두 로그아웃했습니다.'); loadDevs(); }) }, '다른 기기 모두 로그아웃')) : '');
  });
  drawTfa(); loadDevs();
  const mine = h('details', { class: 'mylog', ontoggle: guard(async (e) => { if (!e.target.open || mine.dataset.loaded) return; mine.dataset.loaded = 1; const { events } = await api('GET', '/auth/activity'); mine.append(events.length ? h('div', { class: 'logbox' }, logRows(events, { who: false })) : h('p', { class: 'muted small' }, '기록이 없습니다.')); }) },
    h('summary', {}, '내 활동 기록 보기 (로그인·시험·결제, 최근 100건)'));
  box.append(h('h4', {}, '2단계 인증'), tfa, h('h4', {}, '로그인된 기기'), h('p', { class: 'muted small' }, '모르는 기기가 있으면 로그아웃하고 비밀번호를 바꾸세요.'), devs, h('h4', {}, '활동 기록'), mine);
  if (q.secure) setTimeout(() => box.scrollIntoView({ behavior: 'smooth' }), 300);
  return box;
}

async function pageInfo(type) {
  type = (type || '').toUpperCase(); const meta = EXAM_META[type], inf = EXAM_INFO[type];
  if (!meta || !inf) return mount(h('div', { class: 'card' }, h('h2', {}, '시험을 찾을 수 없습니다.')));
  const [{ exams }, { products, payment }] = await Promise.all([api('GET', '/exam-info'), api('GET', '/products')]);
  const e0 = exams.find((x) => x.type === type);
  if (!e0) return mount(h('div', { class: 'card' }, h('h2', {}, `${meta.name} 문제은행을 준비하고 있습니다.`), h('p', { class: 'muted' }, '검수가 끝나는 대로 응시할 수 있도록 열어 드릴게요.')));
  const e = { ...e0, sections: e0.sections.filter((x) => !x.manual || (x.key === 'speaking' ? speakingOn() : essayOn())) }, mine = products.filter((p) => p.exam_type === type && p.id !== 'p-test');
  const totalMin = e.sections.reduce((a, s) => a + s.minutes, 0), totalQ = e.sections.reduce((a, s) => a + s.n, 0), totalMax = e.sections.reduce((a, s) => a + (s.nMax || s.n), 0);
  mount(
    h('div', { class: 'kicker' }, 'Test guide'), h('h1', { style: 'font-family:var(--serif);font-size:clamp(2rem,5vw,3.2rem);letter-spacing:-.05em;margin:6px 0 10px' }, meta.name),
    h('p', { class: 'lead muted', style: 'max-width:42em' }, inf.about),
    h('div', { class: 'stats', style: 'margin:22px 0;grid-template-columns:repeat(auto-fit,minmax(150px,1fr))' }, [['총 문항', totalMax > totalQ ? `${totalQ}–${totalMax}` : `${totalQ}`], ['총 시간', `${totalMin}분`], ['영역', `${e.sections.length}개`], ['출제 방식', e.adaptive ? '적응형' : '고정형']].map(([l, v]) => h('div', { class: 'stat' }, h('div', { class: 'muted small' }, l), h('b', {}, v)))),
    h('div', { class: 'card' }, h('h3', {}, '시험 구성'), h('table', {}, h('tr', {}, ['영역', '문항', '시간', '채점'].map((x) => h('th', {}, x))), e.sections.filter((s) => !s.off).map((s) => h('tr', {}, h('td', {}, s.name), h('td', {}, s.nMax > s.n ? `${s.n}–${s.nMax}` : s.n), h('td', {}, `${s.minutes}분`), h('td', {}, s.manual ? '교사 채점' : '자동 채점'))))),
    e.levels.length > 1 ? h('div', { class: 'card' }, h('h3', {}, '레벨 · 학년'), h('p', { class: 'muted small' }, type in TIERED ? '응시할 때 학년 레벨을 고릅니다. 레벨마다 그 학년 문제로 출제되고, 쉬움 → 보통 → 어려움 묶음 순서로 나옵니다.' : '응시할 때 레벨을 고를 수 있습니다. 레벨에 따라 출제 난이도 구간(1~5)과 점수 척도가 달라집니다.'), h('table', {}, h('tr', {}, ['레벨', '대상', '난이도 구간', '점수 척도'].map((x) => h('th', {}, x))), e.levels.map((l) => h('tr', {}, h('td', {}, h('b', {}, l.name)), h('td', {}, l.grades), h('td', {}, type in TIERED ? '쉬움·보통·어려움' : `${l.dmin}–${l.dmax}`), h('td', {}, l.scaled ? `영역별 ${l.scaled.min}–${l.scaled.max}` : '공통'))))) : null,
    h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(300px,1fr))' },
      h('div', { class: 'card' }, h('div', { class: 'kicker' }, 'Who takes it'), h('p', {}, inf.who)),
      h('div', { class: 'card' }, h('div', { class: 'kicker' }, 'Scoring'), h('p', {}, inf.score))),
    h('div', { class: 'card' }, h('h3', {}, '이렇게 준비하세요'), h('ul', { style: 'padding-left:1.1em;margin:0' }, inf.tips.map((t) => h('li', { style: 'margin:6px 0' }, t)))),
    h('div', { class: 'cta-band', style: 'margin-top:28px' }, h('div', {}, h('h2', {}, `${meta.name} 무료 체험`), h('p', {}, '로그인 없이 5문항을 풀어 보고 바로 해설을 확인하세요.')), h('div', { class: 'row' },
      h('a', { class: 'btn lg', href: `#/sample/${type}` }, '무료 샘플 풀기 →'), ...mine.slice(0, 1).map((p) => h('button', { class: 'btn lg alt', style: 'color:inherit;border-color:currentColor', onclick: () => buy(p, payment) }, `${p.title} · ${money(p.price_krw, 'KRW')}`)))),
  );
}

async function pageSample(type) {
  type = (type || '').toUpperCase();
  const d = await api('GET', `/sample/${type}`), picked = {};
  const out = h('div', {});
  const submit = guard(async () => {
    const answers = d.questions.map((q) => (q.kind === 'num' ? { id: q.id, text: picked[q.id] ?? '' } : { id: q.id, choice: picked[q.id] ?? null }));
    const r = await api('POST', '/sample/grade', { answers });
    const by = Object.fromEntries(r.results.map((x) => [x.id, x]));
    document.querySelectorAll('[data-q]').forEach((card) => { const x = by[card.dataset.q]; if (!x) return; card.classList.add(x.correct ? 'good' : 'wrong'); card.querySelectorAll('.choice').forEach((c, i) => { c.style.pointerEvents = 'none'; c.classList.remove('sel'); if (i === x.answer) c.classList.add('right'); else if (picked[card.dataset.q] === i) c.classList.add('miss'); }); card.querySelector('.script')?.removeAttribute('hidden'); card.querySelector('input.num')?.setAttribute('disabled', ''); if (x.accepted) card.append(h('p', { class: 'small' }, h('b', {}, '정답: '), x.accepted.join(' 또는 '))); card.append(h('p', { class: 'small' }, h('b', {}, x.correct ? '정답. ' : '오답. '), x.explanation || '')); });
    btn.remove(); out.replaceChildren(h('div', { class: 'score-hero' }, h('div', {}, h('div', { class: 'muted' }, 'Sample result'), h('h2', {}, `${r.total}문항 중 ${r.score}문항 정답`), h('p', { class: 'muted small' }, '실제 시험은 영역별 제한 시간이 있고 점수와 리포트가 제공됩니다.')), h('a', { class: 'btn', href: `#/info/${type}` }, '시험 안내 · 구매 →')));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
  const btn = h('button', { class: 'btn lg', onclick: submit }, '채점하기');
  const bar = h('i'), cnt = h('b', {}, '0');
  const tick = () => { const k = Object.keys(picked).length; cnt.textContent = String(k); bar.style.width = `${(k / d.questions.length) * 100}%`; };
  mount(h('div', { class: 'kicker' }, 'Free sample · no login'), h('h2', {}, `${d.title} 무료 샘플`),
    h('div', { class: 'sample-progress', 'aria-live': 'polite' }, h('span', {}, cnt, ` / ${d.questions.length} 답함`), h('div', { class: 'bar' }, bar)), out,
    d.questions.map((q, n) => { const boxes = q.kind === 'num' ? [h('input', { class: 'num', inputmode: 'decimal', placeholder: '답을 숫자로 입력', style: 'max-width:220px', oninput: (e) => { const v = e.target.value.trim(); if (v) picked[q.id] = v; else delete picked[q.id]; tick(); } })] : q.choices.map((c, i) => h('label', { class: 'choice', onclick: () => { picked[q.id] = i; boxes.forEach((b, j) => b.classList.toggle('sel', i === j)); tick(); } }, h('b', {}, 'ABCDE'[i]), choiceNode(c)));
      return h('div', { class: 'card q-card', 'data-q': q.id }, h('div', { class: 'q-head' }, h('span', { class: 'q-num' }, String(n + 1).padStart(2, '0')), h('span', { class: 'q-sec' }, q.section)), q.listening ? sampleListen(q) : q.passage ? h('div', { class: 'passage' }, rt(q.passage)) : null, q.image_svg ? h('img', { class: 'qimg', src: svgUri(q.image_svg), alt: '' }) : null, h('h3', { class: 'stem' }, rt(q.stem)), boxes); }), btn);
}

/** Free-sample listening item: play button (max 2, like the real test); the script is revealed only after grading. */
function sampleListen(q) {
  let n = 0;
  const play = h('button', { class: 'btn alt', onclick: () => { if (n >= 2) return toast('최대 2번까지 들을 수 있습니다.'); if (!playListening(q)) return; n++; play.textContent = `▶ 다시 듣기 (${2 - n}회 남음)`; } }, '▶ 듣기 (최대 2회)');
  return h('div', { class: 'passage' }, play, h('div', { class: 'script small', hidden: true, style: 'margin-top:10px;white-space:pre-line' }, h('b', {}, 'Script'), h('br'), q.passage));
}

async function pageMistakes(q = {}) {
  if (!me) return (location.hash = '#/login');
  const exam = q.exam || '';
  const { items } = await api('GET', '/me/mistakes' + (exam ? `?exam=${exam}` : ''));
  const retry = q.mode === 'retry';
  const qs = (o) => '#/mistakes?' + new URLSearchParams(Object.fromEntries(Object.entries({ exam, mode: retry ? 'retry' : '', ...o }).filter(([, v]) => v))).toString();
  const sel = h('select', { onchange: () => (location.hash = qs({ exam: sel.value })) }, h('option', { value: '' }, '전체 시험'), ...Object.keys(EXAM_META).map((x) => h('option', { value: x, selected: x === exam }, x)));
  if (retry) return mountRetry(items, sel, qs);
  mount(h('div', { class: 'kicker' }, 'Review'), h('h2', {}, '오답노트'), h('p', { class: 'muted' }, '지금까지 틀린 문제를 최근 순으로 모았습니다. 해설을 읽고 같은 유형을 다시 풀어 보세요.'), h('div', { class: 'row', style: 'margin-bottom:16px' }, sel, h('span', { class: 'muted small' }, `${items.length}문항`), items.length ? h('a', { class: 'btn sm', href: qs({ mode: 'retry' }) }, '다시 풀기 모드 →') : null),
    items.length ? items.map((it, i) => h('div', { class: 'card wrong' }, h('div', { class: 'small muted' }, `${it.exam_type} · ${it.section} · ${diffLabel(it.exam_type, it.difficulty)}`), it.passage ? h('div', { class: 'passage' }, rt(it.passage)) : null, it.image_svg ? h('img', { class: 'qimg', src: svgUri(it.image_svg), alt: '' }) : null, h('b', {}, rt(it.stem)),
      it.kind === 'num' ? h('p', {}, h('span', { class: 'badge bad' }, '내 답'), ' ', it.text || '(무응답)', '  ', h('span', { class: 'badge ok' }, '정답'), ' ', it.choices.join(' 또는 ')) : h('div', {}, it.choices.map((c, j) => h('div', { class: 'choice' + (j === it.answer ? ' right' : j === it.choice ? ' miss' : '') }, h('b', {}, 'ABCDE'[j]), choiceNode(c), j === it.choice ? h('span', { class: 'badge bad' }, '내 답') : null, j === it.answer ? h('span', { class: 'badge ok' }, '정답') : null))),
      it.explanation ? h('p', { class: 'small' }, h('b', {}, '해설 '), it.explanation) : null)) : h('div', { class: 'card' }, h('p', { class: 'muted' }, '아직 오답이 없습니다. 시험을 응시하면 틀린 문제가 여기에 쌓입니다.')));
}

/** Retry mode: the same wrong questions without the marks; answer, then see right/wrong and the explanation. */
function mountRetry(items, sel, qs) {
  let right = 0, done = 0;
  const score = h('b', {}, '0 / 0');
  const tick = (ok) => { done++; if (ok) right++; score.textContent = `${right} / ${done}`; };
  const card = (it, i) => {
    const expl = h('p', { class: 'small', hidden: true }, h('b', {}, '해설 '), it.explanation || '해설이 없습니다.');
    const box = h('div', { class: 'card' }, h('div', { class: 'small muted' }, `${i + 1}. ${it.exam_type} · ${it.section} · 난이도 ${it.difficulty}`), it.passage ? h('div', { class: 'passage' }, rt(it.passage)) : null,
      it.image_svg ? h('img', { class: 'qimg', src: svgUri(it.image_svg), alt: '' }) : null, h('b', {}, rt(it.stem)));
    if (it.kind === 'num') {
      const inp = h('input', { class: 'gridin', inputmode: 'decimal', placeholder: '답 입력' });
      const res = h('p', {});
      const go = h('button', { class: 'btn sm', onclick: () => { const norm = (v) => { const t = String(v).trim().replace(/,/g, ''); const m = t.match(/^(-?\d+)\s*\/\s*(\d+)$/); return m ? +m[1] / +m[2] : t === '' ? NaN : Number(t); };
        const ok = it.choices.some((a) => Math.abs(norm(a) - norm(inp.value)) < 1e-6); tick(ok); go.disabled = inp.disabled = true; box.classList.add(ok ? 'good' : 'wrong');
        res.replaceChildren(h('span', { class: 'badge ' + (ok ? 'ok' : 'bad') }, ok ? '정답' : '오답'), ' 정답: ', it.choices.join(' 또는 ')); expl.hidden = false; } }, '확인');
      box.append(h('div', { class: 'row' }, inp, go), res, expl);
    } else {
      const opts = it.choices.map((c, j) => h('button', { type: 'button', class: 'choice', onclick: () => {
        if (box.dataset.done) return; box.dataset.done = 1; const ok = j === it.answer; tick(ok); box.classList.add(ok ? 'good' : 'wrong');
        opts.forEach((o, k) => { o.disabled = true; if (k === it.answer) o.classList.add('right'); else if (k === j) o.classList.add('miss'); }); expl.hidden = false;
      } }, h('b', {}, 'ABCDEFGH'[j]), choiceNode(c)));
      box.append(h('div', {}, opts), expl);
    }
    return box;
  };
  mount(h('div', { class: 'kicker' }, 'Retry'), h('h2', {}, '오답 다시 풀기'), h('p', { class: 'muted' }, '전에 틀린 문제를 정답 표시 없이 다시 풉니다. 답을 고르면 바로 채점과 해설이 나옵니다.'),
    h('div', { class: 'row sticky-score', style: 'margin-bottom:16px' }, sel, h('span', {}, '이번 점수 ', score), h('a', { class: 'btn sm alt', href: qs({ mode: '' }) }, '← 오답노트')),
    items.length ? items.map(card) : h('div', { class: 'card' }, h('p', { class: 'muted' }, '다시 풀 문제가 없습니다.')));
}

/** Level / grade picker shown before an exam starts (skipped when the exam has one level or an attempt is resumed). */
function chooseLevel(exam, resuming) {
  const go = guard(async (level) => { const r = await api('POST', '/attempts', { examType: exam.type, level }); location.hash = `#/exam/${r.id}`; });
  if (!exam || resuming || (exam.levels || []).length <= 1) return go(exam?.levels?.[0]?.key);
  let pick = exam.suggested || exam.levels[Math.floor((exam.levels.length - 1) / 2)].key;
  const close = () => m.remove();
  if (exam.levels.some((l) => l.ready === false) && exam.levels.find((l) => l.key === pick)?.ready === false) pick = exam.levels.find((l) => l.ready !== false)?.key;
  const opts = exam.levels.map((l) => h('button', { type: 'button', disabled: l.ready === false, class: 'lvl' + (l.key === pick ? ' on' : ''), onclick: (e) => { pick = l.key; opts.forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } },
    h('b', {}, l.name), h('span', {}, l.grades), l.ready === false ? h('i', {}, '준비 중') : l.key === exam.suggested ? h('i', {}, '추천') : null));
  const m = h('div', { class: 'modal', onclick: (e) => e.target === m && close() }, h('div', { class: 'card', style: 'max-width:520px' },
    h('div', { class: 'kicker' }, 'Choose your level'), h('h3', {}, `${EXAM_META[exam.type]?.name || exam.type} · 레벨 선택`),
    h('p', { class: 'muted small' }, '학년에 맞는 레벨을 고르세요. 레벨에 따라 문제 난이도 구간과 점수 척도가 달라집니다.' + (exam.suggested ? ' (회원 정보의 학년으로 추천했습니다)' : ' 회원 정보에 학년을 입력하면 자동으로 추천됩니다.')),
    h('div', { class: 'lvls' }, opts),
    h('div', { class: 'row', style: 'margin-top:18px' }, h('button', { class: 'btn', onclick: () => go(pick) }, '이 레벨로 시작 →'), h('button', { class: 'btn alt', onclick: close }, '취소'))));
  document.body.append(m);
}

/* ---------- exam runner ---------- */
async function pageExam(id) {
  if (!me) return (location.hash = '#/login');
  let state;
  try { state = await api('GET', `/attempts/${id}/current`); } catch (e) {
    if (!e.data?.lockedElsewhere) throw e;
    return mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'One device'), h('h2', {}, '다른 기기에서 진행 중인 시험입니다.'),
      h('p', {}, '시험은 한 번에 한 기기에서만 볼 수 있습니다. 이 기기에서 이어서 보면 다른 기기의 시험 화면은 멈추고, 기기 전환 기록이 리포트에 남습니다.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: guard(async () => { await api('POST', `/attempts/${id}/takeover`); pageExam(id); }) }, '이 기기에서 이어서 보기'), h('a', { class: 'btn alt', href: '#/me' }, '내 시험'))));
  }
  for (let i = 0; state.status === 'retry' && i < 5; i++) { await new Promise((r) => setTimeout(r, 300)); state = await api('GET', `/attempts/${id}/current`); }
  if (state.mode === 'section') return pageExamSection(id, state);
  return pageExamAdaptive(id, state);
}

/* ---------- exam integrity: focus loss / copy / fullscreen exit are recorded and shown on the report ---------- */
const fsOk = () => !!document.documentElement.requestFullscreen;
const fsButton = () => (fsOk() ? h('button', { class: 'btn sm alt fs-btn', title: '전체 화면', onclick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {})) }, document.fullscreenElement ? '전체 화면 끄기' : '⛶ 전체 화면') : null);
let integLast = 0, wasFull = false, calcAllowed = false; // AP calculator parts: switching to a calculator window is not an integrity event
function integrity(type) {
  const m = location.hash.match(/^#\/exam\/([\w-]+)/);
  if (!m || !document.querySelector('.qcard')) return;
  const t = Date.now(); if (type === 'leave') { if (calcAllowed) return; if (t - integLast < 2000) return; integLast = t; }
  fetch(`/api/attempts/${m[1]}/integrity`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type }) }).catch(() => {});
  if (type === 'leave') toast('시험 화면을 벗어났습니다. 이탈 기록은 결과 리포트에 표시됩니다.');
  if (type === 'copy') toast('시험 문제는 복사할 수 없습니다. 복사 시도는 기록됩니다.');
}
document.addEventListener('visibilitychange', () => { if (document.hidden) integrity('leave'); });
window.addEventListener('blur', () => integrity('leave'));
document.addEventListener('copy', (e) => { if (location.hash.startsWith('#/exam/') && !e.target.closest?.('textarea,input')) { e.preventDefault(); integrity('copy'); } });
document.addEventListener('contextmenu', (e) => { if (location.hash.startsWith('#/exam/') && e.target.closest?.('.qcard') && !e.target.closest('textarea,input')) e.preventDefault(); });
document.addEventListener('fullscreenchange', () => { if (wasFull && !document.fullscreenElement) integrity('fullscreen_exit'); wasFull = !!document.fullscreenElement; document.querySelectorAll('.fs-btn').forEach((b) => (b.textContent = document.fullscreenElement ? '전체 화면 끄기' : '⛶ 전체 화면')); });

/* Section mode: move freely inside a section, change or clear answers, flag for review, submit the section. */
function pageExamSection(id, state) {
  let lastSection = -1, offset = 0, cur = 0, rec = null, submitting = false, shownAt = Date.now(), textTimer = null;
  const listens = {};
  const flagsKey = () => `flags:${id}:${state.section.index}`;
  const getFlags = () => { try { return new Set(JSON.parse(localStorage.getItem(flagsKey()) || '[]')); } catch { return new Set(); } };
  const setFlags = (f) => { try { localStorage.setItem(flagsKey(), JSON.stringify([...f])); } catch {} };
  const answered = (q) => { const v = state.saved[q.id]; return !!v && (q.kind === 'mcq' ? v.choice !== null && v.choice !== undefined : q.kind === 'text' || q.kind === 'num' ? !!(v.text || '').trim() : !!v.audio); };
  const save = async (q, body) => {
    const ms = Date.now() - shownAt; shownAt = Date.now();
    try { await api('POST', `/attempts/${id}/save`, { questionId: q.id, ms, ...body }); }
    catch (e) { if (e.data?.expired) return submitSection(true); toast(e.message); }
  };
  const submitSection = guard(async (auto) => {
    if (submitting) return;
    if (auto !== true) {
      const un = state.questions.filter((q) => !answered(q)).length, fl = getFlags().size;
      const msg = `이 영역을 제출할까요?${un ? `\n· 안 푼 문항 ${un}개는 ${state.penalty ? '무응답(0점)' : '오답'}으로 처리됩니다.` : ''}${fl ? `\n· 다시 보기로 표시한 문항 ${fl}개가 있습니다.` : ''}\n제출하면 이 영역으로 돌아올 수 없습니다.`;
      if (!confirm(msg)) return;
    }
    submitting = true;
    try { const r = await api('POST', `/attempts/${id}/submit-section`, { section: state.section.index }); if (r.status === 'finished') { location.hash = `#/report/${id}`; return; } state = r; cur = 0; render(); }
    finally { submitting = false; }
  });
  const render = () => {
    clearInterval(timerInt); stopSpeech();
    offset = state.serverNow - Date.now();
    const sec = state.section;
    if (sec.index !== lastSection) {
      lastSection = sec.index;
      return mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, `Section ${sec.pos ?? sec.index + 1} / ${sec.count ?? sec.total}`), h('h2', {}, sec.name),
        h('p', {}, `${state.questions.length}문항 · 제한 시간 약 ${Math.max(1, Math.round((sec.deadline - state.serverNow) / 60000))}분`),
        h('ul', { class: 'small', style: 'padding-left:1.1em;color:var(--ink-2)' },
          h('li', {}, '이 영역 안에서는 이전·다음 문항으로 자유롭게 이동하고 답을 바꿀 수 있습니다.'),
          h('li', {}, '모르는 문제는 건너뛰고 “다시 보기”로 표시해 두었다가 나중에 풀어도 됩니다.'),
          h('li', {}, state.penalty ? '이 시험은 오답 −¼점, 무응답 0점입니다. 확신이 없으면 비워 두는 것도 전략입니다.' : '안 푼 문항은 오답으로 처리되니 시간이 남으면 모두 답하세요.'),
          h('li', {}, '시간이 끝나면 이 영역은 자동으로 제출됩니다.')),
        sec.manual ? h('p', { class: 'muted' }, '이 영역은 교사가 직접 채점합니다.') : null,
        sec.key === 'calc' ? h('p', { class: 'notice' }, '이 파트는 그래핑 계산기를 씁니다. 본인 계산기나 ', h('a', { href: 'https://www.desmos.com/calculator', target: '_blank', rel: 'noopener' }, 'Desmos 계산기'), '(새 창)를 쓰세요. 계산기 창으로 이동해도 이탈로 기록되지 않습니다.') : sec.key === 'noncalc' ? h('p', { class: 'notice' }, '이 파트는 계산기 없이 풉니다.') : null,
        h('button', { class: 'btn lg', onclick: () => { shownAt = Date.now(); draw(); } }, '시작하기')));
    }
    draw();
  };
  const draw = () => {
    clearInterval(timerInt); stopSpeech();
    const sec = state.section, qs = state.questions, q = qs[cur], flags = getFlags();
    calcAllowed = sec.key === 'calc';
    const timer = h('span', { class: 'timer' });
    const tick = () => { const left = Math.max(0, sec.deadline - (Date.now() + offset)); const m = Math.floor(left / 60000), s2 = Math.floor((left % 60000) / 1000); timer.textContent = `${m}:${String(s2).padStart(2, '0')}`; timer.classList.toggle('low', left < 60000); if (left <= 0) { clearInterval(timerInt); submitSection(true); } };
    const go = (i) => { if (i < 0 || i >= qs.length) return; cur = i; shownAt = Date.now(); draw(); };
    const doneCount = qs.filter(answered).length;
    const palette = h('div', { class: 'palette' }, qs.map((x, i) => h('button', { type: 'button', class: 'pal' + (i === cur ? ' cur' : '') + (answered(x) ? ' done' : '') + (flags.has(x.id) ? ' flag' : ''), title: answered(x) ? '답함' : '안 품', onclick: () => go(i) }, i + 1)));
    const body = [];
    if (sec.key === 'listening' && q.passage) {
      listens[q.id] ||= 0;
      const play = h('button', { class: 'btn alt', onclick: () => { if (listens[q.id] >= 2) return toast('최대 2번까지 들을 수 있습니다.'); if (!playListening(q)) return; listens[q.id]++; play.textContent = `▶ 다시 듣기 (${2 - listens[q.id]}회 남음)`; } }, listens[q.id] ? `▶ 다시 듣기 (${2 - listens[q.id]}회 남음)` : '▶ 듣기 (최대 2회)');
      body.push(h('div', { class: 'passage' }, play));
    } else if (q.passage) {
      const grp = qs.map((x, i) => (x.passage === q.passage ? i : -1)).filter((i) => i >= 0); // questions sharing this passage (kept together)
      body.push(h('div', { class: 'passage' }, grp.length > 1 ? h('div', { class: 'pnote' }, `Questions ${grp[0] + 1}–${grp[grp.length - 1] + 1} refer to the following passage.`) : null, rt(q.passage)));
    }
    const longP = !!q.passage && sec.key !== 'listening' && q.passage.split(/\s+/).length >= 110;
    if (q.image_svg) body.push(h('img', { class: 'qimg', src: svgUri(q.image_svg), alt: '문제 그림' }));
    body.push(h('h3', { class: 'stem' }, rt(q.stem)));
    let kh = null;
    if (q.kind === 'mcq') {
      const pickC = (i) => { state.saved[q.id] = { choice: i }; boxes.forEach((b, j) => b.classList.toggle('sel', i === j)); palette.children[cur].classList.add('done'); counter.textContent = `${qs.filter(answered).length}/${qs.length} 답함`; save(q, { choice: i }); };
      const boxes = q.choices.map((c, i) => h('label', { class: 'choice' + (state.saved[q.id]?.choice === i ? ' sel' : ''), onclick: () => pickC(i) }, h('b', {}, 'ABCDEFGH'[i]), choiceNode(c)));
      body.push(...boxes);
      kh = (e) => { if (e.target.closest?.('input,textarea')) return; const i = 'abcdefgh'.indexOf(e.key.toLowerCase()); if (e.key.length === 1 && i >= 0 && i < boxes.length) pickC(i); else if (e.key === 'ArrowRight') go(cur + 1); else if (e.key === 'ArrowLeft') go(cur - 1); };
    } else if (q.kind === 'num') {
      const inp = h('input', { class: 'gridin', inputmode: 'decimal', autocomplete: 'off', placeholder: '예: 12, 0.75, 3/4' }); inp.value = state.saved[q.id]?.text || '';
      inp.addEventListener('input', () => { state.saved[q.id] = { text: inp.value }; palette.children[cur].classList.toggle('done', !!inp.value.trim()); counter.textContent = `${qs.filter(answered).length}/${qs.length} 답함`; clearTimeout(textTimer); textTimer = setTimeout(() => save(q, { text: inp.value }), 600); });
      body.push(inp, h('p', { class: 'small muted' }, '숫자로 입력하세요. 분수(3/4)와 소수(0.75) 모두 정답으로 인정됩니다. 단위는 쓰지 않습니다.'));
    } else if (q.kind === 'text') {
      const ta = h('textarea', { rows: 10, maxlength: 6000, placeholder: 'Write your answer here…' }); ta.value = state.saved[q.id]?.text || '';
      ta.addEventListener('input', () => { state.saved[q.id] = { text: ta.value }; clearTimeout(textTimer); textTimer = setTimeout(() => save(q, { text: ta.value }), 700); });
      body.push(ta, h('p', { class: 'small muted' }, '자동 저장됩니다.'));
    } else {
      const stx = h('p', { class: 'muted' }, state.saved[q.id]?.audio ? '녹음이 저장되어 있습니다. 다시 녹음하면 바뀝니다.' : '녹음 버튼을 눌러 말해 보세요.');
      const rb = h('button', { class: 'btn', onclick: guard(async () => {
        if (rec) { rec.stop(); return; }
        if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return noRecord();
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks = [];
        rec = new MediaRecorder(stream); rec.ondataavailable = (e) => chunks.push(e.data);
        rec.onstop = guard(async () => { stream.getTracks().forEach((t) => t.stop()); const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' }); rec = null; rb.textContent = '🎙 다시 녹음'; stx.textContent = '업로드 중…';
          const r = await fetch(`/api/attempts/${id}/audio`, { method: 'PUT', headers: { 'content-type': blob.type || 'audio/webm' }, body: blob }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || '녹음 업로드 실패');
          await save(q, { audioKey: (await r.json()).audioKey }); state.saved[q.id] = { audio: true }; stx.replaceChildren('녹음 저장됨 · ', h('audio', { controls: true, src: URL.createObjectURL(blob) })); palette.children[cur].classList.add('done'); });
        rec.start(); rb.textContent = '⏹ 녹음 종료'; stx.textContent = '녹음 중… (최대 75초)'; setTimeout(() => rec && rec.state === 'recording' && rec.stop(), 75000);
      }) }, state.saved[q.id]?.audio ? '🎙 다시 녹음' : '🎙 녹음 시작');
      body.push(rb, stx);
    }
    const counter = h('span', { class: 'muted small' }, `${doneCount}/${qs.length} 답함`);
    const flagBtn = h('button', { type: 'button', class: 'btn sm alt' + (flags.has(q.id) ? ' flagged' : ''), onclick: () => { const f = getFlags(); f.has(q.id) ? f.delete(q.id) : f.add(q.id); setFlags(f); draw(); } }, flags.has(q.id) ? '★ 다시 보기 해제' : '☆ 다시 보기');
    const clearBtn = answered(q) && q.kind === 'mcq' ? h('button', { type: 'button', class: 'btn sm alt', onclick: guard(async () => { delete state.saved[q.id]; await api('POST', `/attempts/${id}/save`, { questionId: q.id, clear: true }); draw(); }) }, '답 지우기') : null;
    const last = cur === qs.length - 1;
    mount(h('div', { class: 'exam-shell' },
      h('div', { class: 'exam-top' },
        h('div', { class: 'exam-head' }, h('div', { class: 'sec-pill' }, sec.name, h('i', {}, `${sec.pos ?? sec.index + 1}/${sec.count ?? sec.total}`)), counter, calcAllowed ? h('a', { class: 'btn sm alt', href: 'https://www.desmos.com/calculator', target: '_blank', rel: 'noopener' }, '계산기 열기') : null, fsButton(), h('span', {}, '⏱ ', timer)),
        palette),
      h('div', { class: 'qcard' + (longP ? ' split' : '') }, h('div', { class: 'qmeta' }, h('b', {}, `Question ${cur + 1}`, q.part ? h('span', { class: 'muted small', style: 'font-weight:500;margin-left:8px' }, q.part) : null), h('span', { class: 'row', style: 'gap:6px' }, clearBtn, flagBtn)), longP ? h('div', { class: 'splitwrap' }, body[0], h('div', { class: 'qside' }, body.slice(1))) : body,
        h('div', { class: 'exam-foot' },
          h('button', { class: 'btn alt', disabled: cur === 0, onclick: () => go(cur - 1) }, '← 이전'),
          h('span', { class: 'kbd hide-sm' }, q.kind === 'mcq' ? 'A–D 선택 · ←/→ 이동' : ''),
          last ? h('button', { class: 'btn', onclick: () => submitSection(false) }, '영역 제출') : h('button', { class: 'btn', onclick: () => go(cur + 1) }, answered(q) ? '다음 →' : '건너뛰기 →'))),
      h('p', { style: 'text-align:center;margin-top:18px' }, h('button', { class: 'btn sm alt', onclick: () => submitSection(false) }, `이 영역 제출하기 (${doneCount}/${qs.length})`))));
    if (kh) { window._kh = kh; document.addEventListener('keydown', kh); }
    tick(); timerInt = setInterval(tick, 500);
  };
  render();
}

/* Adaptive mode (MAP): one question at a time, forward only — exactly like the real test. */
async function pageExamAdaptive(id, state) {
  let lastSection = -1, offset = 0, listens = 0, rec = null;
  const render = () => {
    clearInterval(timerInt); stopSpeech();
    if (state.status === 'finished') { location.hash = `#/report/${id}`; return; }
    offset = state.serverNow - Date.now();
    const q = state.question, sec = state.section;
    if (sec.index !== lastSection) { // section intro
      lastSection = sec.index;
      return mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, `Section ${sec.pos ?? sec.index + 1} / ${sec.count ?? sec.total}`), h('h2', {}, sec.name),
        h('p', {}, `제한 시간: 약 ${Math.max(1, Math.round((sec.deadline - state.serverNow) / 60000))}분. 시간이 끝나면 자동으로 다음 영역으로 넘어갑니다.`),
        sec.manual ? h('p', { class: 'muted' }, '이 영역은 교사가 직접 채점하며, 채점이 끝나면 이메일로 알려드립니다.') : null,
        sec.key === 'speaking' ? h('p', { class: 'muted' }, '마이크 사용 권한이 필요합니다.') : null,
        h('button', { class: 'btn lg', onclick: render }, '시작하기')));
    }
    let selected = null, kh = null; const ans = {};
    const timer = h('span', { class: 'timer' });
    const tick = () => { const left = Math.max(0, sec.deadline - (Date.now() + offset)); const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000); timer.textContent = `${m}:${String(s).padStart(2, '0')}`; timer.classList.toggle('low', left < 60000); if (left <= 0) { clearInterval(timerInt); submit(true); } };
    let busy = false;
    const submit = guard(async (auto) => {
      if (busy) return; busy = true;
      const body = { questionId: q.id };
      if (q.kind === 'mcq') body.choice = selected;
      if (q.kind === 'text') body.text = ans.text.value;
      if (q.kind === 'audio' && ans.blob) { const r = await fetch(`/api/attempts/${id}/audio`, { method: 'PUT', headers: { 'content-type': ans.blob.type || 'audio/webm' }, body: ans.blob }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || '녹음 업로드 실패'); body.audioKey = (await r.json()).audioKey; }
      state = await api('POST', `/attempts/${id}/answer`, body); busy = false; render();
    });
    const body = [];
    if (q.kind === 'mcq' && sec.key === 'listening') {
      const play = h('button', { class: 'btn alt', onclick: () => { if (listens >= 2) return toast('최대 2번까지 들을 수 있습니다.'); if (!playListening(q)) return; listens++; play.textContent = `▶ 다시 듣기 (${2 - listens}회 남음)`; } }, '▶ 듣기 (최대 2회)');
      body.push(h('div', { class: 'passage' }, play));
    } else if (q.passage) body.push(h('div', { class: 'passage' }, rt(q.passage)));
    const longP = !!q.passage && sec.key !== 'listening' && q.passage.split(/\s+/).length >= 110;
    if (q.image_svg) body.push(h('img', { class: 'qimg', src: svgUri(q.image_svg), alt: '문제 그림' }));
    body.push(h('h3', { class: 'stem' }, rt(q.stem)));
    if (q.kind === 'mcq') {
      const pick = (i) => { selected = i; boxes.forEach((b, j) => b.classList.toggle('sel', i === j)); next.disabled = false; };
      const boxes = q.choices.map((c, i) => h('label', { class: 'choice', onclick: () => pick(i) }, h('b', {}, 'ABCDEFGH'[i]), choiceNode(c)));
      body.push(...boxes);
      kh = (e) => { if (e.target.closest?.('input,textarea')) return; const i = 'abcdefgh'.indexOf(e.key.toLowerCase()); if (e.key.length === 1 && i >= 0 && i < boxes.length) pick(i); else if (e.key === 'Enter' && selected !== null) submit(false); };
    } else if (q.kind === 'text') {
      ans.text = h('textarea', { rows: 9, maxlength: 6000, placeholder: 'Write your answer here…' }); body.push(ans.text);
    } else {
      const st = h('p', { class: 'muted' }, '녹음 버튼을 눌러 말해 보세요.');
      const rb = h('button', { class: 'btn', onclick: guard(async () => {
        if (rec) { rec.stop(); return; }
        if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) return noRecord();
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true }); const chunks = [];
        rec = new MediaRecorder(stream); rec.ondataavailable = (e) => chunks.push(e.data);
        rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); ans.blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' }); rec = null; rb.textContent = '🎙 다시 녹음'; st.replaceChildren('녹음 완료 · ', h('audio', { controls: true, src: URL.createObjectURL(ans.blob) })); };
        rec.start(); rb.textContent = '⏹ 녹음 종료'; st.textContent = '녹음 중… (최대 75초)'; setTimeout(() => rec && rec.state === 'recording' && rec.stop(), 75000);
      }) }, '🎙 녹음 시작');
      body.push(rb, st);
    }
    const next = h('button', { class: 'btn lg', disabled: q.kind === 'mcq', onclick: () => submit(false) }, '다음 →');
    const tot = state.progress.total || state.progress.n;
    mount(h('div', { class: 'exam-shell' },
      h('div', { class: 'exam-top' },
        h('div', { class: 'exam-head' }, h('div', { class: 'sec-pill' }, sec.name, h('i', {}, `${sec.pos ?? sec.index + 1}/${sec.count ?? sec.total}`)), h('span', { class: 'muted small' }, `문항 ${state.progress.n} / ${tot}`), fsButton(), h('span', {}, '⏱ ', timer)),
        h('div', { class: 'bar' }, h('i', { style: `width:${Math.round(((state.progress.n - 1) / tot) * 100)}%` }))),
      h('div', { class: 'qcard' + (longP ? ' split' : '') }, longP ? h('div', { class: 'splitwrap' }, body[0], h('div', { class: 'qside' }, body.slice(1))) : body, h('div', { class: 'exam-foot' }, h('span', { class: 'kbd hide-touch' }, q.kind === 'mcq' ? '키보드 A–D 선택 · Enter 다음' : ''), next))));
    if (kh) { window._kh = kh; document.addEventListener('keydown', kh); } // after mount(), which clears the previous handler
    tick(); timerInt = setInterval(tick, 500);
  };
  render();
}

/* ---------- report ---------- */
// Tiered contests (Kangaroo, 성대경시) number difficulty across grade levels (3·level + tier); show the tier instead
const TIERED = { KANGAROO: [3, 4, 5], SKKU: null };
const tierOf = (d) => (d - 1) % 3;
const diffLabel = (type, d) => (bankOf(type) in TIERED ? ['쉬움', '보통', '어려움'][tierOf(d)] + (TIERED[bankOf(type)] ? ` · ${TIERED[bankOf(type)][tierOf(d)]}점` : '') : `난이도 ${d}`);
const bankOf = (t) => ({ STARR: 'STAR', STARM: 'STAR' }[t] || t);
function analytics(r, t) {
  const A = r.items.filter((i) => i.correct === 0 || i.correct === 1);
  if (!A.length) return null;
  const pct = (xs) => (xs.length ? Math.round((xs.filter((i) => i.correct === 1).length / xs.length) * 100) : null);
  const bands = t in TIERED ? ['쉬움', '보통', '어려움'].map((n, k) => [`${n}${TIERED[t] ? ` (${TIERED[t][k]}점)` : ''}`, A.filter((i) => tierOf(i.difficulty) === k)]) : [['쉬움 (난이도 1–2)', A.filter((i) => i.difficulty <= 2)], ['보통 (3)', A.filter((i) => i.difficulty === 3)], ['어려움 (4–5)', A.filter((i) => i.difficulty >= 4)]];
  const secs = Object.entries(Object.groupBy ? Object.groupBy(A, (i) => i.section) : A.reduce((m, i) => ((m[i.section] ||= []).push(i), m), {}));
  const secStats = secs.map(([k, xs]) => ({ k, n: xs.length, pct: pct(xs), sec: Math.round(xs.reduce((a, i) => a + (i.time_ms || 0), 0) / xs.length / 1000) }));
  const weak = secStats.filter((x) => x.n >= 3).sort((a, b) => a.pct - b.pct)[0];
  return h('div', { class: 'card' }, h('div', { class: 'kicker' }, 'Analysis'), h('h3', {}, '결과 분석'),
    h('div', { class: 'grid', style: 'grid-template-columns:repeat(auto-fit,minmax(260px,1fr))' },
      h('div', {}, h('b', { class: 'small' }, '난이도별 정답률'), bands.map(([l, xs]) => h('div', { style: 'margin:10px 0' }, h('div', { class: 'small muted' }, `${l} · ${xs.length ? pct(xs) + '%' : '-'} (${xs.filter((i) => i.correct === 1).length}/${xs.length})`), h('div', { class: 'bar' }, h('i', { style: `width:${pct(xs) || 0}%` }))))),
      h('div', {}, h('b', { class: 'small' }, '영역별 평균 풀이 시간'), h('table', {}, secStats.map((x) => h('tr', {}, h('td', {}, x.k), h('td', {}, x.sec < 1 ? '<1초/문항' : `${x.sec}초/문항`), h('td', {}, `${x.pct}%`)))))),
    weak ? h('p', {}, h('b', {}, '보완 포인트: '), `${weak.k} 영역의 정답률이 ${weak.pct}%로 가장 낮습니다. `, h('a', { href: `#/mistakes?exam=${t}` }, '오답노트에서 복습하기 →')) : null,
    SCORE_HELP[t] ? h('p', { class: 'small muted' }, h('b', {}, '점수 해석: '), SCORE_HELP[t]) : null);
}

async function pageReport(id) {
  if (!me) return (location.hash = '#/login');
  renderReport(await api('GET', `/attempts/${id}/report`), id);
}
async function pageShared(token) {
  let r;
  try { r = await api('GET', `/shared/${token}`); } catch (e) { return mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Link expired'), h('h2', {}, '열 수 없는 링크입니다.'), h('p', { class: 'muted' }, e.message))); }
  renderReport(r, null);
}
function integrityNote(i) {
  if (!i) return h('p', { class: 'small muted' }, '✓ 시험 중 화면 이탈·복사 기록 없음');
  const parts = [['leave', '화면 이탈'], ['copy', '복사 시도'], ['paste', '붙여넣기'], ['fullscreen_exit', '전체 화면 해제'], ['device_switch', '기기 전환']].filter(([k]) => i[k]).map(([k, l]) => `${l} ${i[k]}회`);
  return parts.length ? h('div', { class: 'notice integ' }, h('b', {}, '시험 중 기록: '), parts.join(' · '), h('p', { class: 'small muted', style: 'margin:4px 0 0' }, '다른 창으로 이동하거나 복사를 시도한 횟수입니다. 실제 시험에서는 허용되지 않는 행동입니다.')) : null;
}
const weakest = (sc) => { const e = Object.entries(sc.sections || {}).filter(([, s]) => s.total).sort((a, b) => a[1].correct / a[1].total - b[1].correct / b[1].total)[0]; return e ? e[0] : ''; };
/* ---------- 결과지 저장 · 공유: PDF download (score summary) and a 14-day read-only link via the phone's share sheet ---------- */
let html2pdfLoad = null;
const loadHtml2pdf = () => (html2pdfLoad ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/vendor/html2pdf.bundle.min.js'; s.onload = () => ok(window.html2pdf); s.onerror = () => { html2pdfLoad = null; no(new Error('PDF 도구를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')); }; document.head.append(s); }));
const downloadPdf = (r, btn) => guard(async () => {
  if (inApp) { if (confirm('카카오톡 등 앱 안 브라우저에서는 파일 저장이 되지 않습니다.\n기본 브라우저(크롬·사파리)로 열어서 저장할까요?')) openExternal(); return; }
  const sheet = document.getElementById('report-sheet'); if (!sheet) return;
  const label = btn.textContent; btn.disabled = true; btn.textContent = 'PDF 만드는 중…';
  const foot = h('p', { class: 'small muted', style: 'margin-top:14px' }, `${cfg.site || 'MockTest Lab'} · ${location.host} · ${new Date().toLocaleDateString('ko-KR')} 발급`);
  try {
    const html2pdf = await loadHtml2pdf();
    const parts = [...sheet.querySelectorAll(':scope > .pdf-part')].filter((x) => x.childElementCount); parts[parts.length - 1].append(foot);
    window.scrollTo(0, 0);
    const d = new Date(r.attempt.finished_at || Date.now()), name = `MockTest_${r.attempt.exam_type}_${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; // ASCII: some browsers drop non-Latin download names
    const opt = {
      margin: [10, 8, 12, 8], filename: `${name}.pdf`, image: { type: 'jpeg', quality: 0.95 }, pagebreak: { mode: ['avoid-all'] },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
      html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: 0, backgroundColor: '#ffffff',
        ignoreElements: (el) => el.classList?.contains('noprint'),
        onclone: (doc) => { // always the light theme, a print-friendly width, and SVG colors resolved (var() does not survive rasterizing)
          doc.documentElement.classList.add('pdf-light');
          doc.head.append(Object.assign(doc.createElement('style'), { textContent: '*,*::before,*::after{animation:none!important;transition:none!important}' })); // the page fade-in would restart at opacity 0
          doc.querySelectorAll('svg *').forEach((el) => { const cs = doc.defaultView.getComputedStyle(el); for (const k of ['stroke', 'fill']) if ((el.getAttribute(k) || '').startsWith('var(')) el.setAttribute(k, cs[k]); });
        } },
    };
    let w = html2pdf().set(opt).from(parts[0]).toPdf(); // each part starts on a new page
    for (const part of parts.slice(1)) w = w.get('pdf').then((pdf) => pdf.addPage()).from(part).toContainer().toCanvas().toPdf();
    await w.save();
    toast('PDF를 저장했습니다.');
  } finally { foot.remove(); btn.disabled = false; btn.textContent = label; }
});
function shareBox(r, id) {
  let url = null; // one link per visit; a second tap reuses it
  const out = h('div', { class: 'small' });
  const show = (s) => out.replaceChildren(h('div', { class: 'share-url' }, h('input', { value: s.url, readonly: true, onclick: (e) => e.target.select() }), h('button', { class: 'btn sm alt', onclick: () => copyText(s.url) }, '복사')), h('p', { class: 'muted' }, `${date(s.expiresAt)}까지 열람 가능 · 로그인 없이 보는 읽기 전용 리포트 (이메일은 표시되지 않음)`));
  const link = async () => { if (!url) { const s = await api('POST', `/attempts/${id}/share`); url = s.url; show(s); stop.hidden = false; } return url; };
  const title = `${r.student?.name || ''} · ${r.attempt.title} 결과`;
  const share = guard(async () => {
    const u = await link();
    if (navigator.share) {
      try { await navigator.share({ title, text: `${title} — 문항별 해설까지 볼 수 있어요 (로그인 없이 14일간)`, url: u }); return; }
      catch (e) { if (e.name === 'AbortError') return; if (e.name === 'NotAllowedError') return toast('링크가 만들어졌습니다. 공유하기를 한 번 더 눌러 주세요.'); }
    }
    copyText(u);
  });
  const copy = guard(async () => copyText(await link()));
  const stop = h('button', { class: 'btn sm alt', hidden: !r.shareCount, onclick: guard(async () => { if (!confirm('이 리포트의 공유 링크를 모두 중지할까요?')) return; await api('DELETE', `/attempts/${id}/share`); stop.hidden = true; url = null; out.replaceChildren(h('p', { class: 'muted' }, '공유가 중지되었습니다. 이전 링크는 더 이상 열리지 않습니다.')); }) }, `공유 중지${r.shareCount ? ` (${r.shareCount})` : ''}`);
  const pdf = h('button', { class: 'btn sm' }, 'PDF 다운로드'); pdf.onclick = downloadPdf(r, pdf);
  return h('div', { class: 'card noprint share' }, h('div', { class: 'kicker' }, 'Save · Share'), h('h3', {}, '결과지 저장 · 공유'),
    h('p', { class: 'muted small' }, 'PDF로 저장하거나, 링크를 카카오톡·문자로 보내세요. 링크를 받은 학부모·선생님은 로그인 없이 문항별 해설까지 14일간 볼 수 있습니다.'),
    h('div', { class: 'row' }, pdf, h('button', { class: 'btn sm', onclick: share }, '공유하기'), h('button', { class: 'btn sm alt', onclick: copy }, '링크 복사'), stop), out);
}
function renderReport(r, id) {
  const sc = r.score, t = r.attempt.exam_type;
  const ns = 'http://www.w3.org/2000/svg', C = 2 * Math.PI * 54;
  const ring = (pct, big, small, color) => {
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 128 128'); svg.setAttribute('width', '128'); svg.setAttribute('height', '128');
    for (const [stroke, off] of [['var(--rule-2)', 0], [color, C * (1 - Math.max(0.02, pct) / 100)]]) {
      const c = document.createElementNS(ns, 'circle'); for (const [k, v] of Object.entries({ cx: 64, cy: 64, r: 54, fill: 'none', stroke, 'stroke-width': 10, 'stroke-linecap': 'butt', 'stroke-dasharray': C, 'stroke-dashoffset': off })) c.setAttribute(k, v); svg.append(c);
    }
    return h('div', { class: 'ring' }, svg, h('div', { class: 'c' }, h('b', {}, big), h('span', {}, small)));
  };
  const accent = { MAP: 'var(--map)', CAT4: 'var(--cat4)', WIDA: 'var(--wida)', SCAT: 'var(--scat)', SSAT: 'var(--ssat)', ISEE: 'var(--isee)', COGAT: 'var(--cogat)', SAT: 'var(--sat)', TOEFLJ: 'var(--toeflj)', TOEICB: 'var(--toeicb)', TOSEL: 'var(--tosel)', KHIST: 'var(--khist)', AMC8: 'var(--amc)', AMC10: 'var(--amc)', KANGAROO: 'var(--kangaroo)', SKKU: 'var(--skku)', NNAT: 'var(--nnat)', OLSAT: 'var(--olsat)', STAR: 'var(--star)', STARR: 'var(--star)', STARM: 'var(--star)', IREADY: 'var(--iready)', HSPT: 'var(--hspt)', ACT: 'var(--act)', AP_CALCAB: 'var(--ap-math)', AP_PRECALC: 'var(--ap-math)', AP_STAT: 'var(--ap-stat)', AP_BIO: 'var(--ap-sci)', AP_CHEM: 'var(--ap-sci)', AP_PSYCH: 'var(--ap-soc)', AP_CYBER: 'var(--ap-cyber)' }[t];
  // Each section arrives formatted the way the real test reports it (main value, sub line, optional chip).
  const cards = Object.entries(sc.sections).map(([key, s]) => h('div', { class: 'ring-card' }, h('div', { class: 'muted small' }, s.name),
    ring(s.ring ?? s.pct ?? 0, s.main ?? '–', '', accent),
    h('div', { class: 'small', style: 'min-height:2.6em' }, s.sub || ''),
    s.total ? h('div', { class: 'small muted' }, `${s.correct}/${s.total} 정답${s.omitted ? ` · 무응답 ${s.omitted}` : ''}`) : null,
    s.chip ? h('span', { class: 'badge' }, s.chip) : null,
    r.compare?.sections?.[key] ? h('div', { class: 'peer' }, `같은 레벨 ${r.compare.sections[key].n}명 중 `, h('b', {}, `상위 ${Math.max(1, 100 - r.compare.sections[key].pct)}%`)) : null));
  const head = sc.headline || { label: '종합', value: sc.overall ?? '–' };
  const items = r.items.map((it, i) => h('div', { class: 'card ' + (it.correct === 1 ? 'good' : it.correct === 0 ? 'wrong' : '') },
    h('div', { class: 'small muted' }, `#${i + 1} · ${it.section} · ${diffLabel(t, it.difficulty)}`),
    it.passage ? h('div', { class: 'passage' }, rt(it.passage)) : null,
    it.image_svg ? h('img', { class: 'qimg', src: svgUri(it.image_svg), alt: '' }) : null, h('b', {}, rt(it.stem)),
    it.kind === 'num' ? h('div', {}, h('p', {}, h('span', { class: 'badge ' + (it.correct ? 'ok' : 'bad') }, '내 답'), ' ', it.text || '(무응답)', '  ', h('span', { class: 'badge ok' }, '정답'), ' ', (it.choices || []).join(' 또는 ')), it.explanation ? h('p', { class: 'small muted' }, `해설: ${it.explanation}`) : null) :
    it.kind === 'mcq' ? h('div', {}, it.choices.map((c, j) => h('div', { class: 'choice' + (j === it.answer ? ' right' : j === it.choice ? ' miss' : '') }, h('b', {}, 'ABCDEFGH'[j]), choiceNode(c), j === it.choice ? h('span', { class: 'badge ' + (j === it.answer ? 'ok' : 'bad') }, '내 답') : null, j === it.answer ? h('span', { class: 'badge ok' }, '정답') : null)), it.explanation ? h('p', { class: 'small muted' }, `해설: ${it.explanation}`) : null)
      : h('div', {}, it.text ? h('div', { class: 'passage' }, it.text) : h('p', { class: 'muted' }, '(녹음 응답)'), h('p', {}, it.manual_score ? `${it.graded_by === 'ai' ? 'AI 채점' : it.graded_by === 'ai+teacher' ? '채점 (AI·선생님 확인)' : '선생님 채점'}: ${it.manual_score}/6` : '채점 대기 중', it.feedback ? ` · ${it.feedback}` : ''))));
  mount(h('div', { id: 'report-sheet' }, // what the PDF contains: the score summary (the full review is in the share link); one .pdf-part per PDF page
    h('div', { class: 'pdf-part' }, h('div', { class: 'score-hero' },
      h('div', {}, h('div', { class: 'muted small' }, `${r.student.name} · ${date(r.attempt.finished_at)}${r.attempt.level?.name && r.attempt.level.key !== 'all' ? ' · ' + r.attempt.level.name : ''}`), h('h2', {}, `${r.attempt.title} 결과`),
        sc.pendingManual ? h('span', { class: 'badge warn' }, t === 'WIDA' ? '쓰기/말하기 채점 후 종합 레벨이 표시됩니다' : '에세이/라이팅은 교사 채점 후 표시됩니다 (점수에는 포함되지 않음)') : null,
        r.shared ? h('span', { class: 'badge' }, '공유된 리포트 · 읽기 전용') : null,
        h('p', { class: 'muted small noprint' }, (() => { const b = h('button', { class: 'btn sm alt' }, 'PDF 다운로드'); b.onclick = downloadPdf(r, b); return b; })())),
      h('div', { class: 'hero-score' }, h('div', { class: 'muted small' }, head.label), h('div', { class: 'total' + (String(head.value).length > 6 ? ' long' : '') }, head.value ?? '–'))),
    h('div', { class: 'rings' }, cards),
    (sc.extras || []).length ? h('div', { class: 'extras' }, sc.extras.map((x) => h('div', {}, h('div', { class: 'kicker' }, x.label), h('b', {}, x.value)))) : null,
    h('div', { class: 'small muted', style: 'margin:10px 0 18px' }, (sc.notes || ['※ 모의고사 결과는 공식 점수가 아닌 추정치이며 학습 참고용입니다.']).map((n) => h('p', { style: 'margin:3px 0' }, '※ ' + n))),
    integrityNote(r.integrity),
    r.compare && r.compare.n < 10 ? h('p', { class: 'small muted' }, `※ 같은 시험·레벨 응시자가 10명 이상 모이면 또래 비교(상위 %)가 표시됩니다. (현재 ${r.compare.n}명)`) : r.compare ? h('p', { class: 'small muted' }, '※ 또래 비교는 이 사이트 응시자 기준이며 공식 규준이 아닙니다.') : null,
    ), h('div', { class: 'pdf-part' }, analytics(r, t))),
    !r.shared && id ? h('p', { class: 'noprint' }, h('a', { class: 'btn sm alt', href: `#/practice?exam=${t}&section=${weakest(sc)}` }, '약한 영역 연습하기 →')) : null,
    id && !r.shared && (r.student?.email === me?.email || r.student?.email?.endsWith('@family.invalid')) ? shareBox(r, id) : null,
    h('h3', {}, '문항별 리뷰'), items);
}

/* ---------- admin ---------- */
const ADMIN_TABS = [['stats', '대시보드'], ['users', '회원'], ['orders', '주문'], ['products', '상품'], ['coupons', '쿠폰'], ['gifts', '선물코드'], ['support', '문의'], ['questions', '문제'], ['grading', '채점'], ['payments', '결제설정'], ['listening', '리스닝 음원'], ['logs', '기록'], ['security', '보안']];
async function pageAdmin(tab = 'stats') {
  if (!me || me.role !== 'admin') return (location.hash = '#/');
  const body = h('div', {});
  mount(h('h2', {}, '관리자'), h('div', { class: 'tabs' }, ADMIN_TABS.map(([k, l]) => h('button', { class: k === tab ? 'on' : '', onclick: () => (location.hash = `#/admin/${k}`) }, l))), body);
  document.querySelector('.tabs .on')?.scrollIntoView({ inline: 'center', block: 'nearest' }); // phones: keep the current tab visible
  window.scrollTo(0, 0);
  await ({ stats: adminStats, users: adminUsers, orders: adminOrders, products: adminProducts, questions: adminQuestions, grading: adminGrading, payments: adminPayments, listening: adminListening, coupons: adminCoupons, security: adminSecurity, logs: adminLogs, gifts: adminGifts, support: adminSupport }[tab] || adminStats)(body);
}
/* 리스닝 음원: download the scripts, record them (any TTS/voice tool), upload files named by code. Missing ones use TTS. */
const LISTEN_GUIDE = `MockTest Lab — listening scripts
Make one audio file per block below and name it exactly with the block's code, e.g. wida-1a2b3c4d.mp3
- Natural American English, calm and clear, slightly slower than normal (children's test).
- Do NOT read the speaker labels aloud (Woman:, Man:, Teacher:, Boy:, Girl:, Announcer: ...). Use a different voice for each
  speaker in a dialogue: a female voice for Woman/Girl/Mom/female names, a male voice for Man/Boy/Dad/male names.
- Leave a short pause between speakers. No music or sound effects.
- mp3, mono, 64 kbps is plenty; each file must be under 1.4 MB.
Upload: 관리자 → 리스닝 음원 → 음원 파일 올리기 (several files at once is fine).
`;
async function adminListening(b) {
  const d = await api('GET', '/admin/listening');
  const ps = d.passages, qp = new URLSearchParams(location.hash.split('?')[1] || '');
  const ex = qp.get('exam') || 'all', st = qp.get('show') || 'all';
  const nav = (k, v) => { qp.set(k, v); history.replaceState(null, '', '#/admin/listening?' + qp); pageAdmin('listening'); };
  const exams = [...new Set(ps.map((p) => p.exam))];
  const shown = ps.filter((p) => (ex === 'all' || p.exam === ex) && (st === 'all' || (st === 'missing' ? !p.audio : !!p.audio)));
  const download = () => {
    const pick = shown.length ? shown : ps;
    const txt = LISTEN_GUIDE + pick.map((p) => `\n==================== ${p.key} ====================\n[${p.exam} · difficulty ${p.difficulty} · ${p.questions} question(s)]\n\n${p.script}\n`).join('');
    const a = h('a', { href: URL.createObjectURL(new Blob([txt], { type: 'text/plain;charset=utf-8' })), download: `listening-scripts-${ex}-${st}.txt` }); document.body.append(a); a.click(); a.remove();
  };
  const log = h('div', { class: 'small' });
  const upload = async (files) => {
    let ok = 0; log.replaceChildren();
    for (const f of files) {
      const key = f.name.replace(/\.[a-z0-9]+$/i, '').trim().toLowerCase();
      const line = h('div', {}, `${f.name} … 올리는 중`); log.append(line);
      try {
        const r = await fetch(`/api/admin/listening/${encodeURIComponent(key)}`, { method: 'PUT', headers: { 'content-type': f.type || 'audio/mpeg' }, body: f });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || r.status);
        ok++; line.textContent = `✓ ${f.name} (${(f.size / 1e6).toFixed(2)}MB)`;
      } catch (e) { line.textContent = `✗ ${f.name}: ${e.message}`; line.style.color = 'var(--bad, #b31942)'; }
    }
    toast(`${ok}/${files.length}개 올림`); if (ok) setTimeout(() => pageAdmin('listening'), 1200);
  };
  const picker = h('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.wav', multiple: true, hidden: true, onchange: (e) => upload([...e.target.files]) });
  const count = (e) => { const l = ps.filter((p) => p.exam === e); return `${e} ${l.filter((p) => p.audio).length}/${l.length}`; };
  b.append(h('div', { class: 'card' },
    h('h3', {}, '리스닝 음원'),
    h('p', { class: 'small muted' }, '음원이 없는 지문은 브라우저가 스크립트를 읽어 줍니다(TTS). 카카오톡 등 앱 안 브라우저는 TTS가 안 되므로 음원을 올려 두면 어디서나 들을 수 있습니다.'),
    h('ol', { class: 'small' }, h('li', {}, '스크립트 내려받기 → 각 블록을 음성으로 만들기 (화자 이름표는 읽지 않기, 화자마다 다른 목소리)'), h('li', {}, '파일 이름을 블록의 코드로 저장 (예: wida-1a2b3c4d.mp3, 1.4MB 이하)'), h('li', {}, '음원 파일 올리기 — 여러 개를 한 번에 골라도 됩니다')),
    h('p', {}, h('b', {}, '등록 현황: '), exams.map(count).join(' · ')),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: download }, '스크립트 내려받기 (지금 보이는 목록)'), h('button', { class: 'btn alt', onclick: () => picker.click() }, '음원 파일 올리기'), picker),
    log,
    d.orphans.length ? h('p', { class: 'small muted' }, `스크립트가 바뀌어 쓰이지 않는 음원 ${d.orphans.length}개: ${d.orphans.join(', ')}`) : null));
  b.append(h('div', { class: 'row', style: 'margin:12px 0' },
    [['all', '전체'], ...exams.map((e) => [e, e])].map(([k, l]) => h('button', { class: 'btn sm ' + (k === ex ? '' : 'alt'), onclick: () => nav('exam', k) }, l)),
    [['all', '모두'], ['missing', '음원 없음'], ['done', '음원 있음']].map(([k, l]) => h('button', { class: 'btn sm ' + (k === st ? '' : 'alt'), onclick: () => nav('show', k) }, l))));
  b.append(...shown.map((p) => {
    const one = h('input', { type: 'file', accept: 'audio/*,.mp3,.m4a,.wav', hidden: true, onchange: (e) => { const f = e.target.files[0]; if (f) upload([new File([f], p.key + '.' + (f.name.split('.').pop() || 'mp3'), { type: f.type })]); } });
    return h('div', { class: 'card' },
      h('div', { class: 'row', style: 'justify-content:space-between;align-items:center;flex-wrap:wrap' },
        h('div', { style: 'flex:1;min-width:0' }, h('b', {}, p.key), h('span', { class: 'small muted' }, ` · ${p.exam} · 난이도 ${p.difficulty} · ${p.questions}문항${p.sample ? ' · 무료샘플' : ''}`)),
        h('span', { class: 'badge' }, p.audio ? (p.audio.bundled ? '음원 있음 (기본 탑재)' : '음원 있음') : 'TTS')),
      h('details', {}, h('summary', { class: 'small' }, '스크립트'), h('div', { class: 'passage small', style: 'white-space:pre-line' }, p.script)),
      h('div', { class: 'row', style: 'align-items:center;margin-top:8px' },
        p.audio ? h('audio', { controls: true, preload: 'none', src: p.audio.url }) : null,
        h('button', { class: 'btn sm alt', onclick: () => one.click() }, p.audio ? '바꾸기' : '이 지문 음원 올리기'), one,
        p.audio && !p.audio.bundled ? h('button', { class: 'btn sm alt', onclick: guard(async () => { if (!confirm('이 음원을 지울까요? 지우면 TTS로 돌아갑니다.')) return; await api('DELETE', `/admin/listening/${p.key}`); pageAdmin('listening'); }) }, '삭제') : null));
  }));
}
async function adminStats(b) {
  const s = await api('GET', '/admin/stats');
  const nt = h('textarea', { rows: 2, maxlength: 300, placeholder: '예: 추석 연휴(9/16–18) 고객센터 휴무 · 비워 두면 공지가 내려갑니다.' }); nt.value = cfg.notice || '';
  if (!me.twofa) b.append(h('div', { class: 'notice' }, h('b', {}, '관리자 계정에 2단계 인증이 꺼져 있습니다.'), h('p', { class: 'small' }, '비밀번호만으로 관리자 권한을 얻을 수 없도록 인증 앱 코드를 추가하세요.'), h('a', { class: 'btn sm', href: '#/me?secure=1' }, '지금 켜기 →')));
  b.append(h('div', { class: 'card' }, h('h3', {}, '사이트 공지 배너'), nt, h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: guard(async () => { await api('POST', '/admin/notice', { text: nt.value }); cfg.notice = nt.value.trim() || null; showNotice(); toast('공지가 저장되었습니다.'); }) }, '저장'))));
  const pop = (await api('GET', '/admin/popup')).popup;
  const pOn = h('input', { type: 'checkbox', style: 'width:auto', checked: !!pop.on }), pT = h('input', { maxlength: 60, value: pop.title || '', placeholder: '제목' }), pB = h('textarea', { rows: 4, maxlength: 600, placeholder: '내용 (줄바꿈 그대로 표시)' }); pB.value = pop.body || '';
  b.append(h('div', { class: 'card' }, h('h3', {}, '홍보 팝업'), h('p', { class: 'small muted' }, `홈·레테 첫 화면에 하루 한 번 뜹니다 (방문자가 "오늘 하루 보지 않기" 가능).${pop.default ? ' 지금은 기본 문구이며, 입금 계좌를 저장해야 표시됩니다.' : ''}`),
    h('label', { class: 'giftchk' }, pOn, ' 팝업 켜기'), pT, pB,
    h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: guard(async () => { const r = await api('POST', '/admin/popup', { on: pOn.checked, title: pT.value, body: pB.value }); cfg.popup = r.popup.on ? r.popup : null; toast('팝업이 저장되었습니다.'); }) }, '저장'),
      h('button', { class: 'btn sm alt', onclick: () => { const keep = cfg.popup; cfg.popup = { title: pT.value, body: pB.value }; try { Object.keys(localStorage).filter((k) => k.startsWith('popup-hidden:')).forEach((k) => localStorage.removeItem(k)); } catch {} showPopup(); cfg.popup = keep; } }, '미리보기'),
      h('button', { class: 'btn sm alt', onclick: guard(async () => { await api('POST', '/admin/popup', { reset: true }); toast('기본 문구로 되돌렸습니다.'); pageAdmin('stats'); }) }, '기본 문구로 되돌리기'))));
  const charts = h('div', { class: 'charts' });
  api('GET', '/admin/stats/series').then((x) => charts.replaceChildren(...dashCharts(x))).catch(() => {});
  b.append(h('div', { class: 'stats' }, [['회원', s.users], ['결제 주문', s.paidOrders], ['응시', s.attempts], ['채점 대기', s.pendingGrading], ['환불 요청', s.pendingRefunds], ['입금 대기', s.awaitingDeposit ?? 0], ['활성 문제', s.questions], ...s.revenue.map((r) => [`매출 ${r.currency}`, money(r.s, r.currency)])].map(([l, v]) => h('div', { class: 'stat' }, h('div', { class: 'muted small' }, l), h('b', {}, v)))));
  b.append(charts);
}
function dashCharts(x) {
  const days = [...Array(30)].map((_, i) => new Date(Date.now() - (29 - i) * 86400000 + 9 * 3600000).toISOString().slice(0, 10));
  const series = (rows, key = 'n') => days.map((d) => +(rows.find((r) => r.d === d)?.[key] || 0));
  const ns = 'http://www.w3.org/2000/svg';
  const bars = (title, vals, fmt) => {
    const max = Math.max(1, ...vals), W = 300, H = 90, bw = W / vals.length;
    const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'bars'); svg.setAttribute('preserveAspectRatio', 'none');
    vals.forEach((v, i) => { const r = document.createElementNS(ns, 'rect'); const hh = (v / max) * (H - 4); r.setAttribute('x', i * bw + 1); r.setAttribute('y', H - hh); r.setAttribute('width', bw - 2); r.setAttribute('height', Math.max(hh, v ? 1 : 0)); const tt = document.createElementNS(ns, 'title'); tt.textContent = `${days[i]}: ${fmt(v)}`; r.append(tt); svg.append(r); });
    return h('div', { class: 'chart card' }, h('div', { class: 'kicker' }, title), h('b', {}, fmt(vals.reduce((a, c) => a + c, 0))), h('span', { class: 'small muted' }, ' · 최근 30일'), svg);
  };
  const f = x.funnel || {};
  const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '-');
  return [
    bars('매출 (원)', series(x.revenue, 'krw'), (v) => v.toLocaleString() + '원'),
    bars('결제 건수', series(x.revenue), (v) => v + '건'),
    bars('가입', series(x.signups), (v) => v + '명'),
    bars('응시', series(x.attempts), (v) => v + '회'),
    h('div', { class: 'chart card' }, h('div', { class: 'kicker' }, '전환'), h('table', {}, [['가입', f.users], ['이메일 인증', `${f.verified} (${pct(f.verified, f.users)})`], ['구매 회원', `${f.buyers} (${pct(f.buyers, f.users)})`], ['재구매 회원', `${f.repeat} (${pct(f.repeat, f.buyers)})`]].map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, v ?? 0))))),
    h('div', { class: 'chart card' }, h('div', { class: 'kicker' }, '시험별 매출 (30일)'), x.byExam.length ? h('table', {}, x.byExam.map((e) => h('tr', {}, h('td', {}, e.exam_type), h('td', {}, `${e.n}건`), h('td', {}, money(e.krw || 0, 'KRW'))))) : h('p', { class: 'small muted' }, '아직 매출이 없습니다.')),
  ];
}
async function adminGifts(b) {
  const [{ codes }, { products }] = await Promise.all([api('GET', '/admin/gift-codes'), api('GET', '/admin/products')]);
  const out = h('div', {});
  const f = h('form', { class: 'row', onsubmit: guard(async (e) => { e.preventDefault(); const r = await api('POST', '/admin/gift-codes', { productId: f.p.value, count: +f.n.value, note: f.m.value, expires_at: f.x.value ? Date.parse(f.x.value + 'T23:59:59') : null });
    out.replaceChildren(h('p', {}, `${r.codes.length}개 발급:`), h('textarea', { rows: Math.min(10, r.codes.length + 1), readonly: true }, r.codes.join('\n')), h('button', { type: 'button', class: 'btn sm alt', onclick: () => copyText(r.codes.join('\n')) }, '전체 복사')); }) },
    h('select', { name: 'p' }, products.filter((p) => p.id !== 'p-test').map((p) => h('option', { value: p.id }, p.title))), h('input', { name: 'n', type: 'number', min: 1, max: 200, value: 1, style: 'width:90px' }),
    h('input', { name: 'm', class: 'grow', placeholder: '메모 (예: 11월 설명회 경품)' }), h('input', { name: 'x', type: 'date', title: '만료일(선택)' }), h('button', { class: 'btn sm' }, '코드 발급'));
  b.append(h('div', { class: 'card' }, h('h3', {}, '선물 코드 발급'), h('p', { class: 'muted small' }, '이벤트·제휴·경품용 코드입니다. 회원이 내 시험 → 선물 코드 등록에 입력하면 이용권이 지급됩니다. 고객이 “선물하기”로 결제한 코드도 아래 목록에 함께 표시됩니다.'), f, out),
    h('div', { class: 'card' }, h('h3', {}, '코드 목록'), h('table', {}, h('tr', {}, ['코드', '상품', '출처', '상태', '메모', ''].map((x) => h('th', {}, x))), codes.map((g) => h('tr', {}, h('td', { class: 'mono' }, g.code), h('td', { class: 'small' }, g.title), h('td', { class: 'small' }, g.order_id ? '고객 선물 구매' : '관리자 발급'),
      h('td', {}, g.revoked ? h('span', { class: 'badge bad' }, '취소') : g.redeemed_at ? h('span', { class: 'badge ok' }, `사용 · ${g.redeemed_email || ''}`) : h('span', { class: 'badge' }, '미사용')), h('td', { class: 'small muted' }, g.note || ''),
      h('td', {}, !g.redeemed_at && !g.revoked && !g.order_id ? h('button', { class: 'btn sm alt', onclick: guard(async () => { if (!confirm('이 코드를 취소할까요?')) return; await api('POST', `/admin/gift-codes/${g.code}/revoke`); pageAdmin('gifts'); }) }, '취소') : null))))));
}
async function adminSupport(b) {
  const st = new URLSearchParams(location.hash.split('?')[1] || '').get('status') || 'open';
  const { tickets } = await api('GET', `/admin/support?status=${st}`);
  const open = guard(async (t) => {
    const d = await api('GET', `/admin/support/${t.id}`);
    const close = () => m.remove();
    const f = h('form', { onsubmit: guard(async (e) => { e.preventDefault(); await api('POST', `/admin/support/${t.id}/reply`, { body: f.b.value }); close(); toast('답변을 등록하고 메일로 알렸습니다.'); pageAdmin('support'); }) }, h('textarea', { name: 'b', rows: 5, required: true, placeholder: '답변' }), h('div', { class: 'row' }, h('button', { class: 'btn sm' }, '답변 보내기'), h('button', { type: 'button', class: 'btn sm alt', onclick: guard(async () => { await api('POST', `/admin/support/${t.id}/close`); close(); pageAdmin('support'); }) }, '종료'), h('button', { type: 'button', class: 'btn sm alt', onclick: close }, '닫기')));
    const m = h('div', { class: 'modal', onclick: (e) => e.target === m && close() }, h('div', { class: 'card', style: 'max-width:640px;max-height:90vh;overflow:auto' }, h('h3', {}, d.ticket.subject), h('p', { class: 'small muted' }, `${d.ticket.name} (${d.ticket.email}) · ${d.ticket.category} · ${date(d.ticket.created_at)}`), h('p', { class: 'row small' }, d.ticket.guest ? h('span', { class: 'badge warn' }, '비회원') : h('span', { class: 'badge' }, '회원'), d.ticket.ref ? h('span', { class: 'muted' }, `참고: ${d.ticket.ref}`) : null,
        h('a', { class: 'btn sm alt', href: `mailto:${encodeURIComponent(d.ticket.email)}?subject=${encodeURIComponent('Re: ' + d.ticket.subject + ' [' + d.ticket.id.slice(0, 8).toUpperCase() + ']')}` }, '메일로 답장'),
        h('button', { class: 'btn sm alt', type: 'button', onclick: guard(async () => { await api('POST', `/admin/support/${t.id}/answered`, {}); close(); toast('답변 완료로 표시했습니다.'); pageAdmin('support'); }) }, '메일로 답했음')),
      d.messages.map((x) => h('div', { class: 'msg ' + (x.staff ? 'staff' : '') }, h('div', { class: 'small muted' }, x.staff ? '운영팀' : (d.ticket.guest ? '고객(비회원)' : '회원'), ' · ', date(x.created_at)), h('div', { class: 'msgbody' }, x.body))), f));
    document.body.append(m);
  });
  b.append(h('div', { class: 'row', style: 'margin-bottom:12px' }, [['open', '답변 대기'], ['answered', '답변 완료'], ['closed', '종료'], ['all', '전체']].map(([k, l]) => h('a', { class: 'btn sm ' + (k === st ? '' : 'alt'), href: `#/admin/support?status=${k}` }, l))),
    tickets.length ? h('table', {}, tickets.map((t) => h('tr', {}, h('td', {}, h('a', { href: 'javascript:void 0', onclick: () => open(t) }, t.subject)), h('td', { class: 'small' }, `${t.name} · ${t.email}`), h('td', { class: 'small muted' }, t.category), h('td', {}, supportBadge(t.status)), h('td', { class: 'small' }, date(t.updated_at))))) : h('p', { class: 'muted' }, '문의가 없습니다.'));
}
async function adminCoupons(b) {
  const { coupons } = await api('GET', '/admin/coupons');
  const f = h('form', { class: 'grid2', onsubmit: guard(async (e) => {
    e.preventDefault(); const d = Object.fromEntries(new FormData(f));
    await api('POST', '/admin/coupons', { code: d.code, kind: d.kind, value: +d.value, exam_type: d.exam_type || null, max_uses: d.max_uses ? +d.max_uses : null, expires_at: d.expires ? Date.parse(d.expires + 'T23:59:59') : null, note: d.note });
    toast('저장되었습니다.'); pageAdmin('coupons');
  }) },
    field('코드 (영문 대문자·숫자)', h('input', { name: 'code', required: true, pattern: '[A-Za-z0-9_-]{4,32}', placeholder: 'SPRING15', style: 'text-transform:uppercase' })),
    field('할인 방식', h('select', { name: 'kind' }, h('option', { value: 'percent' }, '정률 (%)'), h('option', { value: 'amount' }, '정액 (원)'))),
    field('할인 값', h('input', { name: 'value', type: 'number', required: true, min: 1, placeholder: '15 또는 5000' })),
    field('적용 시험', h('select', { name: 'exam_type' }, h('option', { value: '' }, '전체'), Object.keys(EXAM_META).map((x) => h('option', { value: x }, x)))),
    field('사용 횟수 제한 (빈칸 = 무제한)', h('input', { name: 'max_uses', type: 'number', min: 1 })),
    field('만료일 (선택)', h('input', { name: 'expires', type: 'date' })),
    field('메모', h('input', { name: 'note', maxlength: 100 })),
    h('div', { style: 'align-self:end' }, h('button', { class: 'btn' }, '쿠폰 만들기 / 수정')));
  b.append(h('div', { class: 'card' }, h('h3', {}, '쿠폰 만들기'), h('p', { class: 'muted small' }, '할인은 최대 90%이며, 결제 금액은 1,000원(USD 1.00) 아래로 내려가지 않습니다. 같은 코드로 다시 저장하면 수정됩니다.'), f),
    h('div', { class: 'card' }, h('h3', {}, '쿠폰 목록'), coupons.length ? h('table', {}, h('tr', {}, ['코드', '할인', '시험', '사용', '만료', '메모', ''].map((x) => h('th', {}, x))), coupons.map((c) => h('tr', {},
      h('td', { class: 'mono' }, c.code), h('td', {}, c.kind === 'percent' ? `${c.value}%` : money(c.value, 'KRW')), h('td', {}, c.exam_type || '전체'), h('td', {}, `${c.used}${c.max_uses ? ' / ' + c.max_uses : ''}`), h('td', {}, c.expires_at ? date(c.expires_at) : '-'), h('td', { class: 'small' }, c.note || ''),
      h('td', {}, h('button', { class: 'btn sm ' + (c.active ? 'alt' : ''), onclick: guard(async () => { await api('POST', `/admin/coupons/${encodeURIComponent(c.code)}/toggle`); pageAdmin('coupons'); }) }, c.active ? '중지' : '다시 사용')))))
      : h('p', { class: 'muted' }, '아직 쿠폰이 없습니다.')));
}
async function adminLogs(b) {
  const f = h('form', { class: 'logfilter' },
    h('input', { name: 'q', placeholder: '이메일 · IP · 주문/응시 ID · 내용 검색', class: 'grow' }),
    h('select', { name: 'cat' }, [['', '전체 활동'], ['account', '로그인·계정'], ['exam', '시험·리포트'], ['pay', '결제·환불'], ['admin', '관리자 작업']].map(([v, l]) => h('option', { value: v }, l))),
    h('input', { name: 'from', type: 'date', 'aria-label': '시작일' }), h('input', { name: 'to', type: 'date', 'aria-label': '종료일' }),
    h('button', { class: 'btn sm' }, '검색'));
  const list = h('div', {}), info = h('p', { class: 'small muted' }), more = h('button', { class: 'btn sm alt', hidden: true }, '더 보기');
  const csv = h('a', { class: 'btn sm alt' }, 'CSV 다운로드');
  let before = null, rows = [];
  const params = () => { const d = Object.fromEntries(new FormData(f)); return new URLSearchParams(Object.fromEntries(Object.entries(d).filter(([, v]) => v))); };
  const load = guard(async (reset) => {
    const qs = params(); if (!reset && before) qs.set('before', before);
    const r = await api('GET', '/admin/logs?' + qs);
    rows = reset ? r.events : rows.concat(r.events); before = rows.length ? rows[rows.length - 1].at : null;
    list.replaceChildren(rows.length ? logRows(rows) : h('p', { class: 'muted' }, '조건에 맞는 기록이 없습니다.'));
    info.textContent = `전체 ${r.total.toLocaleString()}건 중 ${rows.length.toLocaleString()}건 표시`; more.hidden = !r.more;
    csv.href = '/api/admin/logs.csv?' + params();
  });
  f.addEventListener('submit', (e) => { e.preventDefault(); load(true); });
  more.addEventListener('click', () => load(false));
  b.append(h('div', { class: 'card' }, h('div', { class: 'kicker' }, 'Records'), h('h3', {}, '활동 기록'),
    h('p', { class: 'muted small' }, '가입·로그인(실패 포함)·시험 시작/제출/종료·결제/실패/환불·리포트 공유와 열람·관리자의 모든 변경이 시간순으로 남습니다. 기록은 수정·삭제할 수 없게 데이터베이스에서 잠겨 있습니다.'),
    f, h('div', { class: 'row', style: 'justify-content:space-between;margin:10px 0' }, info, csv), list, h('p', {}, more)));
  await load(true);
}
async function adminSecurity(b) {
  const s = await api('GET', '/admin/security');
  const chk = (ok, label, fix) => h('tr', {}, h('td', {}, h('span', { class: 'badge ' + (ok ? 'ok' : 'warn') }, ok ? '정상' : '확인 필요')), h('td', {}, label), h('td', { class: 'small muted' }, ok ? '' : fix));
  b.append(
    h('div', { class: 'card' }, h('h3', {}, '보안 점검'), h('table', {},
      chk(s.checks.adminsWithout2fa === 0, '모든 관리자 2단계 인증', `${s.checks.adminsWithout2fa}명이 2단계 인증을 켜지 않았습니다. 각자 내 시험 → 로그인 보안에서 켜세요.`),
      chk(s.checks.https, 'HTTPS 접속', '사이트 주소가 https가 아닙니다. Cloudflare 도메인으로 접속하세요.'),
      chk(s.checks.turnstile, '자동 가입·봇 차단 (Turnstile)', 'Cloudflare Turnstile 위젯을 만들고 TURNSTILE_SITE_KEY(Text), TURNSTILE_SECRET(Secret)을 넣으면 가입·비밀번호 찾기에 봇 차단이 켜집니다.'),
      chk(s.checks.webhookSecrets.stripe && s.checks.webhookSecrets.portone, '결제 웹훅 서명 키', '결제 키는 있는데 웹훅 시크릿이 없습니다. 위조된 결제 알림을 막으려면 꼭 넣으세요.')),
      h('p', { class: 'small muted' }, '항상 켜져 있는 보호: 보안 헤더(CSP·HSTS·클릭재킹 차단), 동일 출처 확인(CSRF), 로그인·가입·쿠폰·결제 요청 횟수 제한, 흔한 비밀번호 차단, 관리자 세션 12시간 만료, 서버 금액 검증, 관리자 작업 기록.')),
    h('div', { class: 'card' }, h('h3', {}, '관리자 계정'), h('table', {}, s.admins.map((a) => h('tr', {}, h('td', {}, a.name), h('td', {}, a.email), h('td', {}, h('span', { class: 'badge ' + (a.twofa ? 'ok' : 'warn') }, a.twofa ? '2FA 사용' : '2FA 꺼짐')), h('td', {}, date(a.last_login_at)))))),
    s.failedLoginsByIp.length ? h('div', { class: 'card' }, h('h3', {}, '최근 1시간 로그인 실패 (IP별)'), h('table', {}, s.failedLoginsByIp.map((x) => h('tr', {}, h('td', { class: 'mono' }, x.ip), h('td', {}, `${x.n}회`))))) : null,
    h('div', { class: 'card' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('h3', {}, '최근 보안 관련 기록'), h('a', { class: 'btn sm alt', href: '#/admin/logs' }, '전체 기록 보기 →')),
      logRows(s.log.filter((l) => /^(login|admin\.login|password|2fa|session|account)/.test(l.action)).slice(0, 30))));
}
async function adminUsers(b) {
  const q = h('input', { placeholder: '이메일/이름 검색', class: 'grow' }); const list = h('div', {});
  const load = guard(async () => {
    const { users } = await api('GET', '/admin/users?q=' + encodeURIComponent(q.value));
    list.replaceChildren(h('table', {}, h('tr', {}, ['이름', '이메일', '권한', '상태', '가입일', ''].map((x) => h('th', {}, x))), users.map((u) => h('tr', {},
      h('td', {}, u.name), h('td', {}, u.email), h('td', {}, u.role, u.role === 'admin' ? h('span', { class: 'badge ' + (u.twofa ? 'ok' : 'warn'), style: 'margin-left:6px' }, u.twofa ? '2FA' : '2FA 꺼짐') : null), h('td', {}, h('span', { class: 'badge ' + (u.status === 'active' ? 'ok' : 'bad') }, u.status)), h('td', {}, date(u.created_at)),
      h('td', {}, h('button', { class: 'btn sm alt', onclick: () => userDetail(u.id) }, '상세'))))));
  });
  q.addEventListener('input', () => { clearTimeout(q.t); q.t = setTimeout(load, 300); });
  b.append(h('div', { class: 'row' }, q), list); await load();
}
async function userDetail(id) {
  const d = await api('GET', '/admin/users/' + id); const { products } = await api('GET', '/admin/products');
  const close = () => m.remove();
  const sel = h('select', {}, products.map((p) => h('option', { value: p.id }, p.title)));
  const m = h('div', { class: 'modal', onclick: (e) => e.target === m && close() }, h('div', { class: 'card', style: 'max-width:640px;max-height:90vh;overflow:auto' },
    h('h3', {}, `${d.user.name} (${d.user.email})`), h('p', { class: 'muted small' }, `${d.user.role} · ${d.user.status} · 학년 ${d.user.grade || '-'} · 연락처 ${d.user.phone || '-'}`),
    h('div', { class: 'row' },
      h('button', { class: 'btn sm ' + (d.user.status === 'active' ? 'danger' : ''), onclick: guard(async () => { await api('PATCH', '/admin/users/' + id, { status: d.user.status === 'active' ? 'suspended' : 'active' }); close(); toast('변경됨'); pageAdmin('users'); }) }, d.user.status === 'active' ? '계정 정지' : '정지 해제'),
      (() => { const r = h('select', {}, [['student', '학생·학부모'], ['teacher', '선생님(기관)'], ['admin', '관리자']].map(([v, l]) => h('option', { value: v, selected: v === d.user.role }, l)));
        return h('span', { class: 'row', style: 'gap:6px' }, r, h('button', { class: 'btn sm alt', onclick: guard(async () => { if (r.value === d.user.role) return; if (!confirm(`권한을 ${r.selectedOptions[0].textContent}(으)로 바꿀까요? 해당 회원은 다시 로그인해야 합니다.`)) return; await api('PATCH', '/admin/users/' + id, { role: r.value }); close(); pageAdmin('users'); }) }, '권한 변경')); })(),
      h('button', { class: 'btn sm danger', onclick: guard(async () => { if (confirm('이 회원의 개인정보(이름·이메일·연락처)를 지우고 탈퇴 처리할까요?\n응시 결과·결제·활동 기록은 익명으로 보존됩니다.')) { await api('DELETE', '/admin/users/' + id); close(); pageAdmin('users'); } }) }, '탈퇴 처리')),
    h('p', { class: 'small' }, d.user.parent_id ? h('span', { class: 'badge' }, '자녀 프로필') : null, ' ', d.user.kakao_id ? h('span', { class: 'badge' }, '카카오') : null, ' ',
      d.user.email_verified_at ? h('span', { class: 'badge ok' }, '이메일 인증') : h('button', { class: 'btn sm alt', onclick: guard(async () => { await api('POST', `/admin/users/${id}/verify-email`); close(); userDetail(id); }) }, '이메일 인증 처리'), ' ',
      d.user.under14 ? (d.user.consent_at ? h('span', { class: 'badge ok' }, `보호자 동의 ${date(d.user.consent_at)}`) : h('button', { class: 'btn sm alt', onclick: guard(async () => { const note = prompt('보호자 동의를 어떻게 확인했나요? (예: 보호자 전화 확인 2026-11-15)'); if (!note) return; await api('POST', `/admin/users/${id}/consent`, { note }); close(); userDetail(id); }) }, '보호자 동의 수동 확인')) : null),
    h('h4', {}, '이용권 수동 지급'), h('div', { class: 'row' }, sel, h('button', { class: 'btn sm', onclick: guard(async () => { await api('POST', `/admin/users/${id}/grant`, { productId: sel.value }); close(); userDetail(id); }) }, '지급')),
    h('h4', {}, '이용권'), h('table', {}, d.entitlements.map((e) => h('tr', {}, h('td', {}, e.exam_type), h('td', {}, `${e.attempts_used}/${e.attempts_total}`), h('td', {}, date(e.expires_at)), h('td', {}, e.revoked ? '회수됨' : '')))),
    h('h4', {}, '주문'), h('table', {}, d.orders.map((o) => h('tr', {}, h('td', {}, o.title), h('td', {}, o.provider), h('td', {}, money(o.amount, o.currency)), h('td', {}, o.status)))),
    h('h4', {}, '활동 기록'), d.activity.length ? h('div', { class: 'logbox' }, logRows(d.activity, { who: false })) : h('p', { class: 'muted small' }, '기록 없음'),
    h('h4', {}, '응시'), h('table', {}, d.attempts.map((a) => h('tr', {}, h('td', {}, a.exam_type), h('td', {}, date(a.started_at)), h('td', {}, a.status), h('td', {}, h('a', { href: `#/report/${a.id}`, onclick: close }, '리포트'))))),
    h('p', {}, h('button', { class: 'btn alt sm', onclick: close }, '닫기'))));
  document.body.append(m);
}
async function adminOrders(b) {
  const { orders: all } = await api('GET', '/admin/orders');
  // filters: 입금 대기 first (match depositor name + amount with the bank app, then press 입금 확인)
  const f = new URLSearchParams(location.hash.split('?')[1] || '').get('f') || (all.some((o) => o.provider === 'bank' && o.status === 'awaiting_deposit') ? 'bank' : 'all');
  const FILTERS = [['bank', '입금 대기', (o) => o.provider === 'bank' && o.status === 'awaiting_deposit'], ['paid', '결제 완료', (o) => o.status === 'paid'], ['refund', '환불 요청', (o) => o.refund_status === 'pending'], ['all', '전체', () => true]];
  const orders = all.filter((FILTERS.find((x) => x[0] === f) || FILTERS[3])[2]);
  const ago = (t) => { const m = Math.round((Date.now() - t) / 60000); return m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; };
  b.append(...[h('div', { class: 'row', style: 'margin-bottom:12px' }, FILTERS.map(([k, l, fn]) => h('a', { class: 'btn sm ' + (k === f ? '' : 'alt'), href: `#/admin/orders?f=${k}`, onclick: (e) => { e.preventDefault(); history.replaceState(null, '', `#/admin/orders?f=${k}`); pageAdmin('orders'); } }, `${l} ${all.filter(fn).length}`)),
    h('a', { class: 'btn sm alt', href: '/api/admin/orders.csv' }, 'CSV 내보내기')),
    f === 'bank' ? h('p', { class: 'small muted' }, '은행 앱의 입금 내역에서 입금자명·금액이 같은 주문을 찾아 “입금 확인”을 누르면 이용권이 바로 지급되고 고객에게 메일이 갑니다. 3일이 지나도 입금이 없으면 자동 취소됩니다.') : null,
    orders.length ? null : h('p', { class: 'muted' }, f === 'bank' ? '입금을 기다리는 주문이 없습니다.' : '해당하는 주문이 없습니다.')].filter(Boolean));
  if (!orders.length) return;
  b.append(h('table', {}, h('tr', {}, ['일시', '회원', '상품', '수단', '금액', '상태', ''].map((x) => h('th', {}, x))), orders.map((o) => h('tr', {},
    h('td', {}, date(o.created_at), o.status === 'awaiting_deposit' ? h('div', { class: 'small muted' }, ago(o.created_at)) : null), h('td', {}, `${o.name} (${o.email})`), h('td', {}, o.title), h('td', {}, o.provider === 'bank' ? (() => { const m = JSON.parse(o.meta || '{}'); return h('span', {}, '무통장', h('div', { class: 'small muted' }, `입금자 ${m.depositor || '-'}`, m.cashReceipt ? ` · 현금영수증 ${m.cashReceipt.type === 'business' ? '지출증빙' : '소득공제'} ${m.cashReceipt.number}` : '')); })() : o.provider), h('td', {}, money(o.amount, o.currency)), h('td', {}, o.status === 'awaiting_deposit' && o.provider === 'bank' ? h('span', { class: 'badge warn' }, '입금 대기') : o.status),
    h('td', {}, o.refund_status === 'pending' ? h('div', { class: 'small' }, h('span', { class: 'badge warn' }, '환불요청'), ` ${o.refund_reason || ''} `, h('button', { class: 'btn sm alt', onclick: guard(async () => { await api('POST', `/admin/refund-requests/${o.refund_id}/reject`); pageAdmin('orders'); }) }, '거절')) : null,
      ['awaiting_deposit', 'failed'].includes(o.status) && o.provider === 'bank' ? h('button', { class: 'btn sm', onclick: guard(async () => { const m = JSON.parse(o.meta || '{}'); if (!confirm(`통장에서 입금을 확인했나요?\n입금자 ${m.depositor || '-'} · ${money(o.amount, o.currency)}\n확인하면 이용권이 지급됩니다.`)) return; await api('POST', `/admin/orders/${o.id}/mark-paid`, {}); toast('입금 확인 · 이용권 지급'); pageAdmin('orders'); }) }, '입금 확인') : null,
      ['pending', 'failed', 'awaiting_deposit'].includes(o.status) && !['admin', 'bank'].includes(o.provider) ? h('button', { class: 'btn sm alt', title: 'PG사 관리자 화면에서 결제를 확인한 경우에만', onclick: guard(async () => { const tno = prompt('PG사(KCP·포트원·Stripe) 관리자 화면에서 결제 완료를 확인했나요? 확인했다면 거래번호를 입력하세요 (선택).'); if (tno === null) return; await api('POST', `/admin/orders/${o.id}/mark-paid`, { tno }); toast('결제 확정 · 이용권 지급'); pageAdmin('orders'); }) }, '수동 확정') : null,
      ['pending', 'failed', 'awaiting_deposit'].includes(o.status) && !['admin', 'bank'].includes(o.provider) ? h('button', { class: 'btn sm alt', onclick: guard(async () => { const r = await api('POST', `/admin/orders/${o.id}/recheck`); toast(`결제사 확인 결과: ${r.status}${r.error ? ' (' + r.error + ')' : ''}`); pageAdmin('orders'); }) }, '재확인') : null,
      o.status === 'paid' && o.provider !== 'admin' ? h('button', { class: 'btn sm danger', onclick: guard(async () => { if (confirm(o.provider === 'bank' ? '무통장입금 주문입니다. 고객 계좌로 환불금을 직접 송금했나요?\n확인하면 환불로 기록하고 이용권을 회수합니다.' : 'PG사에 환불을 요청하고 이용권을 회수합니다. 진행할까요?')) { await api('POST', `/admin/orders/${o.id}/refund`, { transferred: o.provider === 'bank' }); toast('환불 완료'); pageAdmin('orders'); } }) }, '환불') : null)))));
}
async function adminProducts(b) {
  const { products } = await api('GET', '/admin/products');
  const edit = (p = { exam_type: 'MAP', title: '', description: '', price_krw: 19000, price_usd_cents: 1400, attempts: 1, valid_days: 90, active: 1, sort: 0 }) => {
    const f = h('form', { class: 'card', onsubmit: guard(async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(f)); await api('POST', '/admin/products', { ...d, id: p.id, active: !!d.active }); pageAdmin('products'); }) },
      h('div', { class: 'row' }, field('시험', h('select', { name: 'exam_type', value: p.exam_type }, [...Object.keys(SECTIONS), 'STARR', 'STARM'].map((x) => h('option', { selected: x === p.exam_type }, x)))), field('상품명', h('input', { name: 'title', value: p.title, required: true })), field('정렬', h('input', { name: 'sort', type: 'number', value: p.sort }))),
      field('설명', h('input', { name: 'description', value: p.description })),
      h('div', { class: 'row' }, field('가격(원)', h('input', { name: 'price_krw', type: 'number', value: p.price_krw })), field('가격(USD 센트)', h('input', { name: 'price_usd_cents', type: 'number', value: p.price_usd_cents })), field('응시 횟수', h('input', { name: 'attempts', type: 'number', value: p.attempts })), field('유효기간(일) · 최대 90일', h('input', { name: 'valid_days', type: 'number', min: 1, max: 90, value: p.valid_days }))),
      h('label', {}, h('input', { type: 'checkbox', name: 'active', checked: !!p.active, style: 'width:auto' }), ' 판매 중'), h('button', { class: 'btn sm' }, '저장'));
    b.replaceChildren(f);
  };
  b.append(h('p', {}, h('button', { class: 'btn sm', onclick: () => edit() }, '+ 새 상품')), h('table', {}, products.map((p) => h('tr', {}, h('td', {}, p.exam_type), h('td', {}, p.title), h('td', {}, `${money(p.price_krw, 'KRW')} / ${money(p.price_usd_cents, 'USD')}`), h('td', {}, `${p.attempts}회/${p.valid_days}일`), h('td', {}, p.active ? '판매중' : '중지'), h('td', {}, h('button', { class: 'btn sm alt', onclick: () => edit(p) }, '수정'))))));
}
const SECTIONS = { MAP: ['reading', 'language', 'math'], CAT4: ['verbal', 'quantitative', 'nonverbal', 'spatial'], WIDA: ['listening', 'reading', 'writing', 'speaking'], SCAT: ['verbal', 'quantitative'], SSAT: ['writing', 'quantitative', 'reading', 'verbal'], ISEE: ['verbal', 'quantitative', 'reading', 'math', 'essay'], COGAT: ['verbal', 'quantitative', 'nonverbal'], SAT: ['rw', 'math'], TOEFLJ: ['listening', 'lfm', 'reading'], TOEICB: ['listening', 'reading'], TOSEL: ['listening', 'reading'], KHIST: ['history'], AMC8: ['math'], AMC10: ['math'], KANGAROO: ['math'], SKKU: ['math'], NNAT: ['nonverbal'], OLSAT: ['verbal', 'nonverbal'], STAR: ['reading', 'math'], IREADY: ['reading', 'math'], HSPT: ['verbal', 'quantitative', 'reading', 'math', 'language'], ACT: ['english', 'math', 'reading', 'science'], AP_CALCAB: ['noncalc', 'calc'], AP_PRECALC: ['noncalc', 'calc'], AP_STAT: ['mcq'], AP_BIO: ['mcq'], AP_CHEM: ['mcq'], AP_PSYCH: ['mcq'], AP_CYBER: ['mcq'], KR_ENG: ['reading', 'vocab', 'grammar', 'writing_creative', 'writing_expository'], KR_KOR: ['nonfiction', 'literature', 'vocab', 'writing'], KR_MATH: ['number', 'geometry', 'pattern', 'problem'] };
async function adminQuestions(b) {
  const fe = h('select', {}, h('option', { value: '' }, '전체 시험'), ...Object.keys(SECTIONS).map((x) => h('option', {}, x)));
  const list = h('div', {});
  const load = guard(async () => {
    const { questions, counts } = await api('GET', '/admin/questions' + (fe.value ? `?exam=${fe.value}` : ''));
    list.replaceChildren(h('p', { class: 'small muted' }, counts.map((c) => `${c.exam_type}/${c.section}: ${c.n}`).join(' · ')),
      h('table', {}, questions.map((q) => h('tr', { style: q.active ? '' : 'opacity:.4' }, h('td', {}, `${q.exam_type}/${q.section}`), h('td', {}, `L${q.difficulty}`), h('td', {}, q.stem.slice(0, 80)), h('td', {}, h('button', { class: 'btn sm alt', onclick: () => qEdit(q.id) }, '수정'))))));
  });
  const qEdit = guard(async (id) => {
    const q = id ? await api('GET', '/admin/questions/' + id) : { exam_type: 'MAP', section: 'reading', kind: 'mcq', difficulty: 3, passage: '', stem: '', image_svg: '', choices: ['', '', '', ''], answer: 0, explanation: '', active: 1 };
    const f = h('form', { class: 'card', onsubmit: guard(async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(f));
      const body = { exam_type: d.exam_type, section: d.section, kind: d.kind, difficulty: +d.difficulty, passage: d.passage, stem: d.stem, image_svg: d.image_svg, explanation: d.explanation, active: !!d.active,
        choices: d.kind === 'mcq' || d.kind === 'num' ? d.choices.split('\n').map((x) => x.trim()).filter(Boolean) : null, answer: d.kind === 'mcq' ? (+d.answer) - 1 : null };
      await api(id ? 'PUT' : 'POST', '/admin/questions' + (id ? '/' + id : ''), body); toast('저장됨'); pageAdmin('questions');
    }) },
      h('div', { class: 'row' }, field('시험', h('select', { name: 'exam_type' }, Object.keys(SECTIONS).map((x) => h('option', { selected: x === q.exam_type }, x)))), field('영역(section key)', h('input', { name: 'section', value: q.section })), field('유형', h('select', { name: 'kind' }, ['mcq', 'num', 'text', 'audio'].map((x) => h('option', { selected: x === q.kind }, x)))), field('난이도 (1–5 · 레테 1–6 · 캥거루 1–18 · 성대경시 1–33: 3×레벨+단계)', h('input', { name: 'difficulty', type: 'number', min: 1, max: 33, value: q.difficulty }))),
      field('지문 (듣기는 읽어줄 스크립트)', h('textarea', { name: 'passage', rows: 3 }, q.passage || '')), field('문제', h('textarea', { name: 'stem', rows: 2, required: true }, q.stem)),
      field('보기 (한 줄에 하나, 그림은 svg:<svg ...>)', h('textarea', { name: 'choices', rows: 5 }, (q.choices || []).join('\n'))), field('정답 번호 (1부터)', h('input', { name: 'answer', type: 'number', min: 1, value: (q.answer ?? 0) + 1 })),
      field('문제 그림 SVG (선택)', h('textarea', { name: 'image_svg', rows: 3 }, q.image_svg || '')), field('해설', h('textarea', { name: 'explanation', rows: 2 }, q.explanation || '')),
      h('label', {}, h('input', { type: 'checkbox', name: 'active', checked: !!q.active, style: 'width:auto' }), ' 출제 대상'), h('div', { class: 'row' }, h('button', { class: 'btn sm' }, '저장'),
        id ? h('button', { type: 'button', class: 'btn sm danger', onclick: guard(async () => { await api('DELETE', '/admin/questions/' + id); pageAdmin('questions'); }) }, '비활성화') : null));
    b.replaceChildren(f);
  });
  const imp = h('textarea', { rows: 5, placeholder: '[{"exam_type":"MAP","section":"math","difficulty":3,"stem":"...","choices":["a","b","c","d"],"answer":0,"explanation":"..."}]' });
  fe.addEventListener('change', load);
  b.append(h('div', { class: 'row' }, fe, h('button', { class: 'btn sm', onclick: () => qEdit() }, '+ 새 문제')), list,
    h('details', { class: 'card' }, h('summary', {}, 'JSON 대량 등록'), imp, h('p', {}, h('button', { class: 'btn sm', onclick: guard(async () => { const r = await api('POST', '/admin/questions/import', JSON.parse(imp.value)); toast(`${r.imported}개 등록됨`); pageAdmin('questions'); }) }, '등록'))));
  await load();
}
async function adminPayments(b) {
  const st = await api('GET', '/admin/payment-status');
  const row = (name, ok, lines) => h('div', { class: 'card' }, h('div', { class: 'row' }, h('h3', { class: 'grow', style: 'margin:0' }, name), h('span', { class: 'badge ' + (ok ? 'ok' : 'warn') }, ok ? '설정됨' : '미설정')), lines.map(([k, v]) => h('p', { class: 'small' }, h('span', { class: 'muted' }, k + ' '), h('code', {}, v))));
  b.append(
    h('p', { class: 'muted' }, '아래 주소를 각 결제사 관리자 화면에 등록하고, 시크릿은 Cloudflare → Workers → Settings → Variables and Secrets에 추가하세요. 연동 점검은 홈의 “[관리자 전용] 결제 테스트 1,000원” 상품으로 직접 결제해 볼 수 있습니다.'),
    (() => {
      const f = h('form', { class: 'row', style: 'margin-top:10px', onsubmit: guard(async (e) => { e.preventDefault(); await api('POST', '/admin/bank-account', { bank: f.bank.value, account: f.account.value, holder: f.holder.value }); toast(f.account.value ? '저장됨 · 결제창에 무통장입금이 표시됩니다' : '무통장입금을 껐습니다'); pageAdmin('payments'); }) },
        h('input', { name: 'bank', placeholder: '은행 (예: 국민은행)', value: st.bank.bank || '', style: 'width:150px' }), h('input', { name: 'account', placeholder: '계좌번호', value: st.bank.account || '', class: 'grow' }), h('input', { name: 'holder', placeholder: '예금주', value: st.bank.holder || '', style: 'width:140px' }), h('button', { class: 'btn sm' }, '저장'));
      const card = row('무통장입금 (PG 없이 바로 사용)', st.bank.configured, [['입금 확인', '관리자 → 주문에서 입금자명·금액을 통장과 맞춰 보고 “입금 확인”을 누르면 이용권이 지급됩니다'], ['새 주문 알림 메일', st.bank.notify ? '켜짐 (NOTIFY_EMAIL)' : 'Cloudflare 변수 NOTIFY_EMAIL(Text)에 받을 주소를 넣으면 주문마다 메일이 옵니다'], ['기한', '3일 안에 입금이 없으면 주문 자동 취소'], ['끄기', '계좌번호를 비우고 저장']]);
      card.append(f); return card;
    })(),
    row('KCP 직접 연동', st.kcp.configured, [['모드', st.kcp.mode === 'prod' ? '운영(prod)' : '테스트(test)'], ['site_cd', st.kcp.siteCd || '(KCP_SITE_CD 필요)'], ['결과 수신(Ret_URL)', st.kcp.returnUrl], ['필요 시크릿', 'KCP_SITE_CD, KCP_CERT_INFO (운영 전환 시 KCP_MODE=prod)']]),
    row('포트원 (KCP 등 PG 채널)', st.portone.configured, [['웹훅 URL', st.portone.webhookUrl], ['웹훅 시크릿', st.portone.webhookSecret ? '설정됨' : '(PORTONE_WEBHOOK_SECRET 필요)'], ['필요 값', 'PORTONE_STORE_ID, PORTONE_CHANNEL_KEY, PORTONE_API_SECRET']]),
    row('Stripe (해외 카드)', st.stripe.configured, [['웹훅 URL', st.stripe.webhookUrl], ['웹훅 시크릿', st.stripe.webhookSecret ? '설정됨' : '(STRIPE_WEBHOOK_SECRET 필요)']]),
    (() => {
      const out = h('p', { class: 'small' });
      const card = row('이메일 (Resend)', st.mail.configured, [['보내는 주소', st.mail.from + (st.mail.testSender ? ' (Resend 테스트 주소: 본인 Resend 계정 이메일로만 발송됨)' : '')], ['필요 값', 'RESEND_API_KEY (Secret), MAIL_FROM (Text, 예: MockTest Lab <noreply@내도메인>)']]);
      card.append(h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn sm', onclick: guard(async () => { out.className = 'small'; out.textContent = '보내는 중…'; try { const r = await api('POST', '/admin/mail-test'); out.className = 'small ok-text'; out.textContent = `✓ ${r.to}로 테스트 메일을 보냈습니다. 받은편지함(스팸함 포함)을 확인하세요.`; } catch (e) { out.className = 'small err'; out.textContent = '발송 실패: ' + e.message; } }) }, '내 이메일로 테스트 메일 보내기')), out);
      return card;
    })(),
    (() => {
      const al = st.alerts || {}, out = h('p', { class: 'small' });
      const card = row('운영자 알림 메일 (회원가입 · 주문 · 결제 · 문의)', !!(al.formspree || al.notifyEmail), [['Formspree', al.formspree || '(FORMSPREE_URL 없음)'], ['직접 메일 (Resend)', al.notifyEmail ? 'NOTIFY_EMAIL 설정됨' : '(NOTIFY_EMAIL 없음)'], ['받는 곳', 'Formspree 폼을 만든 계정의 이메일 (스팸함도 확인)']]);
      const show = (r) => {
        const lines = [];
        if (r.formspree) lines.push(r.formspree.ok ? `✓ Formspree 접수됨 (HTTP ${r.formspree.status}). 몇 분 안에 메일이 오지 않으면 Formspree에 로그인해 Submissions/Spam과 폼 이메일 인증(확인 메일)을 확인하세요.` : `✗ Formspree 거부: ${r.formspree.status ? 'HTTP ' + r.formspree.status + ' ' : ''}${r.formspree.error || r.formspree.body || ''}`);
        if (r.notifyEmail) lines.push(r.notifyEmail.ok ? '✓ NOTIFY_EMAIL로 직접 메일 발송됨' : `✗ 직접 메일 실패: ${r.notifyEmail.error}`);
        if (!lines.length) lines.push('✗ 알림이 설정되어 있지 않습니다 (FORMSPREE_URL 또는 NOTIFY_EMAIL 필요).');
        out.className = 'small ' + ((r.formspree?.ok || r.notifyEmail?.ok) ? 'ok-text' : 'err'); out.textContent = lines.join('\n'); out.style.whiteSpace = 'pre-wrap';
      };
      card.append(h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn sm', onclick: guard(async () => { out.className = 'small'; out.textContent = '보내는 중…'; try { show(await api('POST', '/admin/alert-test')); } catch (e) { out.className = 'small err'; out.textContent = '실패: ' + e.message; } }) }, '알림 테스트 보내기')), out);
      return card;
    })(),
    row('카카오 로그인', st.kakao.login, [['Redirect URI', st.kakao.redirect], ['필요 값', 'KAKAO_REST_KEY (Text), KAKAO_CLIENT_SECRET (Secret, 선택) · 카카오 개발자 콘솔에서 이메일 동의항목 설정']]),
    row('카카오 알림톡 (SOLAPI)', st.kakao.alimtalk, [['템플릿', `결과 알림 ${st.kakao.templates.result ? '✓' : '✗'} · 결제 알림 ${st.kakao.templates.paid ? '✓' : '✗'}`], ['필요 값', 'SOLAPI_API_KEY, SOLAPI_API_SECRET (Secret), SOLAPI_SENDER, KAKAO_PFID, ALIMTALK_TPL_RESULT, ALIMTALK_TPL_PAID']]));
}
async function adminGrading(b) {
  const [{ items }, ai, { manual }] = await Promise.all([api('GET', '/admin/grading'), api('GET', '/admin/ai-grading'), api('GET', '/admin/manual-sections')]);
  const sw = (key, label) => h('label', { class: 'giftchk' }, h('input', { type: 'checkbox', style: 'width:auto', checked: !!manual[key], onchange: guard(async (e) => { manual[key] = e.target.checked; await api('POST', '/admin/manual-sections', manual); cfg.manual = { ...manual }; toast('저장됨 · 새로 시작하는 시험부터 적용됩니다'); }) }), ' ', label);
  b.append(h('div', { class: 'card' }, h('h3', {}, '채점이 필요한 영역'),
    h('p', { class: 'small muted' }, '끄면 그 영역 없이 시험이 진행되어 결과가 바로 나옵니다 (채점 대기 없음). 듣기는 자동 채점이라 항상 포함됩니다. 바꾸면 새로 시작하는 시험부터 적용됩니다.'),
    sw('speaking', '말하기 (WIDA Speaking) 포함'), h('br'), sw('essay', '에세이·쓰기 포함 (WIDA Writing · SSAT Writing Sample · ISEE Essay · 레테 라이팅·서술형)')));
  const MODES = [['review', 'AI 1차 채점 → 선생님 확정 (권장)'], ['auto', 'AI 점수 바로 확정 (과제 이탈 의심 답안만 선생님에게)'], ['off', 'AI 채점 끄기']];
  const pend = ai.pending || {};
  b.append(h('div', { class: 'card' }, h('h3', {}, 'AI 채점'),
    ai.configured
      ? h('div', {},
        h('p', { class: 'small muted' }, `모델 ${ai.model} · 말하기 음성 인식 ${ai.speech ? '사용 가능 (Workers AI)' : '없음 — 말하기는 선생님 채점'} · 대기 ${pend.none || 0} · 진행 중 ${pend.running || 0} · AI 제안 완료 ${pend.done || 0} · 오류 ${pend.error || 0}`),
        h('div', { class: 'row' },
          h('select', { onchange: guard(async (e) => { await api('POST', '/admin/ai-grading/mode', { mode: e.target.value }); toast('저장됨'); }) }, MODES.map(([v, l]) => h('option', { value: v, selected: ai.mode === v }, l))),
          h('button', { class: 'btn sm alt', onclick: guard(async () => { await api('POST', '/admin/ai-grading/run'); toast('대기 중인 답안을 AI가 채점합니다. 잠시 후 새로고침하세요.'); setTimeout(() => pageAdmin('grading'), 4000); }) }, '대기 답안 AI 채점')),
        h('p', { class: 'small muted' }, '답안 제출 직후 자동으로 채점하고, 놓친 답안은 10분마다 다시 시도합니다. AI 점수는 루브릭 기준 1–6점 제안이며, 공식 점수는 아래에서 확정한 점수입니다.'))
      : h('p', { class: 'small muted' }, 'Cloudflare 대시보드 → Workers & Pages → mocktest → Settings → Variables and Secrets 에서 ANTHROPIC_API_KEY 를 Secret 으로 추가하면 쓰기·서술형(및 말하기) 답안을 Claude가 1차 채점합니다.')));
  if (!items.length) return b.append(h('p', { class: 'muted' }, '채점할 답안이 없습니다.'));
  const BY = { ai: 'AI 자동 확정', 'ai+teacher': 'AI 제안 → 선생님 확정', teacher: '선생님 채점' };
  b.append(...items.map((it) => {
    let aiFb = {}; try { aiFb = JSON.parse(it.ai_feedback || '{}'); } catch {}
    const suspect = /^\[과제 이탈 의심\]/.test(aiFb.notes || ''); // never prefill a high score for a suspicious answer
    const save = (score, feedback, fromAi) => guard(async (e) => { e?.preventDefault(); await api('POST', '/admin/grading/' + it.id, { score, feedback, fromAi }); toast('저장됨'); pageAdmin('grading'); });
    const suggestion = it.ai_status === 'done' ? h('div', { class: 'passage small' },
      h('b', {}, `AI 제안 ${it.ai_score}/6`), ` · ${it.ai_model || ''}`, suspect ? h('span', { class: 'badge warn' }, '확인 필요') : null, h('br'), aiFb.feedback || '', aiFb.notes ? h('div', { class: 'muted' }, `채점 근거: ${aiFb.notes}`) : null,
      it.ai_transcript ? h('div', { class: 'muted' }, `음성 인식: “${it.ai_transcript}”`) : null)
      : it.ai_status === 'running' ? h('p', { class: 'small muted' }, 'AI 채점 중…')
      : it.ai_status === 'error' ? h('p', { class: 'small muted' }, `AI 채점 실패: ${aiFb.error || ''}`) : null;
    const f = h('form', { class: 'card', onsubmit: (e) => save(f.score.value, f.fb.value, it.ai_status === 'done' && +f.score.value === it.ai_score)(e) },
      h('div', { class: 'small muted' }, `${it.name} (${it.email}) · ${it.exam_type} ${it.section}`, it.graded_by ? ` · ${BY[it.graded_by] || it.graded_by}` : ''), h('b', {}, rt(it.stem)),
      it.kind === 'text' ? h('div', { class: 'passage' }, it.text || '(무응답)') : (it.audio_key ? h('audio', { controls: true, src: '/api/admin/audio/' + encodeURIComponent(it.audio_key) }) : h('p', { class: 'muted' }, '(녹음 없음)')),
      suggestion,
      h('div', { class: 'row' },
        h('input', { name: 'score', type: 'number', min: 1, max: 6, value: it.manual_score ?? (it.ai_status === 'done' && !(suspect && it.ai_score > 2) ? it.ai_score : ''), placeholder: '1-6', required: true, style: 'width:90px' }),
        h('input', { name: 'fb', class: 'grow', value: it.feedback || (it.manual_score == null && aiFb.feedback) || '', placeholder: '피드백(선택)' }),
        h('button', { class: 'btn sm' }, it.manual_score ? '수정' : '확정'),
        ai.configured && it.manual_score == null ? h('button', { type: 'button', class: 'btn sm alt', onclick: guard(async () => { toast('AI 채점 중…'); await api('POST', `/admin/grading/${it.id}/ai`); pageAdmin('grading'); }) }, it.ai_status === 'done' ? 'AI 다시' : 'AI 채점') : null));
    return f;
  }));
}


/* ---------- legal pages (템플릿: 게시 전 법률 검토 필요) ---------- */
let cfg = { site: 'MockTest Lab', biz: {} };
/** Business details shown in the footer / legal pages: only the fields that are configured. */
const bizLine = (b = {}) => [b.name && `상호 ${b.name}`, b.owner && `대표 ${b.owner}`, b.regNo && `사업자등록번호 ${b.regNo}`, b.salesNo && `통신판매업 신고 ${b.salesNo}`, b.address, b.contact && `고객센터 ${b.contact}`].filter(Boolean).join(' · ');
const essayOn = () => !!cfg.manual?.essay, speakingOn = () => !!cfg.manual?.speaking;
/** Speaking / essay sections can be switched off (관리자 → 채점): make every description match what the test contains. */
function applySectionSwitches() {
  const E = essayOn(), S = speakingOn(), M = EXAM_META, I = EXAM_INFO;
  if (!E) {
    M.KR_ENG.sub = '입학 레벨테스트 · Reading / Vocabulary / Grammar'; M.KR_ENG.points[2] = '객관식 자동 채점 · 결과 즉시 확인';
    M.KR_KOR.sub = '7–12세 · 비문학 / 문학 / 어휘·어법'; M.KR_KOR.points[2] = '객관식 자동 채점 · 결과 즉시 확인';
    M.SSAT.sub = '사립학교 입시 · Quant / Reading / Verbal'; M.SSAT.points[1] = '3개 점수 영역 자동 채점 · 결과 즉시 확인';
    M.ISEE.sub = '사립학교 입시 · Verbal / Quant / Reading / Math';
    I.KR_ENG.about = I.KR_ENG.about.replace('Reading · Vocabulary · Grammar와 Creative · Expository Writing으로', 'Reading · Vocabulary · Grammar로');
    I.KR_ENG.score = I.KR_ENG.score.replace(' 라이팅은 선생님이 1–6점으로 채점합니다.', ''); I.KR_ENG.tips = I.KR_ENG.tips.filter((t) => !t.startsWith('Writing'));
    I.KR_KOR.score = I.KR_KOR.score.replace(' 서술형은 선생님이 채점합니다.', '');
    I.SSAT.about = I.SSAT.about.replace('Writing Sample, ', ''); I.ISEE.about = I.ISEE.about.replace(', Essay', '');
  }
  for (const v of Object.values(I)) if (v.tips) v.tips = v.tips.filter((t) => !((!E && /라이팅|에세이|서술형|Writing|쓰기는/.test(t)) || (!S && /말하기/.test(t))));
  if (!E || !S) {
    const parts = ['Listening', 'Reading', E && 'Writing', S && 'Speaking'].filter(Boolean);
    M.WIDA.sub = '영어 숙달도 · ' + parts.join(' / ');
    M.WIDA.points = [E || S ? `듣기·읽기 자동 채점, ${[E && '쓰기', S && '말하기'].filter(Boolean).join('·')}는 교사 채점` : '듣기·읽기 자동 채점 · 결과 즉시 확인', '1–6 Proficiency Level 과 영역별 가중 종합 레벨', S ? '브라우저 녹음으로 실제 말하기 응시' : '듣기는 음성으로 재생 (최대 2회)'];
    I.WIDA.score = `영역별 Proficiency Level 1~6. 종합 레벨은 응시한 영역(${parts.join('·')})의 공식 가중치로 계산합니다.${E || S ? ' 쓰기·말하기는 교사가 채점합니다.' : ''}`;
    SCORE_HELP.WIDA = 'Level 1(Entering) → 6(Reaching). 종합 레벨은 응시한 영역의 가중 평균입니다.';
    const i = FAQ.findIndex(([q]) => q.startsWith('WIDA 쓰기·말하기')); if (i >= 0 && !E && !S) FAQ.splice(i, 1);
  }
}
const LEGAL = {
  terms: ['이용약관', (c) => [
    ['제1조 (목적)', `이 약관은 ${c.biz.name || c.site}(이하 "회사")가 제공하는 ${c.site} 온라인 모의고사 서비스(이하 "서비스")의 이용 조건과 절차, 회사와 회원의 권리·의무를 규정합니다.`],
    ['제2조 (서비스 내용)', '회사는 MAP, CAT4, CogAT, SCAT, SSAT, ISEE, SAT, TOEFL Junior, TOEIC Bridge, WIDA 형식을 참고해 자체 제작한 연습용 모의고사를 제공합니다. 본 서비스는 NWEA, GL Assessment, Riverside Insights(CogAT), Johns Hopkins CTY, Enrollment Management Association(SSAT), ERB(ISEE), College Board(SAT), ETS(TOEFL), WIDA와 제휴·승인 관계가 없으며, 제공되는 점수는 학습 참고용 추정치이고 공식 점수가 아닙니다.'],
    ['제3조 (회원가입)', '회원은 정확한 정보를 입력해야 하며, 만 14세 미만 아동은 법정대리인(보호자)의 동의 하에 가입·이용해야 합니다. 계정은 타인에게 양도하거나 공유할 수 없습니다.'],
    ['제4조 (이용권과 결제)', '이용권은 결제 완료 시 자동 지급되며, 상품별로 정해진 응시 횟수와 유효기간 내에서 사용할 수 있습니다. 모든 이용권의 유효기간은 구매일로부터 90일(3개월)이며, 유효기간이 지나면 남은 응시 횟수는 소멸합니다. 시험을 시작하면 응시 1회가 차감됩니다.'],
    ['제5조 (금지행위)', '문제의 복제·배포·캡처 후 공유, 자동화 도구를 이용한 응시, 타인 계정 도용, 서비스 운영 방해 행위를 금지하며, 위반 시 이용이 제한될 수 있습니다.'],
    ['제6조 (저작권)', '서비스 내 문제와 해설의 저작권은 회사에 있으며, 회원은 개인 학습 목적 외로 이용할 수 없습니다.'],
    ['제7조 (면책)', '회사는 천재지변, 통신 장애 등 불가항력으로 인한 서비스 중단에 책임을 지지 않으며, 모의고사 결과가 실제 시험 성적을 보장하지 않습니다.'],
    ['제8조 (분쟁 해결)', '이 약관은 대한민국 법률에 따르며, 분쟁은 민사소송법상 관할 법원에서 해결합니다.'],
  ]],
  privacy: ['개인정보처리방침', (c) => [
    ['1. 수집 항목', '필수: 이름, 이메일, 비밀번호(암호화 저장). 선택: 학년, 연락처. 서비스 이용 과정에서 응시 기록(답안, 소요 시간, 점수)과 결제 기록이 생성되며, 말하기 시험 시 음성 녹음이 수집됩니다. 고객센터 문의 시: 이름, 이메일, 문의 내용(비회원 포함). 무통장입금 시: 입금자명, 현금영수증 신청 번호(선택).'],
    ['2. 이용 목적', '회원 관리, 이용권 제공, 시험 채점 및 결과 리포트 제공, 결제·환불 처리, 고객 문의 대응, 서비스 개선.'],
    ['3. 보유 기간', '회원 탈퇴 시 이름·이메일·연락처·말하기 녹음은 지체 없이 파기합니다. 응시 결과·답안과 서비스 이용 기록(접속·로그인·결제·시험 활동 기록, 접속 IP)은 개인을 알아볼 수 없게 익명화하여 서비스 운영·부정 이용 방지·분쟁 대응을 위해 보관합니다. 전자상거래법에 따라 계약·결제 기록 5년, 소비자 불만·분쟁 기록 3년은 반드시 보관합니다.'],
    ['4. 제3자 제공 및 처리위탁', '결제 처리를 위해 포트원 및 결제대행사, Stripe에 결제에 필요한 정보를 전달하며, 서버·저장소는 Cloudflare, 이메일 발송은 Resend를 통해 처리됩니다. 고객 문의 답변과 운영 알림 메일은 Formspree(미국)를 거쳐 운영자에게 전달되며, 문의 답변에 필요한 이름·이메일·문의 내용 외의 정보(회원 이메일, 현금영수증 번호 등)는 일부를 가려(마스킹) 보냅니다. 쓰기·서술형·말하기 답안의 AI 1차 채점을 위해 답안 내용(말하기는 녹음을 Cloudflare Workers AI로 글로 옮긴 내용)과 문항만 Anthropic(미국)에 전송하며, 이름·이메일 등 회원을 알아볼 수 있는 정보는 보내지 않습니다. 이 외에는 법령에 근거한 경우를 제외하고 동의 없이 제공하지 않습니다.'],
    ['5. 이용자의 권리', '회원은 언제든지 개인정보 열람·정정·삭제·처리정지를 요청할 수 있으며, 아래 문의처로 연락하면 지체 없이 처리합니다.'],
    ['6. 아동의 개인정보', '만 14세 미만 아동의 개인정보는 법정대리인의 동의를 받아 수집합니다.'],
    ['7. 개인정보 보호책임자', `${c.biz.owner || c.biz.name || c.site} · 문의: ${c.biz.contact || '고객센터(사이트 하단 “고객센터 · 문제 신고”)'}`],
  ]],
  refund: ['환불규정', (c) => [
    ['1. 전액 환불', '결제 후 7일 이내이며 응시 기록이 전혀 없는(미사용) 이용권은 전액 환불됩니다.'],
    ['2. 부분 환불', '다회권은 사용하지 않은 회차에 대해, 이미 응시한 회차 가격(정가 기준)을 공제한 금액을 환불합니다.'],
    ['3. 환불 불가', '응시를 시작한 1회권, 유효기간이 지난 이용권, 회원의 약관 위반으로 이용이 제한된 경우.'],
    ['4. 환불 절차', `고객센터(${c.biz.contact || '사이트 하단 “고객센터 · 문제 신고”'})로 주문 정보와 함께 요청하시면 확인 후 영업일 기준 3일 이내에 결제 수단으로 환불합니다. 카드사 사정에 따라 취소 반영에 며칠이 더 걸릴 수 있습니다. 무통장입금으로 결제한 경우 환불받을 계좌(은행·계좌번호·예금주)를 알려 주시면 그 계좌로 송금합니다.`],
    ['5. 서비스 장애', '회사 귀책으로 시험을 정상 응시하지 못한 경우 응시 횟수를 복구하거나 환불합니다.'],
  ]],
};
function pageLegal(kind) {
  const [title, build] = LEGAL[kind];
  mount(h('div', { class: 'card' }, h('h2', {}, title), build(cfg).map(([t, body]) => h('div', {}, h('h3', {}, t), h('p', {}, body))),
    h('p', { class: 'small muted' }, bizLine(cfg.biz))));
}

/* ---------- router ---------- */
async function route() {
  document.querySelectorAll('.modal').forEach((m) => m.remove()); // never leave a dialog open across pages
  $nav.classList.remove('open'); $nav.parentElement.classList.remove('nav-on'); // close the phone menu after navigating
  const [path, qs] = (location.hash.slice(1) || '/').split('?'); const q = Object.fromEntries(new URLSearchParams(qs || ''));
  const seg = path.split('/').filter(Boolean);
  try {
    if (!seg.length) return await pageHome();
    switch (seg[0]) {
      case 'login': return mount(authForm('login', q));
      case 'register': return mount(authForm('register'));
      case 'forgot': return pageForgot();
      case 'reset': return pageReset(seg[1]);
      case 'me': return await pageMe(q);
      case 'info': return await pageInfo(seg[1]);
      case 'sample': return await pageSample(seg[1]);
      case 'mistakes': return await pageMistakes(q);
      case 'exam': return await pageExam(seg[1]);
      case 'report': return await pageReport(seg[1]);
      case 'shared': return await pageShared(seg[1]);
      case 'kr': return await pageKr();
      case 'ap': return await pageAp();
      case 'family': return await pageFamily();
      case 'classes': return await pageClasses(seg[1]);
      case 'practice': return await pagePractice(q);
      case 'support': return await pageSupport(seg[1], q);
      case 'contact': return pageContact(q);
      case 'verify': return await pageVerify(seg[1]);
      case 'consent': return await pageConsent(seg[1]);
      case 'admin': return await pageAdmin(seg[1]);
      case 'terms': case 'privacy': case 'refund': return pageLegal(seg[0]);
      case 'pay': return seg[1] === 'success' ? await pagePaySuccess(q) : seg[1] === 'bank' ? await pagePayBank(q) : mount(h('div', { class: 'card intro' }, h('div', { class: 'big' }, 'Payment not completed'), h('h2', {}, '결제가 완료되지 않았습니다.'),
        q.msg ? h('p', { class: 'err' }, q.msg) : null, h('p', { class: 'muted' }, '결제 금액이 청구되지 않았거나, 청구된 경우 자동으로 취소됩니다. 이미 결제가 됐는데 이용권이 보이지 않으면 “내 시험 > 결제 내역”에서 “결제 확인”을 눌러 주세요.'),
        h('div', { class: 'row' }, h('a', { class: 'btn', href: '#/' }, '다시 시도하기'), h('a', { class: 'btn alt', href: '#/me' }, '내 시험'))));
      default: return mount(h('div', { class: 'card' }, h('h2', {}, '페이지를 찾을 수 없습니다.')));
    }
  } catch (e) {
    if (e.status === 401) { me = null; renderNav(); location.hash = '#/login'; return; }
    mount(h('div', { class: 'card' }, h('h2', { class: 'err' }, '오류'), h('p', {}, e.message), h('div', { class: 'row' }, h('a', { class: 'btn alt', href: '#/' }, '처음으로'),
      h('a', { class: 'btn alt', href: `#/contact?cat=${encodeURIComponent('기타')}&subject=${encodeURIComponent('오류 신고')}&ref=${encodeURIComponent((location.hash.split('?')[0] || '/').slice(0, 60) + ' · ' + String(e.message).slice(0, 50))}` }, '문제 신고하기'))));
  }
}
function showPopup() { // promo popup on the landing pages, at most once a day per message
  const pu = cfg.popup; if (!pu || document.querySelector('.modal')) return;
  const key = 'popup-hidden:' + (pu.title || '') + (pu.body || '').length, today = new Date().toDateString();
  try { if (localStorage.getItem(key) === today) return; } catch {}
  const close = (forToday) => { if (forToday) { try { localStorage.setItem(key, today); } catch {} } m.remove(); };
  const m = h('div', { class: 'modal promo', onclick: (e) => e.target === m && close(false) }, h('div', { class: 'card', role: 'dialog', 'aria-label': pu.title || '안내' },
    h('div', { class: 'kicker' }, 'Notice'), pu.title ? h('h3', {}, pu.title) : null,
    (pu.body || '').split('\n').filter(Boolean).map((l) => h('p', {}, l)),
    h('div', { class: 'row', style: 'margin-top:16px' }, h('a', { class: 'btn', href: '#/kr', onclick: () => close(false) }, '레테 보기'), h('a', { class: 'btn alt', href: '#/', onclick: () => { close(false); setTimeout(() => document.getElementById('exams')?.scrollIntoView({ behavior: 'smooth' }), 50); } }, '미국 시험 보기')),
    h('div', { class: 'row small', style: 'justify-content:space-between;margin-top:14px' }, h('button', { class: 'linkbtn', onclick: () => close(true) }, '오늘 하루 보지 않기'), h('button', { class: 'linkbtn', onclick: () => close(false) }, '닫기'))));
  document.body.append(m);
}
function showNotice() {
  document.getElementById('notice')?.remove();
  if (!cfg.notice) return;
  const key = 'notice-hidden:' + cfg.notice;
  try { if (localStorage.getItem(key)) return; } catch {}
  const bar = h('div', { id: 'notice', class: 'notice-bar', role: 'status' }, h('span', {}, '★'), h('p', {}, cfg.notice),
    h('button', { 'aria-label': '공지 닫기', onclick: () => { try { localStorage.setItem(key, 1); } catch {} bar.remove(); } }, '×'));
  $app.before(bar);
}
const bootFail = () => { // a script error before the first page was drawn: show a way out instead of an endless spinner
  if (!document.querySelector('#app')?.innerText.trim().startsWith('불러오는 중')) return;
  $app.replaceChildren(h('div', { class: 'card' }, h('h2', {}, '페이지를 불러오지 못했습니다.'),
    h('p', {}, inApp ? '앱 안의 브라우저에서는 일부 기능이 동작하지 않을 수 있습니다. 기본 브라우저(크롬·사파리)로 열어 주세요.' : '새로고침해 주세요. 계속되면 다른 브라우저로 열어 주세요.'),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => location.reload() }, '새로고침'), inApp ? h('button', { class: 'btn alt', onclick: openExternal }, '기본 브라우저로 열기') : null)));
};
window.addEventListener('error', bootFail);
window.addEventListener('unhandledrejection', bootFail);
window.addEventListener('hashchange', route);
document.addEventListener('click', (e) => { if (!e.target.closest('nav')) $nav.classList.remove('open'); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.querySelectorAll('.modal').forEach((m) => m.remove()); });
(async () => {
  // one round trip instead of three: who am I, site config and (for the home pages) the product list load in parallel
  const pMe = api('GET', '/auth/me').catch(() => ({})), pCfg = api('GET', '/config').catch(() => null);
  if (/^#?\/?(kr)?$/.test(location.hash.replace(/^#/, '')) || !location.hash) prefetchProducts = api('GET', '/products').catch(() => null);
  const [m0, c0] = await Promise.all([pMe, pCfg]);
  me = m0.user || null;
  try { cfg = c0 || cfg; const b = cfg.biz; document.getElementById('bizinfo').textContent = bizLine(b); } catch {}
  try { applySectionSwitches(); } catch {}
  renderNav(); showNotice();
  const po = new URLSearchParams(location.search).get('portone_order'); // mobile redirect return
  if (po) {
    const qp = new URLSearchParams(location.search), code = qp.get('code'), msg = qp.get('message');
    history.replaceState(null, '', '/');
    location.hash = code ? `#/pay/cancel?msg=${encodeURIComponent(msg || code)}` : `#/pay/success?order=${po}&provider=portone`;
  }
  await route();
  if (!location.hash || /^#\/?(kr)?$/.test(location.hash)) showPopup();
})();

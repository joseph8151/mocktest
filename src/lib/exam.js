import { computeScore } from './scoring.js';
import { shuffle } from './util.js';

/**
 * NOTE: These are original, independently-written practice exams that imitate the
 * *format* of MAP Growth / CAT4 / WIDA ACCESS / SCAT / SSAT / ISEE. They are not affiliated with
 * NWEA, GL Assessment, WIDA, Johns Hopkins CTY, the Enrollment Management Association (SSAT) or
 * ERB (ISEE), and scores are estimates, not official scores.
 */
export const EXAMS = {
  MAP: {
    title: 'MAP Growth 스타일 모의고사', adaptive: true,
    sections: [
      { key: 'reading', name: 'Reading', n: 20, minutes: 25 },
      { key: 'language', name: 'Language Usage', n: 15, minutes: 20 },
      { key: 'math', name: 'Mathematics', n: 20, minutes: 30 },
    ],
  },
  CAT4: {
    title: 'CAT4 스타일 모의고사', adaptive: false,
    sections: [
      { key: 'verbal', name: 'Verbal Reasoning', n: 16, minutes: 12 },
      { key: 'quantitative', name: 'Quantitative Reasoning', n: 16, minutes: 12 },
      { key: 'nonverbal', name: 'Non-Verbal Reasoning', n: 16, minutes: 12 },
      { key: 'spatial', name: 'Spatial Ability', n: 16, minutes: 12 },
    ],
  },
  WIDA: {
    title: 'WIDA ACCESS 스타일 모의고사', adaptive: false,
    sections: [
      { key: 'listening', name: 'Listening', n: 10, minutes: 15 },
      { key: 'reading', name: 'Reading', n: 12, minutes: 25 },
      { key: 'writing', name: 'Writing', n: 2, minutes: 30, manual: true },
      { key: 'speaking', name: 'Speaking', n: 2, minutes: 10, manual: true },
    ],
  },
};

// Scaled-score exams (score = min + pct*(max-min) per section, estimated).
EXAMS.SCAT = {
  title: 'SCAT 스타일 모의고사', adaptive: false, scaled: { min: 200, max: 300, total: 'sum' },
  sections: [
    { key: 'verbal', name: 'Verbal (Analogies)', n: 16, minutes: 20 },
    { key: 'quantitative', name: 'Quantitative (Comparisons)', n: 16, minutes: 20 },
  ],
};
EXAMS.SSAT = {
  title: 'SSAT 스타일 모의고사', adaptive: false, scaled: { min: 440, max: 710, total: 'sum' },
  sections: [
    { key: 'writing', name: 'Writing Sample', n: 1, minutes: 25, manual: true },
    { key: 'quantitative', name: 'Quantitative (Math)', n: 20, minutes: 30 },
    { key: 'reading', name: 'Reading', n: 16, minutes: 20 },
    { key: 'verbal', name: 'Verbal', n: 20, minutes: 20 },
  ],
};
EXAMS.ISEE = {
  title: 'ISEE 스타일 모의고사', adaptive: false, scaled: { min: 760, max: 940, total: 'sum', stanine: true },
  sections: [
    { key: 'verbal', name: 'Verbal Reasoning', n: 16, minutes: 20 },
    { key: 'quantitative', name: 'Quantitative Reasoning', n: 16, minutes: 35 },
    { key: 'reading', name: 'Reading Comprehension', n: 18, minutes: 22 },
    { key: 'math', name: 'Mathematics Achievement', n: 20, minutes: 35 },
    { key: 'essay', name: 'Essay', n: 1, minutes: 30, manual: true },
  ],
};

EXAMS.COGAT = {
  title: 'CogAT 스타일 모의고사', adaptive: false, sas: { mean: 100, sd: 16 },
  sections: [
    { key: 'verbal', name: 'Verbal Battery', n: 16, minutes: 15 },
    { key: 'quantitative', name: 'Quantitative Battery', n: 16, minutes: 15 },
    { key: 'nonverbal', name: 'Nonverbal Battery', n: 16, minutes: 15 },
  ],
};
EXAMS.SAT = {
  title: 'SAT 스타일 모의고사', adaptive: false, scaled: { min: 200, max: 800, total: 'sum' },
  sections: [
    { key: 'rw', name: 'Reading and Writing', n: 27, minutes: 32 },
    { key: 'math', name: 'Math', n: 22, minutes: 35 },
  ],
};
EXAMS.TOEFLJ = {
  title: 'TOEFL Junior 스타일 모의고사', adaptive: false, scaled: { min: 200, max: 300, total: 'sum' },
  sections: [
    { key: 'listening', name: 'Listening Comprehension', n: 20, minutes: 25 },
    { key: 'lfm', name: 'Language Form and Meaning', n: 20, minutes: 15 },
    { key: 'reading', name: 'Reading Comprehension', n: 24, minutes: 29 },
  ],
};

// TOEIC Bridge Listening & Reading (ETS): real test 50 + 50 questions, each section reported 15–50 (total 30–100).
// The mock is half length. `parts` fixes how many questions each part contributes and the order they appear in;
// a question's part is recognized from its fixed stem / script shape (see the writer brief scripts/bank/TOEICB_BRIEF.md).
const TB_PIC = 'Choose the picture that best matches what you hear.', TB_RESP = 'Choose the best response to the question or statement you hear.';
EXAMS.TOEICB = {
  title: 'TOEIC Bridge 스타일 모의고사', adaptive: false, scaled: { min: 15, max: 50, total: 'sum' },
  sections: [
    { key: 'listening', name: 'Listening', n: 25, minutes: 20, parts: [
      { key: 'pictures', name: 'Part 1 · Four Pictures', n: 3, match: (q) => q.stem === TB_PIC },
      { key: 'response', name: 'Part 2 · Question-Response', n: 10, match: (q) => q.stem === TB_RESP },
      { key: 'conversations', name: 'Part 3 · Conversations', n: 6, match: (q) => q.stem !== TB_PIC && q.stem !== TB_RESP && /^(Woman|Man):/.test(q.pk || '') },
      { key: 'talks', name: 'Part 4 · Talks', n: 6, match: (q) => q.stem !== TB_PIC && q.stem !== TB_RESP && !!q.pk && !/^(Woman|Man):/.test(q.pk) },
    ] },
    { key: 'reading', name: 'Reading', n: 25, minutes: 20, parts: [
      { key: 'sentence', name: 'Part 1 · Sentence Completion', n: 8, match: (q) => !q.pk },
      { key: 'text', name: 'Part 2 · Text Completion', n: 8, match: (q) => !!q.pk && /^Choose the best option for blank \(\d\)\.$/.test(q.stem) },
      { key: 'comprehension', name: 'Part 3 · Reading Comprehension', n: 9, match: (q) => !!q.pk && !/^Choose the best option for blank/.test(q.stem) },
    ] },
  ],
};

/* ---------- 국내 레벨테스트(레테): Korean academy entrance tests — a separate category, never mixed with the U.S. tests ---------- */
EXAMS.KR_ENG = {
  title: '영어 레테 (입학 레벨테스트)', category: 'kr', adaptive: false, kr: 'eng',
  sections: [
    { key: 'reading', name: 'Reading', n: 15, minutes: 30 },
    { key: 'vocab', name: 'Vocabulary', n: 15, minutes: 10 },
    { key: 'grammar', name: 'Grammar', n: 15, minutes: 12 },
    { key: 'writing_creative', name: 'Writing · Creative', n: 1, minutes: 15, manual: true },
    { key: 'writing_expository', name: 'Writing · Expository', n: 1, minutes: 15, manual: true },
  ],
};
EXAMS.KR_KOR = {
  title: '국어 문해력 레테', category: 'kr', adaptive: false, kr: 'kor',
  sections: [
    { key: 'nonfiction', name: '비문학 독해', n: 8, minutes: 20 },
    { key: 'literature', name: '문학 독해', n: 8, minutes: 20 },
    { key: 'vocab', name: '어휘·어법', n: 10, minutes: 10 },
    { key: 'writing', name: '서술형', n: 1, minutes: 15, manual: true },
  ],
};
EXAMS.KR_MATH = {
  title: '수학 사고력 레테', category: 'kr', adaptive: false, kr: 'math',
  sections: [
    { key: 'number', name: '수·연산 감각', n: 6, minutes: 12 },
    { key: 'geometry', name: '도형·공간', n: 6, minutes: 12 },
    { key: 'pattern', name: '규칙·추론', n: 6, minutes: 12 },
    { key: 'problem', name: '문제해결', n: 6, minutes: 14 },
  ],
};

/* ---------- Round N exams (2026-12). Half-length mocks unless noted; scores are estimates on each test's own scale. ---------- */
EXAMS.TOSEL = { // 국제토셀 — Korean kids' English proficiency test (shown in the 국내 tab)
  title: 'TOSEL 스타일 모의고사', category: 'kr', kr: 'tosel', adaptive: false,
  sections: [
    { key: 'listening', name: 'Listening & Speaking', n: 15, minutes: 15 },
    { key: 'reading', name: 'Reading & Writing', n: 15, minutes: 25 },
  ],
};
EXAMS.KHIST = { // 한국사능력검정시험: 기본 4지선다 · 심화 5지선다, 100점 만점 급수 판정
  title: '한국사능력검정 스타일 모의고사', category: 'kr', kr: 'khist', adaptive: false,
  sections: [{ key: 'history', name: '한국사', n: 25, minutes: 40 }],
};
EXAMS.AMC8 = { title: 'AMC 8 스타일 모의고사', adaptive: false, amc: 8, sections: [{ key: 'math', name: 'AMC 8 Problems', n: 25, minutes: 40 }] };
EXAMS.AMC10 = { title: 'AMC 10 스타일 모의고사', adaptive: false, amc: 10, sections: [{ key: 'math', name: 'AMC 10 Problems', n: 25, minutes: 75 }] };
EXAMS.KANGAROO = { // Math Kangaroo: 5 choices; difficulty = 3·level + tier, tiers worth 3 / 4 / 5 points (no penalty)
  title: 'Math Kangaroo 스타일 모의고사', adaptive: false, kangaroo: true, tiers: true, sections: [{ key: 'math', name: 'Math Kangaroo', n: 24, minutes: 75 }],
};
EXAMS.SKKU = { // 성대경시(성균관대 전국 수학 학력경시) 스타일: 학년별 30문항 단답형, 90분; difficulty = 3·(학년−1) + tier
  title: '성대경시 스타일 모의고사', category: 'kr', kr: 'skku', adaptive: false, tiers: true, sections: [{ key: 'math', name: '수학', n: 30, minutes: 90 }],
};
EXAMS.NNAT = { title: 'NNAT 스타일 모의고사', adaptive: false, ability: { sd: 15, lo: 40, hi: 160, label: 'NAI' }, sections: [{ key: 'nonverbal', name: 'Nonverbal Ability', n: 24, minutes: 15 }] };
EXAMS.OLSAT = {
  title: 'OLSAT 스타일 모의고사', adaptive: false, ability: { sd: 16, lo: 50, hi: 150, label: 'SAI' },
  sections: [
    { key: 'verbal', name: 'Verbal', n: 20, minutes: 15 },
    { key: 'nonverbal', name: 'Nonverbal', n: 20, minutes: 15 },
  ],
};
EXAMS.STAR = {
  title: 'Star 스타일 진단평가', adaptive: true, growth: 'star',
  sections: [
    { key: 'reading', name: 'Star Reading', n: 24, minutes: 20 },
    { key: 'math', name: 'Star Math', n: 24, minutes: 25 },
  ],
};
// Star Reading and Star Math are also sold on their own: same question bank as STAR (`bank`), one section each.
EXAMS.STARR = { title: 'Star Reading 스타일 진단평가', adaptive: true, growth: 'star', bank: 'STAR', sections: [EXAMS.STAR.sections[0]] };
EXAMS.STARM = { title: 'Star Math 스타일 진단평가', adaptive: true, growth: 'star', bank: 'STAR', sections: [EXAMS.STAR.sections[1]] };
/** exam_type whose questions an exam draws on (STARR / STARM share STAR's bank). */
export const bankOf = (t) => EXAMS[t]?.bank || t;
EXAMS.IREADY = {
  title: 'i-Ready 스타일 진단평가', adaptive: true, growth: 'iready',
  sections: [
    { key: 'reading', name: 'Reading', n: 24, minutes: 30 },
    { key: 'math', name: 'Mathematics', n: 24, minutes: 30 },
  ],
};
EXAMS.HSPT = {
  title: 'HSPT 스타일 모의고사', adaptive: false, scaled: { min: 200, max: 800, total: 'mean' },
  sections: [
    { key: 'verbal', name: 'Verbal Skills', n: 20, minutes: 10 },
    { key: 'quantitative', name: 'Quantitative Skills', n: 20, minutes: 15 },
    { key: 'reading', name: 'Reading', n: 20, minutes: 17 },
    { key: 'math', name: 'Mathematics', n: 20, minutes: 20 },
    { key: 'language', name: 'Language', n: 20, minutes: 16 },
  ],
};
EXAMS.ACT = { // enhanced ACT (2025+): Composite = English · Math · Reading; Science reported separately and in STEM
  title: 'ACT 스타일 모의고사', adaptive: false, scaled: { min: 1, max: 36, total: 'act' },
  sections: [
    { key: 'english', name: 'English', n: 25, minutes: 18 },
    { key: 'math', name: 'Math', n: 23, minutes: 25 },
    { key: 'reading', name: 'Reading', n: 18, minutes: 20 },
    { key: 'science', name: 'Science', n: 18, minutes: 20 },
  ],
};

// AP (multiple-choice section only): one level, item difficulty 1–3; result = MCQ % → estimated AP score 1–5 (`ap.cuts` = % for 5/4/3/2).
const AP = (subject, cuts, sections) => ({ title: `AP ${subject} 스타일 모의고사 (객관식)`, category: 'ap', adaptive: false, ap: { subject, cuts }, sections });
EXAMS.AP_CALCAB = AP('Calculus AB', [68, 52, 40, 28], [{ key: 'noncalc', name: 'Part A · 계산기 불가', n: 30, minutes: 60 }, { key: 'calc', name: 'Part B · 그래핑 계산기', n: 15, minutes: 45 }]);
EXAMS.AP_PRECALC = AP('Precalculus', [65, 52, 40, 28], [{ key: 'noncalc', name: 'Part A · 계산기 불가', n: 28, minutes: 80 }, { key: 'calc', name: 'Part B · 그래핑 계산기', n: 12, minutes: 40 }]);
EXAMS.AP_STAT = AP('Statistics', [72, 58, 44, 30], [{ key: 'mcq', name: 'Multiple Choice', n: 42, minutes: 90 }]);
EXAMS.AP_BIO = AP('Biology', [72, 58, 44, 30], [{ key: 'mcq', name: 'Multiple Choice', n: 60, minutes: 90 }]);
EXAMS.AP_CHEM = AP('Chemistry', [72, 58, 44, 30], [{ key: 'mcq', name: 'Multiple Choice · 계산기 불가', n: 60, minutes: 90 }]);
EXAMS.AP_PSYCH = AP('Psychology', [78, 64, 50, 36], [{ key: 'mcq', name: 'Multiple Choice', n: 75, minutes: 90 }]);
EXAMS.AP_CYBER = AP('Cybersecurity', [72, 58, 44, 30], [{ key: 'mcq', name: 'Multiple Choice', n: 60, minutes: 80 }]);

/**
 * Levels / grade bands. The bank is tagged by difficulty (1-5), not by grade, so a level selects a difficulty window
 * (and, where the real test reports on a different scale per level, that scale). Windows widen automatically when a
 * section would otherwise run out of questions.
 */
const L = (key, name, grades, dmin, dmax, extra = {}) => ({ key, name, grades, dmin, dmax, ...extra });
const MAPW = [[1, 2], [1, 2], [1, 3], [1, 3], [2, 3], [2, 4], [2, 4], [3, 4], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5]]; // K, G1..G12
EXAMS.MAP.levels = MAPW.map(([lo, hi], g) => L(g === 0 ? 'k' : `g${g}`, g === 0 ? 'Kindergarten' : `Grade ${g}`, g === 0 ? '유치원(K)' : `${g}학년`, lo, hi));
EXAMS.CAT4.levels = [L('a', 'Level Pre-A / A', '만 6–8세', 1, 3), L('bc', 'Level B / C', '만 9–11세', 1, 4), L('d', 'Level D', '만 12–13세', 2, 5), L('eg', 'Level E–G', '만 14세 이상', 3, 5)];
EXAMS.COGAT.levels = [L('l78', 'Level 7–8', '1–2학년', 1, 3), L('l911', 'Level 9–11', '3–5학년', 1, 4), L('l1214', 'Level 12–14', '6–8학년', 2, 5), L('l1517', 'Level 15–17/18', '9–12학년', 3, 5)];
EXAMS.SCAT.levels = [L('elem', 'Elementary', '2–3학년', 1, 3), L('inter', 'Intermediate', '4–5학년', 2, 4), L('adv', 'Advanced', '6학년 이상', 3, 5)];
EXAMS.SSAT.levels = [L('elem', 'Elementary Level', '3–4학년', 1, 3, { scaled: { min: 300, max: 600, total: 'sum' } }), L('middle', 'Middle Level', '5–7학년', 2, 4, { scaled: { min: 440, max: 710, total: 'sum' } }), L('upper', 'Upper Level', '8–11학년', 3, 5, { scaled: { min: 500, max: 800, total: 'sum' } })];
EXAMS.ISEE.levels = [L('lower', 'Lower Level', '4–5학년 지원', 1, 3), L('middle', 'Middle Level', '6–7학년 지원', 2, 4), L('upper', 'Upper Level', '8–12학년 지원', 3, 5)];
EXAMS.SAT.levels = [L('psat89', 'PSAT 8/9', '8–9학년', 1, 3, { scaled: { min: 120, max: 720, total: 'sum' } }), L('psat10', 'PSAT/NMSQT · PSAT 10', '10–11학년', 2, 4, { scaled: { min: 160, max: 760, total: 'sum' } }), L('sat', 'SAT', '11–12학년', 2, 5, { scaled: { min: 200, max: 800, total: 'sum' } })];
EXAMS.TOEFLJ.levels = [L('p1', 'TOEFL Primary Step 1', '초등 2–4학년 (CEFR Pre-A1–A1)', 1, 2, { scaled: { min: 100, max: 109, total: 'sum' } }), L('p2', 'TOEFL Primary Step 2', '초등 4–6학년 (CEFR A1–A2)', 1, 3, { scaled: { min: 104, max: 115, total: 'sum' } }), L('std', 'TOEFL Junior Standard', '만 11–15세 (CEFR A2–B2)', 2, 5, { scaled: { min: 200, max: 300, total: 'sum' } })];
EXAMS.TOEICB.levels = [L('std', 'TOEIC Bridge L&R', '초등 고학년–중학생 · 성인 초급 (CEFR Pre-A1–B1)', 1, 4)];
// 레테: one level per age; the bank's difficulty is the age band itself (ENG 9–12세 → 1–4, 국어·수학 7–12세 → 1–6).
const KR_GRADE = { 7: '7세 (유치부)', 8: '8세 (초1)', 9: '9세 (초2)', 10: '10세 (초3)', 11: '11세 (초4)', 12: '12세 (초5)' };
EXAMS.KR_ENG.levels = [[9, 3.5], [10, 4.5], [11, 5.5], [12, 6.5]].map(([age, sr], i) => L(`a${age}`, `${age}세 영어 레테`, `SR ${sr} · 미국 ${Math.floor(sr)}학년 수준`, i + 1, i + 1, { sr, age, cap: 4 }));
EXAMS.KR_KOR.levels = [7, 8, 9, 10, 11, 12].map((age, i) => L(`a${age}`, `${age}세 국어 레테`, KR_GRADE[age], i + 1, i + 1, { age, cap: 6 }));
EXAMS.KR_MATH.levels = [7, 8, 9, 10, 11, 12].map((age, i) => L(`a${age}`, `${age}세 수학 레테`, KR_GRADE[age], i + 1, i + 1, { age, cap: 6 }));
EXAMS.WIDA.levels = [L('g1', 'Grade 1', '1학년', 1, 2), L('g23', 'Grades 2–3', '2–3학년', 1, 3), L('g45', 'Grades 4–5', '4–5학년', 2, 4), L('g68', 'Grades 6–8', '6–8학년', 2, 5), L('g912', 'Grades 9–12', '9–12학년', 3, 5)];

const GRADE_LEVELS = (g) => L(g === 0 ? 'k' : `g${g}`, g === 0 ? 'Kindergarten' : `Grade ${g}`, g === 0 ? '유치원(K)' : `${g}학년`, ...MAPW[g]);
EXAMS.STAR.levels = MAPW.map((_, g) => GRADE_LEVELS(g));
EXAMS.STARR.levels = EXAMS.STAR.levels; EXAMS.STARM.levels = EXAMS.STAR.levels;
EXAMS.IREADY.levels = MAPW.map((_, g) => GRADE_LEVELS(g));
EXAMS.TOSEL.levels = [L('ps', 'Pre-Starter', '초등 1–2학년', 1, 2, { cap: 6 }), L('st', 'Starter', '초등 3–4학년', 2, 3, { cap: 6 }), L('ba', 'Basic', '초등 5–6학년', 3, 4, { cap: 6 }), L('ju', 'Junior', '중학생', 4, 5, { cap: 6 }), L('hj', 'High Junior', '고등학생', 5, 6, { cap: 6 })];
EXAMS.KHIST.levels = [L('basic', '기본 (4–6급)', '초등 고학년–중학생', 1, 2, { cap: 2, grades3: ['4급', '5급', '6급'] }), L('adv', '심화 (1–3급)', '고등학생–성인', 3, 4, { cap: 4, grades3: ['1급', '2급', '3급'] })];
EXAMS.AMC8.levels = [L('std', 'AMC 8', '8학년 이하', 1, 3, { cap: 3 })];
EXAMS.AMC10.levels = [L('std', 'AMC 10', '10학년 이하', 1, 3, { cap: 3 })];
EXAMS.KANGAROO.levels = [['12', 'Levels 1–2', '1–2학년'], ['34', 'Levels 3–4', '3–4학년'], ['56', 'Levels 5–6', '5–6학년'], ['78', 'Levels 7–8', '7–8학년'], ['910', 'Levels 9–10', '9–10학년'], ['1112', 'Levels 11–12', '11–12학년']]
  .map(([k, name, grades], i) => L(`l${k}`, name, grades, 3 * i + 1, 3 * i + 3, { cap: 3 * i + 3, floor: 3 * i + 1, ...(i >= 2 ? { n: { math: 30 } } : {}) })); // grades 1–4 sit 24 questions, grades 5+ sit 30 (10 per tier), as on the real contest
EXAMS.SKKU.levels = ['초1', '초2', '초3', '초4', '초5', '초6', '중1', '중2', '중3', '고1', '고2']
  .map((g, i) => L(`g${i + 1}`, `${g} 성대경시`, `${{ 초: '초등', 중: '중학교', 고: '고등학교' }[g[0]]} ${g.slice(1)}학년`, 3 * i + 1, 3 * i + 3, { cap: 3 * i + 3, floor: 3 * i + 1 }));
EXAMS.NNAT.levels = [L('ab', 'Level A–B', '유치원–1학년', 1, 2), L('cd', 'Level C–D', '2–5학년', 2, 3), L('ef', 'Level E–F', '6–9학년', 3, 4), L('g', 'Level G', '10–12학년', 4, 5)];
EXAMS.OLSAT.levels = [L('ab', 'Level A–B', '유치원–1학년', 1, 2), L('cd', 'Level C–D', '2–3학년', 2, 3), L('ef', 'Level E–F', '4–8학년', 3, 4), L('g', 'Level G', '9–12학년', 4, 5)];
for (const t of ['AP_CALCAB', 'AP_PRECALC', 'AP_STAT', 'AP_BIO', 'AP_CHEM', 'AP_PSYCH', 'AP_CYBER']) EXAMS[t].levels = [L('std', `AP ${EXAMS[t].ap.subject}`, '9–12학년', 1, 3, { cap: 3 })];
EXAMS.HSPT.levels = [L('std', 'HSPT', '8학년 (9학년 입학)', 1, 3, { cap: 3 })];
EXAMS.ACT.levels = [L('std', 'ACT', '10–12학년', 1, 3, { cap: 3 })];

/** Resolve a level key (falls back to the middle level). */
export function getLevel(examType, key) {
  const lv = EXAMS[examType]?.levels || [];
  return lv.find((l) => l.key === key) || lv[Math.floor((lv.length - 1) / 2)] || { key: 'all', name: 'All', dmin: 1, dmax: 5 };
}
/** Suggest a level from a free-text grade such as "G5", "5학년", "Grade 10", "K". */
export function levelForGrade(examType, grade) {
  const lv = EXAMS[examType]?.levels || [];
  if (!lv.length || !grade) return null;
  const g = /^\s*(k|kg|kinder(garten)?|유치원)\b/i.test(grade) ? 0 : parseInt(String(grade).replace(/[^0-9]/g, ''), 10);
  if (Number.isNaN(g)) return null;
  if (['MAP', 'STAR', 'STARR', 'STARM', 'IREADY'].includes(examType)) return g === 0 ? 'k' : `g${Math.min(12, Math.max(1, g))}`;
  if (EXAMS[examType]?.category === 'kr' && lv[0].age) { // "9세" → age 9; "초3"/"3학년"/"G3" → age grade+7 (Korean school age)
    const age = /세/.test(grade) ? g : g === 0 ? 7 : g + 7;
    const ok = lv.find((l) => l.age === age) || (age < lv[0].age ? lv[0] : lv[lv.length - 1]);
    return ok.key;
  }
  if (examType === 'SKKU') { const gg = /고/.test(grade) ? g + 9 : /중/.test(grade) ? g + 6 : g; return `g${Math.min(11, Math.max(1, gg || 1))}`; }
  const ranges = { KANGAROO: [2, 4, 6, 8, 10, 12], CAT4: [2, 5, 7, 12], COGAT: [2, 5, 8, 12], SCAT: [3, 5, 12], SSAT: [4, 7, 12], ISEE: [4, 6, 12], SAT: [9, 10, 12], TOEFLJ: [4, 6, 12], TOEICB: [12], WIDA: [1, 3, 5, 8, 12], TOSEL: [2, 4, 6, 9, 12], KHIST: [8, 12], NNAT: [1, 5, 9, 12], OLSAT: [1, 3, 8, 12] }[examType] || [];
  const i = ranges.findIndex((max) => g <= max);
  return lv[i === -1 ? lv.length - 1 : i]?.key || null;
}
/** Questions in the level's difficulty window, widened one step at a time until the section can be filled. */
export function levelBank(bank, level, need) {
  const cap = level.cap || 5;
  let lo = level.dmin, hi = level.dmax, pool = bank.filter((q) => q.difficulty >= lo && q.difficulty <= hi);
  const floor = level.floor || 1;
  while (pool.length < need && (lo > floor || hi < cap)) { lo = Math.max(floor, lo - 1); hi = Math.min(cap, hi + 1); pool = bank.filter((q) => q.difficulty >= lo && q.difficulty <= hi); }
  return { pool, lo, hi };
}

export const GRACE_MS = 5000;

/** Build the initial attempt state. */
export function initialState(examType, now, levelKey, skip = []) {
  const ex = EXAMS[examType], lv = getLevel(examType, levelKey);
  let si = 0; while (si < ex.sections.length - 1 && skip.includes(ex.sections[si].key)) si++;
  return { si, qi: 0, deadline: now + ex.sections[si].minutes * 60000, diff: Math.round((lv.dmin + lv.dmax) / 2), served: [], current: null, shown: now, fixed: null, level: lv.key, ...(skip.length ? { skip } : {}) };
}
/** Position of the current section among the sections this attempt actually takes (skipped ones left out). */
export function sectionPos(examType, st) {
  const act = EXAMS[examType].sections.map((x, i) => [x, i]).filter(([x]) => !(st.skip || []).includes(x.key));
  return { pos: Math.max(1, act.findIndex(([, i]) => i === st.si) + 1), count: act.length };
}

/** Choose next question id for the current section. `bank` = [{id,difficulty}] active in section. */
export function pickNext(examType, st, bank, target = 10, lo = 1, hi = 5) {
  const ex = EXAMS[examType];
  const sec = ex.sections[st.si];
  const used = new Set(st.served);
  const pool = bank.filter((q) => !used.has(q.id));
  if (!pool.length) return null;
  if (ex.adaptive) {
    const best = Math.min(...pool.map((q) => Math.abs(q.difficulty - st.diff)));
    const cands = pool.filter((q) => Math.abs(q.difficulty - st.diff) === best);
    return cands[Math.floor(Math.random() * cands.length)].id;
  }
  // fixed forms: difficulty ramps from the bottom to the top of the level window across the section
  // tiered contests (Kangaroo, 성대경시): equal thirds of easy / medium / hard, in that order
  const want = ex.tiers && hi - lo === 2 ? lo + Math.min(2, Math.floor((st.qi * 3) / Math.max(1, target))) : lo + (st.qi * (hi - lo)) / Math.max(1, target - 1);
  const best = Math.min(...pool.map((q) => Math.abs(q.difficulty - want)));
  const cands = pool.filter((q) => Math.abs(q.difficulty - want) <= best + 0.5);
  return shuffle(cands)[0].id;
}

/**
 * Passage-based sections (reading, listening): pick whole passages and keep each passage's questions together,
 * as on the real tests, instead of scattering single questions. Difficulty still ramps across the section.
 * `pool` items carry `pk` (a passage key; null for stand-alone questions).
 */
export function pickGrouped(pool, target, lo, hi) {
  const groups = new Map();
  for (const q of shuffle(pool)) { const k = q.pk || `solo:${q.id}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); }
  const list = [...groups.values()].map((qs) => ({ qs: qs.sort((a, b) => a.difficulty - b.difficulty), d: qs.reduce((s, q) => s + q.difficulty, 0) / qs.length }));
  const ids = [];
  while (ids.length < target && list.length) {
    const want = lo + (ids.length * (hi - lo)) / Math.max(1, target - 1), left = target - ids.length;
    // prefer a passage that fits in the remaining slots, closest to the wanted difficulty
    const fits = list.filter((g) => g.qs.length <= left);
    const from = fits.length ? fits : list;
    from.sort((a, b) => Math.abs(a.d - want) - Math.abs(b.d - want) || b.qs.length - a.qs.length);
    const g = from[0]; list.splice(list.indexOf(g), 1);
    ids.push(...g.qs.slice(0, left).map((q) => q.id));
  }
  return ids;
}

/** Questions in a section for this level (a level may override the exam's default, e.g. Kangaroo grades 5+ sit 30). */
export const secN = (sec, lv) => lv?.n?.[sec.key] ?? sec.n;
export function sectionTarget(examType, si, bankSize, lv = null) {
  return Math.min(secN(EXAMS[examType].sections[si], lv), bankSize);
}

export function adaptDifficulty(diff, correct, lo = 1, hi = 5) {
  return Math.max(lo, Math.min(hi, diff + (correct ? 1 : -1)));
}

/* ---------------- scoring ---------------- */
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

export function scoreAttempt(examType, answers, levelKey, skip = []) {
  const ex = EXAMS[examType], lv = ex.levels ? getLevel(examType, levelKey) : null;
  return computeScore(examType, ex, lv, answers, skip);
}

export function levelFromPct(p) {
  return p >= 0.9 ? 6 : p >= 0.75 ? 5 : p >= 0.6 ? 4 : p >= 0.4 ? 3 : p >= 0.2 ? 2 : 1;
}

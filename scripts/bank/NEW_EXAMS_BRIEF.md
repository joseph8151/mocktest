# Brief: question banks for the new exams (round N)

MockTest Lab (repo /home/user/mocktest) is adding practice tests modeled on the FORMAT and DIFFICULTY of these real
tests. Never reproduce, paraphrase or reconstruct items from official guides, released tests, past papers or prep
books. All content is original. Your job card (in your prompt) names your exam, sections, quotas and file.

## Item schema (one JSON array per file in `scripts/bank/`; touch no other repo file)
`{ "exam_type": "...", "section": "...", "difficulty": n, "stem": "...", "choices": [...], "answer": i, "explanation": "...", "passage": "(optional)", "image_svg": "(optional)" }`
- `choices`: the number given for your exam (below), all distinct; `answer` is the 0-based index. Exactly one
  defensible answer; plausible distractors; answer positions balanced across the file.
- `passage`: shared reading text / data / 사료 / listening script. Items that share a passage use the IDENTICAL string.
  A single item may also have its own passage (e.g., a 사료 or a short text).
- Underlined text (ACT English, HSPT language, etc.): write `__words__` in the passage or stem — the site renders it
  underlined. Number tested spots in a passage as `__words__ (1)`, `(2)`, … and refer to them in the stem.
- Figures: inline SVG in `image_svg`: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H" width="W" height="H" font-family="sans-serif">`,
  W ≤ 400, font-size ≥ 13, stroke ≥ 2, black/grey + accents (#b31942, #0a1f44; NNAT may use a small palette of
  blues/yellows). Picture answer choices are strings `"svg:<svg …>…</svg>"` (≈120×120, W ≤ 160). Generate figures
  by code, verify by code that exactly one choice is correct, render with Playwright (`require('playwright')`) and look
  at ≥ 1 in 5.
- `explanation`: 1–2 sentences, in Korean for TOSEL and 한국사, English otherwise.
- Math and counting answers verified by a node script. History facts double-checked (dates, names, causes).
- Vary topics, names, numbers and contexts; no near-duplicates within your file or against other files of the same exam.
- Validate: `node scripts/passage-stats.mjs scripts/bank/<file>` must say every item is structurally valid.
- Scratch: /tmp/claude-0/-home-user-mocktest/d898e36e-7fe1-52c6-830c-3a83458ae374/scratchpad/<file stem>/ · no commits.

## Exams

### TOSEL (exam_type "TOSEL") — Korean kids' English proficiency test. 4 choices.
Difficulty = level: 1 Pre-Starter (초1–2, CEFR Pre-A1) · 2 Starter (초3–4) · 3 Basic (초5–6, A1–A2) · 4 Junior
(중학생, A2–B1) · 5 High Junior (고등학생, B1–B2) · 6 High Junior upper (B2).
- `listening` (Listening & Speaking): passage = audio script (read aloud; later recorded by a human voice). Mix by
  level: d1–2 word/sentence→best picture-description choice (text choices), short Q→best response, 2–4 turn dialogues
  (`Woman:` / `Man:` / `Boy:` / `Girl:` labels); d3–6 add longer conversations, announcements and short talks with 2
  questions each. Stems are fixed instructions such as "Choose the best response." or a question about the audio.
- `reading` (Reading & Writing): d1–2 picture-free word/sentence items (vocabulary, simple grammar, sentence
  completion, short notices); d3–6 grammar, vocabulary in context, and passages (notices, emails, stories, articles,
  charts) with 2–4 questions each.

### 한국사 (exam_type "KHIST") — 한국사능력검정시험 style. section `history`.
- d1–2 = 기본(4–6급): 초등 고학년–중학생 수준, **4 choices**. d3–4 = 심화(1–3급): 고등–성인 수준, **5 choices**.
- Era mix like the real test: 선사·고대 ≈ 20%, 고려 ≈ 16%, 조선 ≈ 30%, 근대(개항–일제강점기) ≈ 22%, 현대 ≈ 12%;
  include 문화유산, 인물, 사건 순서 배열, 사료 제시형 ("(가) 왕의 업적으로 옳은 것은?", "밑줄 그은 '이 나라'에 대한 설명으로 옳은 것은?"),
  시대 통합형. 사료/대화/연표는 `passage`에 넣고 질문은 `stem`에. Stem·choices·explanation all Korean.
- Facts must be exactly right; when a 사료 is quoted, write your own paraphrased 사료 text (no copying of exam 사료 wording).

### AMC 8 (exam_type "AMC8") and AMC 10 (exam_type "AMC10") — section `math`, **5 choices** (numbers or expressions).
Difficulty 1 = like problems 1–10 of that contest, 2 = 11–20, 3 = 21–25. Competition style (clever counting, number
theory, geometry, probability, algebra), never routine drills. Every answer computed and checked by code
(brute force where possible). Figures as SVG where the problem needs one.

### NNAT (exam_type "NNAT") — Naglieri-style nonverbal, section `nonverbal`, 4 picture choices (`svg:`).
Difficulty 1 = Level A–B (K–1) … 5 = Level G (high school). Item types: pattern completion (a large patterned design
with a missing piece), reasoning by analogy (2×2/3×3 matrix of shape transformations), serial reasoning (3×3 matrix with
a row/column sequence), spatial visualization (combining/overlaying/rotating shapes). No words or numbers in figures.
Stem: "Which answer choice best completes the design?" / "…completes the pattern?".

### OLSAT (exam_type "OLSAT") — 4 choices. Difficulty 1 = Level A–B (K–1) … 5 = Level G (10–12).
- `verbal`: verbal comprehension (antonyms, sentence completion, sentence arrangement, following directions) and
  verbal reasoning (verbal analogies, verbal classification, logical selection, inference, word/letter matrix,
  arithmetic reasoning in words). At d1 use very short spoken-style items.
- `nonverbal`: figural reasoning (figural analogies, pattern matrix, figural series, figural classification — SVG),
  quantitative reasoning (number series, numeric inference, number matrix), pictorial reasoning at d1–2 (simple SVG pictures).

### Star (exam_type "STAR") — Renaissance Star Reading / Star Math style, adaptive. 4 choices.
Difficulty ≈ grade: 1 K–1 · 2 grade 2–3 · 3 grade 4–6 · 4 grade 7–8 · 5 grade 9–12.
- `reading`: mostly short vocabulary-in-context cloze sentences ("The road was so ___ that …") and short passage
  comprehension (1 question per short passage, 1–6 sentences), plus a few word-knowledge items at d1.
- `math`: grade-level computation and application items (numbers & operations, algebra, geometry & measurement, data),
  short stems, figures where natural.

### i-Ready (exam_type "IREADY") — i-Ready Diagnostic style, adaptive. 4 choices. Difficulty ≈ grade as Star.
- `reading`: phonological awareness/phonics and high-frequency words at d1 (text-only: "Which word rhymes with …",
  "Which word has the same beginning sound as …"), vocabulary, comprehension of literature and informational text
  (passages 80–400 words by grade with 2–4 questions each).
- `math`: number & operations, algebra & algebraic thinking, measurement & data, geometry — mix of single-step and
  multi-step, figures where natural.

### HSPT (exam_type "HSPT") — Catholic high school placement test (8th graders). Difficulty 1 easy · 2 medium · 3 hard.
- `verbal`: synonyms, antonyms, analogies, verbal classification ("Which word does not belong?"), logic (three
  statements; stem ends "If the first two statements are true, the third is" with choices exactly
  `["true","false","uncertain"]` — 3 choices). Others 4 choices.
- `quantitative`: number series, geometric comparison (figure + choices like "(a) is greater than (b)"), non-geometric
  comparison, number manipulation. 4 choices.
- `reading`: passages (250–400 words) with 4–5 comprehension questions each, plus vocabulary-in-context items. 4 choices.
- `math`: concepts and problem solving (pre-algebra, algebra I, geometry, measurement, data). 4 choices.
- `language`: usage, punctuation, capitalization, spelling (choose the sentence with an error / "No mistakes"),
  composition (best combining sentence, topic sentence, transitions). 4 choices.

### ACT (exam_type "ACT") — enhanced ACT (2025+), 4 choices everywhere. Difficulty 1 easy · 2 medium · 3 hard.
- `english`: essays of 280–350 words with 5 numbered underlined spots each (`__text__ (n)`); stems like
  "(3)" for plain revisions (choice A is always "NO CHANGE") or a question ("(4) Which choice most effectively
  introduces the paragraph?"). Conventions (punctuation, grammar, sentence structure), production of writing,
  knowledge of language.
- `math`: pre-algebra through precalculus/trig and statistics, matching ACT's mix; figures where needed.
- `reading`: passages (prose fiction, social science, humanities, natural science; ~500–650 words) with 6 questions each.
- `science`: data representation, research summaries, conflicting viewpoints — each passage has an SVG table or graph
  (or two) and 6 questions answerable from the data plus basic reasoning.

# Brief: Math Kangaroo and 성대경시 question banks

MockTest Lab (repo /home/user/mocktest) is adding practice tests modeled on the FORMAT and DIFFICULTY of two real
math contests. Never reproduce, paraphrase or reconstruct items from official papers, released tests, past papers or
prep books. All content is original. Your job card (in your prompt) names your exam, level, quota and file.

## Common rules
- One JSON array in `scripts/bank/<your file>`; touch no other repo file. Scratch work in
  /tmp/claude-0/-home-user-mocktest/d898e36e-7fe1-52c6-830c-3a83458ae374/scratchpad/<file stem>/ · no commits.
- Every answer is computed and checked by a node script (brute force / enumeration wherever possible). Keep that
  script in your scratch folder and run it over the final file.
- Competition style: clever counting, patterns, logic, number sense, geometry, arrangements, age/time/money puzzles,
  digit puzzles, magic squares, paths, cubes, symmetry, weighing, calendars… Never routine drill. Vary contexts,
  names, numbers; no near-duplicates within the file (and none across levels: change themes, not just numbers).
- Exactly one defensible answer. State every assumption a careful student needs (e.g., "different digits",
  "positive whole numbers", "the figure is made of identical squares").
- Figures: inline SVG in `image_svg`:
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H" width="W" height="H" font-family="sans-serif">`,
  W ≤ 400, font-size ≥ 13, stroke ≥ 2, black/grey + accents (#b31942, #0a1f44). Generate figures by code, check by
  code that the figure matches the stem (counts, lengths, labels), render with Playwright (`require('playwright')`,
  deviceScaleFactor 1) and LOOK at ≥ 1 in 4. Use figures wherever the real contest would (often at lower levels).
- `explanation`: 1–3 sentences showing the key idea and the result; never refer to a choice by its letter/position.
- Difficulty tiers inside your level: tier 1 = easy opener, tier 2 = medium, tier 3 = hard closer for that level.
  Write about one third per tier. The difficulty number is given in your job card per tier.
- Validate: `node scripts/passage-stats.mjs scripts/bank/<file>` must say every item is structurally valid.
- Final message: counts per tier, topics covered, anything you are unsure about.

## Math Kangaroo (exam_type "KANGAROO", section "math") — English stems
Levels: 1–2, 3–4, 5–6, 7–8, 9–10, 11–12 (US grades). Real test: 75 minutes, 5 choices, thirds worth 3/4/5 points.
Item schema: `{ "exam_type": "KANGAROO", "section": "math", "difficulty": d, "stem": "...", "choices": [5 strings], "answer": i, "explanation": "...", "image_svg": "(optional)" }`
- Exactly **5 choices**. Numeric choices in ASCENDING order (the site keeps Kangaroo choices in the given order);
  non-numeric choices (shapes as `"svg:<svg …>"` pictures ≈120×120, words, expressions) in any sensible order.
  Answer positions spread over all five across the file.
- Levels 1–2 and 3–4: very short stems a young child can read, lots of picture problems (counting pieces, which
  piece fits, folding, mirror, paths, balances with pictures, clocks, simple patterns). Small numbers.
- Level 5–6 / 7–8: logic, number puzzles, area/perimeter with grids, nets of cubes, counting, fractions, ratios.
- Level 9–10 / 11–12: algebra, number theory, geometry (angles, areas, circles, 3D), combinatorics, probability,
  functions — Kangaroo flavour (elegant, short, an "aha"), never textbook exercises.

## 성대경시 (exam_type "SKKU", section "math") — 한국어 문항, 단답형 주관식
성균관대 전국 수학 학력경시 스타일: 학년별 30문항, 90분, 모든 문항 단답형(답은 자연수 또는 0). Levels: 초1 … 초6, 중1, 중2, 중3.
Item schema: `{ "exam_type": "SKKU", "section": "math", "difficulty": d, "kind": "num", "stem": "...", "choices": ["<정답>"], "explanation": "..." , "image_svg": "(optional)" }`
- `choices` holds ONLY the correct answer as a string of a whole number (0–99999), no units, no commas. No `answer` field.
  The stem must make clear exactly what number to write (e.g., "…모두 몇 개입니까?", "…의 값을 구하시오.",
  "답은 분모와 분자의 합으로 쓰시오" when the natural answer is a fraction).
- 학년 교육과정 범위 안에서 출제하되 심화·사고력 수준(경시): 수와 연산, 도형, 측정, 규칙성, 자료와 가능성,
  문제해결(경우의 수, 논리, 퍼즐). 초1–2는 짧고 쉬운 문장, 그림 활용. 중1–3은 해당 학년 수학(정수·방정식·함수·
  도형의 성질·확률 등) 심화.
- 문장은 자연스러운 한국어, 맞춤법·띄어쓰기 정확히. 해설도 한국어.

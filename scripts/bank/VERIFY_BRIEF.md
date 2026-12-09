# Brief: blind verification of a bank file (rounds D and N)

You are an independent reviewer. A different writer produced the bank file you are given. Find every item a student
could not answer with exactly one defensible choice, and anything else that must not ship.

## Procedure (do not look at answers/explanations until step 3)
1. Read the items blind: `node scripts/blind-view.mjs <bank.json> <start> <count>` (prints passages, stems and
   choices without answers). Items with `[FIGURE …]` or `[PICTURE CHOICE …]`: render that item's `image_svg` and its
   `svg:` choices and LOOK at them (Playwright + Chromium are installed: `require('playwright')`, deviceScaleFactor 1;
   put small helper scripts in /tmp/claude-0/-home-user-mocktest/d898e36e-7fe1-52c6-830c-3a83458ae374/scratchpad/verify-<file stem>/).
   For large figure files, render every figure item into contact sheets (many per screenshot) rather than one by one.
   Solve every item yourself. For math, compute (script any counting or arithmetic).
2. Save your answers as JSON `{ "0": "B", "1": "A", "7": "32", … }` (letters A–E for multiple choice, the number for
   `kind:"num"`) and run `node scripts/compare-blind.mjs <bank.json> <answers.json>`.
3. Only now open the key for the items that disagree and decide, item by item: key wrong, item ambiguous (two
   defensible answers / missing information / figure does not match the text), or you were wrong.
4. Also flag (even if you agreed with the key): factual errors in passages or explanations (history and science facts
   especially), a figure inconsistent with its stem, wrong difficulty for the stated level (see the family brief),
   anything that looks copied from a real published test, broken passage grouping (items of one passage must share
   the identical passage string), and anything inappropriate for children.
   Also list (do not drop) every explanation that names a choice by POSITION ("the first choice", "choice B",
   "the last two sentences" when they mean answer options): choices are shuffled when the site is built, so those
   explanations become wrong. Quote the index and the explanation in your final message.
Family briefs with the level meaning of each difficulty: scripts/bank/US_EXPANSION_BRIEF.md, TOEICB_BRIEF.md,
KR_ENG_EXPANSION_BRIEF.md, KR_EXPANSION_BRIEF.md, NEW_EXAMS_BRIEF.md, KANGAROO_SKKU_BRIEF.md.

## Output
- Write `scripts/bank/<same name>.drop.json`: a JSON array of the item INDICES that must not be used. For a passage
  problem, drop every item of that passage. Do not edit the bank file itself and touch no other repo file. Do not commit.
- Final message: agreement count (x / n), every dropped index with a one-line reason, minor issues not dropped.

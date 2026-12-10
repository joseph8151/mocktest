# Brief: AP multiple-choice question banks

MockTest Lab (repo /home/user/mocktest) is adding practice tests modeled on the FORMAT, CONTENT OUTLINE and
DIFFICULTY of the multiple-choice sections of AP exams (May 2027 format). Never reproduce, paraphrase or reconstruct
items from College Board released exams, practice exams, AP Classroom, CEDs' sample questions, textbooks or prep
books. All content is original. Your job card (in your prompt) names your exam, section, units, quota and file.

## Common rules
- One JSON array in `scripts/bank/<your file>`; touch no other repo file. Scratch work in
  /tmp/claude-0/-home-user-mocktest/d898e36e-7fe1-52c6-830c-3a83458ae374/scratchpad/<file stem>/ · no commits.
  Write the file progressively (batches) so partial work is saved.
- Item schema: `{ "exam_type": "AP_…", "section": "…", "difficulty": 1|2|3, "stem": "...", "choices": [4 strings],
  "answer": i, "explanation": "...", "passage": "(optional shared stimulus)", "image_svg": "(optional)" }`
- Exactly **4 choices** (A–D), all plausible, parallel in form, built from real misconceptions/common errors.
  No "all of the above"/"none of the above". Spread the correct position evenly over A–D across the file.
  Numeric choices in ascending order.
- Difficulty: 1 = easy, 2 = medium, 3 = hard (for an AP student). Write about 30% / 40% / 30%.
- AP style: application, analysis and reasoning — scenarios, data, experiments, graphs, tables, models — not bare
  recall. Match the course's units and their exam weightings (your job card). Use current AP terminology.
- Exactly one defensible answer; state every needed assumption. Every quantitative answer is computed and checked by
  a node (or python) script kept in your scratch folder; run it over the final file.
- `explanation`: 1–3 sentences: why the key is right (and, where useful, the trap in the most tempting wrong choice),
  never referring to a choice by its letter/position.
- Stimulus sets: up to ~25% of items may share a `passage` (data table, experiment, article excerpt, code, log) with
  2–3 questions each; each question must be answerable from that passage alone. Identical passage text within a set.
- Figures: inline SVG in `image_svg` (graphs, diagrams, data displays, structures):
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 W H" width="W" height="H" font-family="sans-serif">`,
  W ≤ 400, font-size ≥ 13, stroke ≥ 2, black/grey + accents (#b31942, #0a1f44). Generate by code, check by code
  that the figure matches the stem, render with Playwright (`require('playwright')`, deviceScaleFactor 1) and LOOK at
  every figure. Tables may also be written in the passage/stem as plain text rows.
- Math notation: plain Unicode (x², √, π, ≤, ∫, f′(x), lim x→a, ln, e^x written as eˣ or e^(2x)). Keep it readable.
- No near-duplicates within your file; vary contexts, numbers, organisms, scenarios. Avoid themes that are only a
  renumbering of another item.
- Validate: `node scripts/passage-stats.mjs scripts/bank/<file>` must say every item is structurally valid.
- Final message: counts per difficulty and per unit, anything you are unsure about.

## Exams (exam_type / section)
- **AP Calculus AB** — `AP_CALCAB`. Sections: `noncalc` (Part A, no calculator: exact values, algebraic/graphical
  reasoning) and `calc` (Part B, graphing calculator required/allowed: numerical derivatives/integrals, solving,
  tables, contextual rates — answers given as decimals to 3 places where appropriate; items must be solvable with
  Desmos). Units: 1 Limits & Continuity 10–12% · 2 Differentiation: Definition & Fundamental Properties 10–12% ·
  3 Composite, Implicit & Inverse Functions 9–13% · 4 Contextual Applications of Differentiation 10–15% ·
  5 Analytical Applications of Differentiation 15–18% · 6 Integration & Accumulation of Change 17–20% ·
  7 Differential Equations 6–12% · 8 Applications of Integration 10–15%.
- **AP Precalculus** — `AP_PRECALC`. Sections `noncalc` and `calc` as above. Units assessed: 1 Polynomial & Rational
  Functions 30–40% · 2 Exponential & Logarithmic Functions 27–40% · 3 Trigonometric & Polar Functions 30–35%.
  (Unit 4 is not assessed — do not write Unit 4 items.)
- **AP Statistics** (revised course, 2027 exam) — `AP_STAT`, section `mcq`. 4 choices. Units: 1 Exploring
  One-Variable Data & Collecting Data 20–30% · 2 Probability, Random Variables & Probability Distributions 15–25% ·
  3 Inference for Categorical Data (proportions; chi-square for two-way tables) 15–25% · 4 Inference for Quantitative
  Data (means) 10–20% · 5 Regression 10–20%. Avoid geometric distribution, chi-square goodness-of-fit and inference
  for slope (status uncertain in the revised course). Use calculator-style outputs (z, t, p-values) correctly.
- **AP Biology** — `AP_BIO`, section `mcq`. Units: 1 Chemistry of Life 8–11% · 2 Cell Structure & Function 10–13% ·
  3 Cellular Energetics 12–16% · 4 Cell Communication & Cell Cycle 10–15% · 5 Heredity 8–11% · 6 Gene Expression &
  Regulation 12–16% · 7 Natural Selection 13–20% · 8 Ecology 10–15%. Heavy on experimental design, data analysis,
  graphs, chi-square, Hardy–Weinberg, models.
- **AP Chemistry** — `AP_CHEM`, section `mcq`. Units: 1 Atomic Structure & Properties 7–9% · 2 Compound Structure &
  Properties 7–9% · 3 Properties of Substances & Mixtures 18–22% · 4 Chemical Reactions 7–9% · 5 Kinetics 7–9% ·
  6 Thermochemistry 7–9% · 7 Equilibrium 7–9% · 8 Acids & Bases 11–15% · 9 Thermodynamics & Electrochemistry 7–9%.
  Calculations must be doable by hand (no calculator on the real MCQ section; nice numbers). Particulate diagrams,
  PES, titration curves, data tables welcome.
- **AP Psychology** (2025 redesign) — `AP_PSYCH`, section `mcq`. Units (each 15–25%): 1 Biological Bases of Behavior ·
  2 Cognition · 3 Development & Learning · 4 Social Psychology & Personality · 5 Mental & Physical Health. The redesign
  stresses applying concepts to scenarios and reading research (methods, variables, data, ethics) — include
  research-method / data-interpretation items in every unit. DSM-5-TR terminology.
- **AP Cybersecurity** (new; first exam May 2027) — `AP_CYBER`, section `mcq`. Skill categories tested: Analyze Risk,
  Mitigate Risk, Detect Attacks (each 25–40%). Units: 1 Cyber threats, risk & the adversarial mindset · 2 Physical &
  human-centred security (social engineering, access) · 3 Securing Networks · 4 Securing Devices · 5 Securing
  Applications & Data. Scenario-based: logs, packet/firewall rules, access-control tables, password policies, CIA
  triad, risk matrices, encryption/hashing concepts, authentication, incident detection. Defensive focus only — no
  operational attack instructions.

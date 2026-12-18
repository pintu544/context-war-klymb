# AI usage log

This log summarizes the work process without reconstructing or inventing chat transcripts.

## Steering decisions

- Selected Problem 1, Context War, based on its explicit machine contract and deterministic scoring surface.
- Locked a minimal-proof response contract: one decision enum plus one to five distinct document IDs from the packet.
- Kept the engine deterministic and dependency-free so API decisions remain reproducible.
- Used clearly fictional demo organizations and records; disclosed the in-window build and AI assistance.

## Build rounds

- **Specification:** worked from the approved brief and `spec/SPEC.md`, `spec/DESIGN.md`, and `spec/TASKS.md`.
- **Codex implementation:** built input normalization, authority classification, criteria/fact extraction, evidence selection, the Next.js API route, bilingual demo UI, tests, and project documentation.
- **Review rounds:** independent code reviews checked engine rules, API evidence handling, and UI state/accessibility. Findings and fixes are recorded below.

## Review findings and fixes

- The engine review found that WhatsApp correction claims could be treated as official and that trailing punctuation could prevent supersession. The engine now prioritizes unofficial-source cues and parses punctuation-safe document IDs; regression tests cover both.
- The API review found a map-key/document-ID mismatch when map values also contained an `id`. Map keys are now canonical, with a route smoke check confirming consistent evidence IDs.
- The UI review found stale evidence could remain visible after changing packets or a failed request, and custom type labels could contradict the detected authority. Packet changes now clear prior results, in-flight case buttons are disabled, and badges show the detected authority. Remaining chrome labels and demo names are translated in Hindi mode.
- Final checks: 18 engine tests passed, the optimized production build succeeded, the Impeccable detector returned no findings, and production HTTP checks confirmed the demo response, map input, malformed JSON fallback, and page response.
- Browser screenshot tooling was unavailable in this workspace. The page was checked through the production server-rendered HTML and HTTP responses; no visual screenshot review is claimed.

## Fix round — Claude review findings

- Read `/tmp/cw-claude-review.log` in full. The review reported A1–A6 and additional parsing/evidence issues, while noting that its repros had been traced by hand and not executed. I treated those as reported findings and added executable regressions rather than describing the review as a test run.
- Updated `lib/engine.js` to prioritize draft and unofficial-source classification, read authority metadata aliases and snake_case values, distinguish student corrections from policy corrigenda, constrain supersession to authoritative sources, resolve same-company dated policy versions, and prevent unresolved policy wording from silently producing eligibility.
- Expanded criterion and fact parsing for CGPA variants, school percentage labels, attendance, branch lists, graduation batches, age, credits, backlog counts/history, correction endpoints, and parenthesized CGPA notes. Conflicts now return insufficient information unless a proven failing criterion independently establishes ineligibility. Evidence includes only policies and facts used in the decision.
- Added engine regressions for A1–A6, the reported parsing and minimal-evidence cases, and the two requested probes: 60% throughout academics and no history of arrears. The statement demo still returns exactly `[D1, D3, D5]`.
- Verification in this round: `npm test` passed (28 tests); `npm run build` completed successfully. No route change, deploy, or commit was made.

## Fix round — Claude review round 2

- Read `/tmp/cw-claude2.log` in full and addressed B1–B5 plus the company-specific corrigendum finding.
- Updated authority classification so explicit final policy wording takes precedence over incidental draft/tentative/rumour discussion, and unofficial classification requires an attributed nonofficial source.
- Bound correction endpoints to the field named in the correction. Corrigenda now replace older criteria for revised fields, and a company-named corrigendum is limited to that company.
- Company questions now exclude other companies' policies when no match exists; unscoped corrigenda attach only when a matching or generic base policy is present.
- Tightened branch extraction to recognized branch names, corrected maximum-age direction and batch-range end-year facts, and added experience criteria/fact extraction with clause-level unparsed-requirement checks.
- Added focused regressions for each reported behavior and retained the exact demo proof `[D1, D3, D5]`.
- Verification requested for this round: `npm test` and `npm run build`. No deploy or commit was made.
- Final verification completed: `npm test` passed (37 tests), `npm run build` succeeded, and the demo regression returns exactly `[D1, D3, D5]`.

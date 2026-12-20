# Context War

**Live demo:** https://context-war-klymb.vercel.app

A deterministic, minimal-proof eligibility agent built for Klymb Vibe Code Problem 1. It compares final policy requirements with supported student facts, then returns a decision and the smallest useful set of document IDs. The interface labels all demo records as fictional.

## Run locally

```sh
npm install
npm run dev
```

Open http://localhost:3000. Run checks with `npm test` and `npm run build`; start the production server with `npm start` after building.

## API

`POST /api/context-war` accepts JSON aliases for case ID (`caseId`, `case_id`, `id`), question (`question`, `query`), and documents (`documents`, `docs`, `records`, `packet`). Documents may be an array or an object map. Document IDs accept `id`, `docId`, `documentId`, or `name`; text accepts `text`, `content`, `body`, or `description`.

```json
{
  "caseId": "nexa-demo",
  "question": "Is the student eligible for Nexa?",
  "documents": [
    {"id":"D1","text":"Nexa requires a CGPA of at least 7.0 and zero active backlogs."},
    {"id":"D3","type":"official record","text":"Registrar official record: CGPA is 7.2."},
    {"id":"D5","type":"official record","text":"Placement office record: no active backlogs."}
  ]
}
```

Response contains only the decision enum and one to five distinct evidence IDs present in the input:

```json
{"decision":"eligible","evidence":["D1","D3","D5"]}
```

Malformed or empty requests degrade to `insufficient_info`. If no document ID exists at all, `D1` is the contract's last-resort evidence. `GET /api/context-war` returns a short usage note.

## How decisions work

The pure `decide()` engine in `lib/engine.js` normalizes common input aliases, classifies policy and records by explicit authority cues, ignores drafts when a final policy exists, and removes explicitly superseded documents. It extracts supported eligibility criteria and student facts from final policies and official records/corrections. Unofficial messages do not prove facts. A correction replaces an earlier fact for the same field; disagreeing official records cause `insufficient_info`. A proven failure returns the policy plus the failing fact; a complete pass returns policy first, then fact IDs. Evidence is deduplicated and capped at five. The client displays its decision from the API response; its local trace is explanatory only.

This is a compact hackathon rules engine, not a general legal or natural-language reasoning system. Unrecognized or ambiguous language should be treated as missing evidence, not as a verified fact.

## Disclosure

Built in-window on 18 Dec 2026 with AI tools. No pre-built code was reused. All people, organizations, and student records shown in the demo are fictional.

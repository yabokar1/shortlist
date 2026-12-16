# AGENTS.md

Onboarding for a coding agent working on Shortlist. The problem is in [intent.md](intent.md). The design is in [spec.md](spec.md). Do not restate them here.

## Stack

Node 22, TypeScript, `node:sqlite`, Redis, Vitest. No web framework.

## Commands

- `npm test`
- `npm run typecheck`
- `npm start` serves the desk on `127.0.0.1:4174`

## Rules

- Rank and draft stay pure. Do not import Redis, SQLite, or `fetch` from `src/rank` or `src/apply/draft.ts`.
- Do not add a status that sends an application.
- Do not add a job source that needs a login.
- A new resume claim needs a fact in `data/profile.json` copied from the resume, and a lexicon entry. The profile test is the check.
- Remotive cards keep `sourceLabel: "Remotive"` and the posting URL. Do not fetch a source more than once per 360 minutes.
- The model may rephrase `rationale`. It must not be the source of `score` or `band`.

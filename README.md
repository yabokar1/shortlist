# Shortlist

A job desk for one resume. It searches public boards on a schedule, ranks each posting against the resume, says what not to add, and drafts a letter. You read it. You send it.

The writing course this replaces was a gallery of prompts, a Stripe plan, and a history table. Shortlist keeps the part that was useful: a saved run you can read again. The search, the rank, and the letter are the product.

The build order is the one in Shaikh Quader’s *AI Architect’s Playbook*: [intent.md](intent.md), then [spec.md](spec.md), then code. [AGENTS.md](AGENTS.md) is the short onboarding note.

## What it will not do

- Log into LinkedIn, Indeed, or any other board.
- Fill an application or click Apply.
- Send the letter. “I’ll send this” means you will. There is no submitted state.
- Add a tool, a year count, or an employer that is not already on the resume.

## How a rank is decided

The score is a rules engine in `src/rank/score.ts`. It is not a model’s opinion.

- A named skill counts when a role bullet contains it. The card cites that bullet.
- A skill that is only on the skills list, such as Redis, Java, or LangChain, is a weaker match and stays out of the letter. The note says the resume does not yet tell that story.
- A tool the resume does not have, such as React or Kubernetes, becomes a line that says not to add it.
- Full-time time is counted from Tectmind (May 2024) through Mueller. Internships are not folded into that number. A posting that asks for 8+ years is told so, and the letter is not given a bigger number.
- Citizenship or a security clearance screens the posting out. The resume states neither.
- Work authorization the resume does not state is a flag, not a guess.

If `OPENAI_API_KEY` or `GEMINI_API_KEY` is set in `.env`, the desk can rephrase that explanation. The score and the band stay on the rules. Copy `.env.example` to `.env` and put the key there. Do not paste a key into a chat.

## Boards

| Source | What you see on the card |
| --- | --- |
| Remotive | The name Remotive and the original posting URL |
| Remote OK | The name Remote OK and the posting URL |
| Arbeitnow | The name Arbeitnow and the posting URL |

Remotive asks callers to credit them, to link to the original URL, and not to fetch more than about four times a day. Shortlist will not fetch a board again inside six hours. Re-rank reads the postings already saved in SQLite and does not call the boards.

Passed jobs stay passed. That memory is in Redis, along with saves, the schedule, and the skip phrases.

## Run

Node 22 and Redis on `127.0.0.1:6379`.

Open the site from the link in Grok Build after you confirm the publish. On your own machine:

```bash
npm install
npm test
npm run dev
```

The local desk is http://127.0.0.1:4174. `npm run build` then `npm start` runs the production server. Redis is optional. Without it, saves last until the process stops.

The resume the ranker is allowed to use is `data/profile.json`. Edit that file when the resume changes, then re-rank. A test fails if a fact names a skill the lexicon does not know.

The desk binds to localhost only.

# Spec: Shortlist

Written from [intent.md](intent.md) before the code. The section list follows the spec shape in Shaikh Quader’s *AI Architect’s Playbook* (intent, then API, data, architecture, errors, tests, and local setup).

The Udemy writing app is a brownfield reference for shape only: a form, a saved run, and a result you can read again. Its prompt gallery, Stripe checkout, Clerk, and Mongo history are not part of this product.

## MVP

1. Load the resume as structured facts in `data/profile.json`.
2. Search Remotive, Remote OK, and Arbeitnow.
3. Rank every posting with a rules engine. A model may rephrase the explanation. It may not change the score or add a fact.
4. Remember seen jobs, saves, passes, and the schedule in Redis.
5. Store postings, ranks, drafts, and runs in SQLite.
6. Draft a letter from role bullets only, and require a review before it can be marked ready to send.
7. Run the search on a schedule, no more than four board fetches a day.

Out of scope: login on a job board, a browser that fills an application, sending mail, paying for a plan, accounts for anyone else.

## Requirements

- Every overlap cites a fact id that exists on the profile.
- A cover letter contains role bullets only. A skills-list match is advice, not a sentence in the letter.
- Advice that names a missing tool tells him not to add it.
- Full-time months are counted from the resume dates. Internships are not added into that number.
- A posting that requires citizenship or a security clearance is screened out. The resume states neither.
- Work authorization that the resume does not state is a flag, not a guess.
- Passed jobs stay passed.
- Remotive listings show the source name and the original URL. The client fetches Remotive at most four times a day.
- “Approved” means he will send it. The server has no submitted state.

## API

Base URL is the local server. Bodies are JSON.

### `GET /api/state`

The desk: profile summary, schedule, last run, Redis counts, and jobs in `interview` and `stretch`.

```json
{
  "jobs": [
    {
      "id": "remotive:123",
      "title": "Junior Software Engineer",
      "company": "Example",
      "source": "remotive",
      "sourceLabel": "Remotive",
      "url": "https://remotive.com/remote-jobs/example",
      "score": 80,
      "band": "interview",
      "feedback": null
    }
  ]
}
```

`GET /api/state?band=screened` adds screened-out jobs.

### `POST /api/runs`

```json
{ "refresh": false }
```

`refresh: false` re-ranks SQLite and does not call a board. `refresh: true` fetches boards unless that source was fetched inside the minimum interval (360 minutes). Response is the run record: counts, skipped sources, and errors from sources that failed. One failed source does not cancel the others.

### `PUT /api/preferences`

```json
{ "exclude": ["unpaid"], "locations": ["Canada", "Remote"] }
```

Stored in Redis. An exclude phrase screens a posting out on the next rank.

### `GET /api/jobs/:id`

Posting text, overlaps, gaps, resume moves, flags, and the draft if one exists.

### `POST /api/jobs/:id/read`

Reads the public `https` page once and stores the text beside the API description. Refuses non-https, localhost, and private addresses. Does not log in.

### `POST /api/jobs/:id/draft`

Builds the letter. `409` when the band is `screened-out`.

### `POST /api/jobs/:id/review`

```json
{ "status": "approved", "confirmed": true }
```

`approved` requires `confirmed: true`. `discarded` does not. Any other status, including `submitted`, is `400`.

### `POST /api/jobs/:id/feedback`

```json
{ "decision": "save" }
```

`save` or `pass`.

### `POST /api/jobs/:id/explain`

If `OPENAI_API_KEY` or `GEMINI_API_KEY` is set, asks that model to rephrase the rules explanation. The response always includes `scoreSource: "rules"`. If no key is set, or the call fails, `narrationSource` is `rules`.

## Data model

SQLite (`data/shortlist.sqlite`):

| Table | Key | Columns |
| --- | --- | --- |
| postings | id | source, title, company, location, url, description, page_text, tags, salary, published_at, first_seen_at |
| ranks | posting_id | score, band, detail_json, ranked_at |
| drafts | posting_id | status, body_json, updated_at |
| runs | id | started_at, finished_at, found, ranked, detail_json |

Redis, prefix `shortlist:`:

| Key | Type | Holds |
| --- | --- | --- |
| `shortlist:seen` | set | posting ids |
| `shortlist:feedback` | hash | id → `save` or `pass` |
| `shortlist:fetchedAt` | hash | source → ISO time |
| `shortlist:preferences` | string | JSON |
| `shortlist:schedule` | string | JSON `{ intervalMinutes, lastRunAt, nextRunAt }` |

Profile facts live in `data/profile.json`, not in SQLite, so a resume edit is a file edit.

### Rank object

```ts
type Rank = {
  score: number
  band: "interview" | "stretch" | "screened-out"
  blocked: string[]
  overlaps: { skill: string; factId: string; org: string; evidence: string; kind: "bullet" | "skills-line"; inLead: boolean }[]
  gaps: { term: string; advice: string }[]
  flags: { id: string; text: string }[]
  resumeMoves: string[]
  rationale: string[]
}
```

### Score

Start at 10. Add 7 for each matched skill that has a role bullet, or 3 when it is only on the skills list, up to 8 skills. Add 12 when the title is junior, new grad, associate, early-career, or entry-level. Add 8 when the title is software, backend, full stack, developer, or SDET. Add 8 when the location text contains a preferred place (default Canada and Remote). Subtract 28 for staff or principal in the title, else 18 for senior, else 8 for tech lead. Subtract 12 when the posting’s minimum years is at least three more than his full-time years. Subtract 8 when the posting is United States only. Clamp to 0–100.

`interview`: no block, the posting’s location is empty, worldwide, or one of the preferred places, the title is not staff or principal, at least two bullet overlaps, score at least 58. A named place outside that list stays `stretch` and loses 16 points.

`stretch`: no block, and at least one overlap or a score of 24 or more.

Otherwise `screened-out`. A block forces `screened-out`.

Full-time months use inclusive start and end months. The month a later full-time role starts is not counted twice. Internships and the education lines are excluded. “Present” is the clock passed into the function.

## Architecture

```
app.ts routes
  search/run.ts     boards → postings
  rank/score.ts     pure rules
  apply/draft.ts    letter from bullets
  apply/page.ts     public https read
  memory/redis.ts   seen, feedback, schedule, preferences
  store/sqlite.ts   postings, ranks, drafts, runs
  explain.ts        optional model rephrase
```

The ranker and the drafter do not import Redis, SQLite, or a network client. Tests use a memory store and a memory Redis stand-in.

## Errors

| Case | Response |
| --- | --- |
| Unknown job | 404 |
| Redis down | 503 `redis_unavailable` on memory routes. Saved jobs still load. |
| Board HTTP failure | That source is named on the run. Other sources continue. |
| Draft on a screened-out job | 409 |
| Review status other than approved or discarded | 400 |
| Approve without `confirmed: true` | 400 |
| Page URL not public https | 400, page text unchanged |
| Model call fails | Rank is unchanged. Narration source stays `rules`. |

## Testing

Business rules are tested with no database and no network:

- A junior Canada posting that names the Tectmind stack is `interview` and cites Tectmind bullets.
- A staff posting that requires U.S. citizenship and a Secret clearance is `screened-out`.
- React and Kubernetes become gaps that say not to add them. Redis, when it hits, cites the skills list and stays out of the letter.
- The letter’s evidence sentences are exact bullet text. Gap terms do not appear in the letter.
- `submitted` is rejected.
- Private and non-https URLs are rejected.
- A pass stays out of the next shortlist.
- A second refresh inside 360 minutes does not call the board fetcher.

## Local setup

Node 22. Redis on `127.0.0.1:6379`. No API key required.

```bash
npm install
npm test
npm start
```

Open `http://127.0.0.1:4174`. Optional keys go in `.env`, which is not committed: `OPENAI_API_KEY` or `GEMINI_API_KEY`, and `REDIS_URL` if Redis is not local.

## Plan and risks

Build order: profile and ranker, then draft, then search and stores, then the desk, then the optional model sentence.

| Risk | What the code does about it |
| --- | --- |
| A model invents a job or a tool | The score is computed before the model runs. The letter is built from fact ids. The model is asked to rephrase and is ignored if the call fails. |
| Auto-apply breaks board terms and sends an unread letter | No submit path. |
| Remotive rate limit | Six-hour minimum per source, attribution on every card. |
| LinkedIn needs a logged-in browser | Not a source. |
| German or off-target boards | Title filter keeps software roles. |
| Resume edits drift from the lexicon | A test fails if `profile.json` names a skill the lexicon does not know. |

## Attribution

Job text stays attached to the board it came from. Remotive requires the original URL and the name Remotive, and asks callers to fetch at most about four times a day. Remote OK and Arbeitnow cards name their source and link to the posting.

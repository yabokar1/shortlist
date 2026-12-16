import type { DraftBody, Posting, Rank, Source } from "../types.js"
import { sql } from "../lib/db.js"
import type { JobStore, RunRecord, StoredJob } from "./types.js"

type PostingRow = {
  id: string
  source: Source
  title: string
  company: string
  location: string
  url: string
  description: string
  page_text: string | null
  tags: string
  salary: string | null
  published_at: string | null
  detail_json: string | null
}

export class PgJobStore implements JobStore {
  async upsertPostings(postings: Posting[], seenAt: string) {
    for (const posting of postings) {
      await sql(
        `insert into postings (id, source, title, company, location, url, description, tags, salary, published_at, first_seen_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         on conflict (id) do update set
           title = excluded.title,
           company = excluded.company,
           location = excluded.location,
           url = excluded.url,
           description = excluded.description,
           tags = excluded.tags,
           salary = excluded.salary,
           published_at = excluded.published_at`,
        [
          posting.id,
          posting.source,
          posting.title,
          posting.company,
          posting.location,
          posting.url,
          posting.description.slice(0, 20000),
          JSON.stringify(posting.tags),
          posting.salary,
          posting.publishedAt,
          seenAt
        ]
      )
    }
  }

  async listJobs(): Promise<StoredJob[]> {
    const rows = await sql<PostingRow>(
      `select p.id, p.source, p.title, p.company, p.location, p.url, p.description, p.page_text, p.tags, p.salary, p.published_at, r.detail_json
       from postings p
       left join ranks r on r.posting_id = p.id
       order by p.first_seen_at desc`
    )
    return rows.map(hydrate)
  }

  async get(id: string): Promise<StoredJob | null> {
    const rows = await sql<PostingRow>(
      `select p.id, p.source, p.title, p.company, p.location, p.url, p.description, p.page_text, p.tags, p.salary, p.published_at, r.detail_json
       from postings p
       left join ranks r on r.posting_id = p.id
       where p.id = $1`,
      [id]
    )
    return rows[0] ? hydrate(rows[0]) : null
  }

  async saveRank(id: string, rank: Rank, at: string) {
    await sql(
      `insert into ranks (posting_id, score, band, detail_json, ranked_at)
       values ($1, $2, $3, $4, $5)
       on conflict (posting_id) do update set
         score = excluded.score,
         band = excluded.band,
         detail_json = excluded.detail_json,
         ranked_at = excluded.ranked_at`,
      [id, rank.score, rank.band, JSON.stringify(rank), at]
    )
  }

  async setPageText(id: string, text: string) {
    await sql("update postings set page_text = $1 where id = $2", [text, id])
  }

  async saveDraft(id: string, draft: DraftBody, at: string) {
    await sql(
      `insert into drafts (posting_id, status, body_json, updated_at)
       values ($1, $2, $3, $4)
       on conflict (posting_id) do update set
         status = excluded.status,
         body_json = excluded.body_json,
         updated_at = excluded.updated_at`,
      [id, draft.status, JSON.stringify(draft), at]
    )
  }

  async getDraft(id: string): Promise<DraftBody | null> {
    const rows = await sql<{ body_json: string }>("select body_json from drafts where posting_id = $1", [id])
    return rows[0] ? (JSON.parse(rows[0].body_json) as DraftBody) : null
  }

  async saveRun(run: RunRecord) {
    await sql(
      `insert into runs (id, started_at, finished_at, found, ranked, detail_json)
       values ($1, $2, $3, $4, $5, $6)`,
      [run.id, run.startedAt, run.finishedAt, run.found, run.ranked, JSON.stringify(run.detail)]
    )
  }

  async lastRun(): Promise<RunRecord | null> {
    const rows = await sql<{ id: string; started_at: string; finished_at: string; found: number; ranked: number; detail_json: string }>(
      "select id, started_at, finished_at, found, ranked, detail_json from runs order by finished_at desc limit 1"
    )
    const row = rows[0]
    if (!row) return null
    return {
      id: row.id,
      startedAt: row.started_at,
      finishedAt: row.finished_at,
      found: row.found,
      ranked: row.ranked,
      detail: JSON.parse(row.detail_json) as RunRecord["detail"]
    }
  }
}

function hydrate(row: PostingRow): StoredJob {
  return {
    pageText: row.page_text,
    rank: row.detail_json ? (JSON.parse(row.detail_json) as Rank) : null,
    posting: {
      id: row.id,
      source: row.source,
      title: row.title,
      company: row.company,
      location: row.location,
      url: row.url,
      description: row.description,
      tags: JSON.parse(row.tags) as string[],
      salary: row.salary,
      publishedAt: row.published_at
    }
  }
}

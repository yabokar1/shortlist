import { DatabaseSync } from "node:sqlite"
import type { DraftBody, Posting, Rank, Source } from "../types.js"
import type { JobStore, RunRecord, StoredJob } from "./types.js"

export type { JobStore, RunRecord, StoredJob }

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
}

export class SqliteStore implements JobStore {
  private readonly db: DatabaseSync

  constructor(path: string) {
    this.db = new DatabaseSync(path)
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS postings (
        id TEXT PRIMARY KEY,
        source TEXT NOT NULL,
        title TEXT NOT NULL,
        company TEXT NOT NULL,
        location TEXT NOT NULL,
        url TEXT NOT NULL,
        description TEXT NOT NULL,
        page_text TEXT,
        tags TEXT NOT NULL,
        salary TEXT,
        published_at TEXT,
        first_seen_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS ranks (
        posting_id TEXT PRIMARY KEY,
        score INTEGER NOT NULL,
        band TEXT NOT NULL,
        detail_json TEXT NOT NULL,
        ranked_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS drafts (
        posting_id TEXT PRIMARY KEY,
        status TEXT NOT NULL,
        body_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS runs (
        id TEXT PRIMARY KEY,
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        found INTEGER NOT NULL,
        ranked INTEGER NOT NULL,
        detail_json TEXT NOT NULL
      );
    `)
  }

  upsertPostings(postings: Posting[], seenAt: string) {
    const statement = this.db.prepare(`
      INSERT INTO postings (id, source, title, company, location, url, description, tags, salary, published_at, first_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title = excluded.title,
        company = excluded.company,
        location = excluded.location,
        url = excluded.url,
        description = excluded.description,
        tags = excluded.tags,
        salary = excluded.salary,
        published_at = excluded.published_at
    `)
    for (const posting of postings) {
      statement.run(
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
      )
    }
  }

  listJobs(): StoredJob[] {
    const rows = this.db.prepare(`
      SELECT p.*, r.detail_json
      FROM postings p
      LEFT JOIN ranks r ON r.posting_id = p.id
      ORDER BY p.first_seen_at DESC
    `).all() as (PostingRow & { detail_json: string | null })[]
    return rows.map((row) => this.hydrate(row))
  }

  get(id: string): StoredJob | null {
    const row = this.db.prepare(`
      SELECT p.*, r.detail_json
      FROM postings p
      LEFT JOIN ranks r ON r.posting_id = p.id
      WHERE p.id = ?
    `).get(id) as (PostingRow & { detail_json: string | null }) | undefined
    return row ? this.hydrate(row) : null
  }

  saveRank(id: string, rank: Rank, at: string) {
    this.db.prepare(`
      INSERT INTO ranks (posting_id, score, band, detail_json, ranked_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(posting_id) DO UPDATE SET
        score = excluded.score,
        band = excluded.band,
        detail_json = excluded.detail_json,
        ranked_at = excluded.ranked_at
    `).run(id, rank.score, rank.band, JSON.stringify(rank), at)
  }

  setPageText(id: string, text: string) {
    this.db.prepare("UPDATE postings SET page_text = ? WHERE id = ?").run(text, id)
  }

  saveDraft(id: string, draft: DraftBody, at: string) {
    this.db.prepare(`
      INSERT INTO drafts (posting_id, status, body_json, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(posting_id) DO UPDATE SET
        status = excluded.status,
        body_json = excluded.body_json,
        updated_at = excluded.updated_at
    `).run(id, draft.status, JSON.stringify(draft), at)
  }

  getDraft(id: string): DraftBody | null {
    const row = this.db.prepare("SELECT body_json FROM drafts WHERE posting_id = ?").get(id) as { body_json: string } | undefined
    return row ? (JSON.parse(row.body_json) as DraftBody) : null
  }

  saveRun(run: RunRecord) {
    this.db.prepare(`
      INSERT INTO runs (id, started_at, finished_at, found, ranked, detail_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(run.id, run.startedAt, run.finishedAt, run.found, run.ranked, JSON.stringify(run.detail))
  }

  lastRun(): RunRecord | null {
    const row = this.db.prepare("SELECT * FROM runs ORDER BY finished_at DESC LIMIT 1").get() as
      | { id: string; started_at: string; finished_at: string; found: number; ranked: number; detail_json: string }
      | undefined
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

  private hydrate(row: PostingRow & { detail_json: string | null }): StoredJob {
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
}

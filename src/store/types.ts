import type { DraftBody, Posting, Rank } from "../types.js"

export type RunRecord = {
  id: string
  startedAt: string
  finishedAt: string
  found: number
  ranked: number
  detail: { refresh: boolean; skipped: string[]; errors: { source: string; message: string }[] }
}

export type StoredJob = {
  posting: Posting
  rank: Rank | null
  pageText: string | null
}

export interface JobStore {
  upsertPostings(postings: Posting[], seenAt: string): void | Promise<void>
  listJobs(): StoredJob[] | Promise<StoredJob[]>
  get(id: string): StoredJob | null | Promise<StoredJob | null>
  saveRank(id: string, rank: Rank, at: string): void | Promise<void>
  setPageText(id: string, text: string): void | Promise<void>
  saveDraft(id: string, draft: DraftBody, at: string): void | Promise<void>
  getDraft(id: string): DraftBody | null | Promise<DraftBody | null>
  saveRun(run: RunRecord): void | Promise<void>
  lastRun(): RunRecord | null | Promise<RunRecord | null>
}

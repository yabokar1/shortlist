import type { DraftBody, Posting, Rank } from "../types.js"
import type { JobStore, RunRecord, StoredJob } from "./types.js"

export class MemoryJobStore implements JobStore {
  readonly jobs = new Map<string, StoredJob>()
  readonly drafts = new Map<string, DraftBody>()
  private run: RunRecord | null = null

  upsertPostings(postings: Posting[]) {
    for (const posting of postings) {
      const existing = this.jobs.get(posting.id)
      this.jobs.set(posting.id, { posting, rank: existing?.rank ?? null, pageText: existing?.pageText ?? null })
    }
  }
  listJobs() {
    return [...this.jobs.values()]
  }
  get(id: string) {
    return this.jobs.get(id) ?? null
  }
  saveRank(id: string, rank: Rank) {
    const existing = this.jobs.get(id)
    if (!existing) return
    existing.rank = rank
  }
  setPageText(id: string, text: string) {
    const existing = this.jobs.get(id)
    if (existing) existing.pageText = text
  }
  saveDraft(id: string, draft: DraftBody) {
    this.drafts.set(id, draft)
  }
  getDraft(id: string) {
    return this.drafts.get(id) ?? null
  }
  saveRun(run: RunRecord) {
    this.run = run
  }
  lastRun() {
    return this.run
  }
}

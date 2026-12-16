import { randomUUID } from "node:crypto"
import { minIntervalMinutes, type AgentMemory } from "../memory/types.js"
import { rankPosting } from "../rank/score.js"
import type { JobStore, RunRecord } from "../store/types.js"
import type { Profile } from "../types.js"
import type { Board } from "./boards.js"

export async function runSearch(input: {
  profile: Profile
  memory: AgentMemory
  store: JobStore
  boards: Board[]
  now: Date
  refresh: boolean
}): Promise<RunRecord> {
  const startedAt = input.now.toISOString()
  const preferences = await input.memory.getPreferences()
  const skipped: string[] = []
  const errors: { source: string; message: string }[] = []
  let found = 0

  if (input.refresh) {
    for (const board of input.boards) {
      const previous = await input.memory.fetchedAt(board.name)
      if (previous && input.now.getTime() - Date.parse(previous) < minIntervalMinutes * 60 * 1000) {
        skipped.push(board.name)
        continue
      }
      try {
        const postings = await board.fetch()
        found += postings.length
        await input.store.upsertPostings(postings, startedAt)
        await input.memory.markFetched(board.name, startedAt)
        await input.memory.markSeen(postings.map((posting) => posting.id))
      } catch (error) {
        errors.push({ source: board.name, message: error instanceof Error ? error.message : "The board did not load." })
      }
    }
  }

  let ranked = 0
  for (const job of await input.store.listJobs()) {
    await input.store.saveRank(job.posting.id, rankPosting(input.profile, job.posting, input.now, preferences), startedAt)
    ranked += 1
  }

  const schedule = await input.memory.getSchedule()
  const next = new Date(input.now.getTime() + schedule.intervalMinutes * 60 * 1000)
  await input.memory.setSchedule({ ...schedule, lastRunAt: startedAt, nextRunAt: next.toISOString() })

  const record: RunRecord = {
    id: randomUUID(),
    startedAt,
    finishedAt: new Date().toISOString(),
    found,
    ranked,
    detail: { refresh: input.refresh, skipped, errors }
  }
  await input.store.saveRun(record)
  return record
}

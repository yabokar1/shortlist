import { sql } from "../lib/db.js"
import type { Preferences, Schedule } from "../types.js"
import { clampInterval, defaultPreferences, defaultSchedule, type AgentMemory } from "./types.js"

export class PgMemory implements AgentMemory {
  async markSeen(ids: string[]) {
    for (const id of ids) {
      await sql("insert into seen_jobs (id) values ($1) on conflict (id) do nothing", [id])
    }
  }

  async feedbackOf(id: string) {
    const rows = await sql<{ decision: string }>("select decision from feedback where posting_id = $1", [id])
    const value = rows[0]?.decision
    return value === "save" || value === "pass" ? value : null
  }

  async allFeedback() {
    const rows = await sql<{ posting_id: string; decision: string }>("select posting_id, decision from feedback")
    const out: Record<string, "save" | "pass"> = {}
    for (const row of rows) {
      if (row.decision === "save" || row.decision === "pass") out[row.posting_id] = row.decision
    }
    return out
  }

  async setFeedback(id: string, decision: "save" | "pass") {
    await sql(
      `insert into feedback (posting_id, decision) values ($1, $2)
       on conflict (posting_id) do update set decision = excluded.decision`,
      [id, decision]
    )
    await this.markSeen([id])
  }

  async fetchedAt(source: string) {
    const rows = await sql<{ fetched_at: string }>("select fetched_at from fetched where source = $1", [source])
    return rows[0]?.fetched_at ?? null
  }

  async markFetched(source: string, at: string) {
    await sql(
      `insert into fetched (source, fetched_at) values ($1, $2)
       on conflict (source) do update set fetched_at = excluded.fetched_at`,
      [source, at]
    )
  }

  async getPreferences() {
    const rows = await sql<{ body_json: string }>("select body_json from preferences where id = 1")
    if (!rows[0]) return defaultPreferences()
    const parsed = JSON.parse(rows[0].body_json) as Preferences
    return { exclude: parsed.exclude ?? [], locations: parsed.locations?.length ? parsed.locations : defaultPreferences().locations }
  }

  async setPreferences(preferences: Preferences) {
    const next = { exclude: preferences.exclude ?? [], locations: preferences.locations?.length ? preferences.locations : defaultPreferences().locations }
    await sql(
      `insert into preferences (id, body_json) values (1, $1)
       on conflict (id) do update set body_json = excluded.body_json`,
      [JSON.stringify(next)]
    )
  }

  async getSchedule() {
    const rows = await sql<{ body_json: string }>("select body_json from schedule where id = 1")
    if (!rows[0]) return defaultSchedule()
    const parsed = JSON.parse(rows[0].body_json) as Schedule
    return { ...defaultSchedule(), ...parsed, intervalMinutes: clampInterval(parsed.intervalMinutes) }
  }

  async setSchedule(schedule: Schedule) {
    const next = { ...schedule, intervalMinutes: clampInterval(schedule.intervalMinutes) }
    await sql(
      `insert into schedule (id, body_json) values (1, $1)
       on conflict (id) do update set body_json = excluded.body_json`,
      [JSON.stringify(next)]
    )
  }
}

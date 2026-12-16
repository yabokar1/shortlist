import { createClient, type RedisClientType } from "redis"
import { clampInterval, defaultPreferences, defaultSchedule, type AgentMemory } from "./types.js"
import type { Preferences, Schedule } from "../types.js"

const prefix = "shortlist:"

export class RedisMemory implements AgentMemory {
  constructor(private readonly client: RedisClientType) {}

  static async connect(url = process.env.REDIS_URL || "redis://127.0.0.1:6379") {
    const client = createClient({ url, socket: { connectTimeout: 800 } })
    client.on("error", () => {})
    await client.connect()
    return new RedisMemory(client as RedisClientType)
  }

  async close() {
    await this.client.quit()
  }

  async markSeen(ids: string[]) {
    if (ids.length) await this.client.sAdd(`${prefix}seen`, ids)
  }
  async feedbackOf(id: string) {
    const value = await this.client.hGet(`${prefix}feedback`, id)
    return value === "save" || value === "pass" ? value : null
  }
  async allFeedback() {
    const rows = await this.client.hGetAll(`${prefix}feedback`)
    const out: Record<string, "save" | "pass"> = {}
    for (const [id, value] of Object.entries(rows)) {
      if (value === "save" || value === "pass") out[id] = value
    }
    return out
  }
  async setFeedback(id: string, decision: "save" | "pass") {
    await this.client.hSet(`${prefix}feedback`, id, decision)
    await this.client.sAdd(`${prefix}seen`, id)
  }
  async fetchedAt(source: string) {
    return (await this.client.hGet(`${prefix}fetchedAt`, source)) ?? null
  }
  async markFetched(source: string, at: string) {
    await this.client.hSet(`${prefix}fetchedAt`, source, at)
  }
  async getPreferences() {
    const raw = await this.client.get(`${prefix}preferences`)
    if (!raw) return defaultPreferences()
    const parsed = JSON.parse(raw) as Preferences
    return { exclude: parsed.exclude ?? [], locations: parsed.locations?.length ? parsed.locations : defaultPreferences().locations }
  }
  async setPreferences(preferences: Preferences) {
    const next = { exclude: preferences.exclude ?? [], locations: preferences.locations?.length ? preferences.locations : defaultPreferences().locations }
    await this.client.set(`${prefix}preferences`, JSON.stringify(next))
  }
  async getSchedule() {
    const raw = await this.client.get(`${prefix}schedule`)
    if (!raw) return defaultSchedule()
    const parsed = JSON.parse(raw) as Schedule
    return { ...defaultSchedule(), ...parsed, intervalMinutes: clampInterval(parsed.intervalMinutes) }
  }
  async setSchedule(schedule: Schedule) {
    await this.client.set(`${prefix}schedule`, JSON.stringify({ ...schedule, intervalMinutes: clampInterval(schedule.intervalMinutes) }))
  }
}

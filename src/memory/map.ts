import { clampInterval, defaultPreferences, defaultSchedule, type AgentMemory } from "./types.js"
import type { Preferences, Schedule } from "../types.js"

export class MapMemory implements AgentMemory {
  readonly seen = new Set<string>()
  readonly feedback = new Map<string, "save" | "pass">()
  readonly fetched = new Map<string, string>()
  preferences = defaultPreferences()
  schedule = defaultSchedule()

  async markSeen(ids: string[]) {
    for (const id of ids) this.seen.add(id)
  }
  async feedbackOf(id: string) {
    return this.feedback.get(id) ?? null
  }
  async allFeedback() {
    return Object.fromEntries(this.feedback)
  }
  async setFeedback(id: string, decision: "save" | "pass") {
    this.feedback.set(id, decision)
  }
  async fetchedAt(source: string) {
    return this.fetched.get(source) ?? null
  }
  async markFetched(source: string, at: string) {
    this.fetched.set(source, at)
  }
  async getPreferences() {
    return this.preferences
  }
  async setPreferences(preferences: Preferences) {
    this.preferences = { exclude: preferences.exclude ?? [], locations: preferences.locations?.length ? preferences.locations : defaultPreferences().locations }
  }
  async getSchedule() {
    return this.schedule
  }
  async setSchedule(schedule: Schedule) {
    this.schedule = { ...schedule, intervalMinutes: clampInterval(schedule.intervalMinutes) }
  }
}

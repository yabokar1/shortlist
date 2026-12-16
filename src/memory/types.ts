import type { Preferences, Schedule } from "../types.js"

export const minIntervalMinutes = 360

export type AgentMemory = {
  markSeen(ids: string[]): Promise<void>
  feedbackOf(id: string): Promise<"save" | "pass" | null>
  allFeedback(): Promise<Record<string, "save" | "pass">>
  setFeedback(id: string, decision: "save" | "pass"): Promise<void>
  fetchedAt(source: string): Promise<string | null>
  markFetched(source: string, at: string): Promise<void>
  getPreferences(): Promise<Preferences>
  setPreferences(preferences: Preferences): Promise<void>
  getSchedule(): Promise<Schedule>
  setSchedule(schedule: Schedule): Promise<void>
}

export function defaultPreferences(): Preferences {
  return { exclude: [], locations: ["Canada", "Remote"] }
}

export function defaultSchedule(): Schedule {
  return { intervalMinutes: 720, lastRunAt: null, nextRunAt: null }
}

export function clampInterval(minutes: number): number {
  if (!Number.isFinite(minutes)) return 720
  return Math.max(minIntervalMinutes, Math.round(minutes))
}

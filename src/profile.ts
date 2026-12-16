import { readFileSync } from "node:fs"
import type { Fact, Profile } from "./types.js"

export function loadProfile(path: string): Profile {
  const parsed = JSON.parse(readFileSync(path, "utf8")) as Profile
  if (!parsed.name || !Array.isArray(parsed.roles) || !Array.isArray(parsed.lines)) {
    throw new Error("profile.json is missing name, roles, or lines")
  }
  return parsed
}

export function allFacts(profile: Profile): Fact[] {
  const bullets: Fact[] = []
  for (const role of profile.roles) {
    for (const fact of role.facts) {
      bullets.push({ ...fact, org: role.org, kind: "bullet" })
    }
  }
  const lines: Fact[] = profile.lines.map((line) => ({ ...line, kind: "skills-line" as const }))
  return [...bullets, ...lines]
}

export function fullTimeMonths(profile: Profile, now: Date): number {
  const spans = profile.roles
    .filter((role) => role.kind === "full-time")
    .map((role) => ({
      start: monthIndex(role.start),
      end: role.end ? monthIndex(role.end) : now.getUTCFullYear() * 12 + now.getUTCMonth()
    }))
    .sort((a, b) => a.start - b.start)

  const counted = new Set<number>()
  for (const span of spans) {
    for (let month = span.start; month <= span.end; month += 1) counted.add(month)
  }
  return counted.size
}

export function formatMonths(months: number): string {
  const years = Math.floor(months / 12)
  const rest = months % 12
  const yearLabel = years === 1 ? "1 year" : `${years} years`
  const monthLabel = rest === 1 ? "1 month" : `${rest} months`
  if (years === 0) return monthLabel
  if (rest === 0) return yearLabel
  return `${yearLabel}, ${monthLabel}`
}

function monthIndex(value: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec(value)
  if (!match) throw new Error(`Bad month: ${value}`)
  return Number(match[1]) * 12 + (Number(match[2]) - 1)
}

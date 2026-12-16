import type { Rank } from "./types.js"

export type DeskJob = {
  id: string
  title: string
  company: string
  location: string
  url: string
  source: string
  sourceLabel: string
  score: number
  band: Rank["band"]
  feedback: "save" | "pass" | null
  overlapCount: number
  gapTerms: string[]
}

export type DeskTab = "interview" | "screened" | "saved" | "passed"

export function jobsForTab<T extends { posting: { id: string }; rank: Rank | null }>(
  jobs: T[],
  feedback: Record<string, "save" | "pass">,
  tab: DeskTab
): T[] {
  return jobs
    .filter((job) => {
      if (!job.rank) return false
      const decision = feedback[job.posting.id] ?? null
      if (tab === "passed") return decision === "pass"
      if (decision === "pass") return false
      if (tab === "saved") return decision === "save"
      if (tab === "screened") return job.rank.band === "screened-out"
      return job.rank.band === "interview" || job.rank.band === "stretch"
    })
    .sort((a, b) => {
      const bandDelta = Number(b.rank?.band === "interview") - Number(a.rank?.band === "interview")
      if (bandDelta) return bandDelta
      return (b.rank?.score ?? 0) - (a.rank?.score ?? 0)
    })
}

export function visibleJobs<T extends { posting: { id: string }; rank: Rank | null }>(
  jobs: T[],
  feedback: Record<string, "save" | "pass">,
  band: "active" | "screened"
): T[] {
  return jobs
    .filter((job) => {
      if (!job.rank || feedback[job.posting.id] === "pass") return false
      if (band === "screened") return job.rank.band === "screened-out"
      return job.rank.band === "interview" || job.rank.band === "stretch"
    })
    .sort((a, b) => {
      const saveDelta = Number(feedback[b.posting.id] === "save") - Number(feedback[a.posting.id] === "save")
      if (saveDelta) return saveDelta
      const bandDelta = Number(b.rank?.band === "interview") - Number(a.rank?.band === "interview")
      if (bandDelta) return bandDelta
      return (b.rank?.score ?? 0) - (a.rank?.score ?? 0)
    })
}

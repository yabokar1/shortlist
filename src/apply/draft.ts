import type { DraftBody, Posting, Profile, Rank } from "../types.js"

export class DraftError extends Error {
  constructor(readonly code: "screened-out") {
    super(code)
  }
}

export function draftApplication(profile: Profile, posting: Posting, rank: Rank): DraftBody {
  if (rank.band === "screened-out") throw new DraftError("screened-out")

  const bullets = rank.overlaps.filter((overlap) => overlap.kind === "bullet")
  bullets.sort((a, b) => factWeight(profile, a.factId) - factWeight(profile, b.factId))
  const seen = new Set<string>()
  const evidence = []
  for (const overlap of bullets) {
    if (seen.has(overlap.factId)) continue
    seen.add(overlap.factId)
    evidence.push({ kind: "evidence" as const, factId: overlap.factId, text: overlap.evidence })
    if (evidence.length === 3) break
  }

  const notes = [
    ...rank.blocked,
    ...rank.gaps.map((gap) => gap.advice),
    ...rank.resumeMoves.filter((move) => move.includes("skills list") || move.startsWith("The "))
  ]
  if (evidence.length === 0) {
    notes.unshift("No role bullet matches a named requirement. The letter does not invent one.")
  }

  return {
    status: "draft",
    notes: [...new Set(notes)],
    letter: [
      { kind: "open", factId: null, text: `I am applying for the ${posting.title} role at ${posting.company}.` },
      { kind: "open", factId: null, text: "The lines below are copied from my resume." },
      ...evidence,
      { kind: "close", factId: null, text: profile.name }
    ]
  }
}

export function reviewStatus(status: string): "approved" | "discarded" {
  if (status === "approved" || status === "discarded") return status
  throw new Error("The agent does not submit applications.")
}

function factWeight(profile: Profile, factId: string): number {
  for (const role of profile.roles) {
    if (role.facts.some((fact) => fact.id === factId)) return role.kind === "full-time" ? 0 : 1
  }
  return 2
}

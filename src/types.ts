export type Source = "remotive" | "remoteok" | "arbeitnow"

export type FactKind = "bullet" | "skills-line"

export type Fact = {
  id: string
  org: string
  text: string
  skills: string[]
  kind: FactKind
}

export type Role = {
  id: string
  org: string
  title: string
  start: string
  end: string | null
  kind: "full-time" | "intern"
  facts: { id: string; text: string; skills: string[] }[]
}

export type Profile = {
  name: string
  fit: { prefer: string[]; note: string }
  roles: Role[]
  lines: { id: string; org: string; text: string; skills: string[] }[]
}

export type Posting = {
  id: string
  source: Source
  title: string
  company: string
  location: string
  url: string
  description: string
  tags: string[]
  salary: string | null
  publishedAt: string | null
}

export type Overlap = {
  skill: string
  display: string
  factId: string
  org: string
  evidence: string
  kind: FactKind
  inLead: boolean
}

export type Rank = {
  score: number
  band: "interview" | "stretch" | "screened-out"
  blocked: string[]
  overlaps: Overlap[]
  gaps: { term: string; advice: string }[]
  flags: { id: string; text: string }[]
  resumeMoves: string[]
  rationale: string[]
  fullTime: string
}

export type LetterParagraph = {
  kind: "open" | "evidence" | "close"
  factId: string | null
  text: string
}

export type DraftBody = {
  letter: LetterParagraph[]
  notes: string[]
  status: "draft" | "approved" | "discarded"
}

export type Preferences = {
  exclude: string[]
  locations: string[]
}

export type Schedule = {
  intervalMinutes: number
  lastRunAt: string | null
  nextRunAt: string | null
}

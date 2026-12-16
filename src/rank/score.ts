import { allFacts, formatMonths, fullTimeMonths } from "../profile.js"
import { mentionsAny } from "../text.js"
import type { Overlap, Posting, Preferences, Profile, Rank } from "../types.js"
import { gapCatalog, skills } from "./lexicon.js"

const titleFit = /\b(software|backend|back-end|frontend|front-end|full[ -]?stack|developer|sdet)\b/i
const junior = /\b(junior|new grad|new-grad|associate|early[- ]career|entry[- ]level)\b/i
const staff = /\b(staff|principal)\b/i
const senior = /\bsenior\b/i
const leadTitle = /\b(tech lead|technical lead|engineering manager)\b/i

export function rankPosting(profile: Profile, posting: Posting, now: Date, preferences?: Preferences): Rank {
  const months = fullTimeMonths(profile, now)
  const years = months / 12
  const fullTime = formatMonths(months)
  const haystack = [posting.title, posting.location, posting.description, posting.tags.join(" ")].join("\n")
  const lead = `${posting.title}\n${posting.description.slice(0, 500)}\n${posting.tags.join(" ")}`
  const facts = allFacts(profile)
  const prefer = preferences?.locations?.length ? preferences.locations : profile.fit.prefer

  const overlaps: Overlap[] = []
  for (const skill of skills) {
    if (!mentionsAny(haystack, skill.aliases)) continue
    const holders = facts.filter((fact) => fact.skills.includes(skill.id))
    const chosen = holders.find((fact) => fact.kind === "bullet") ?? holders[0]
    if (!chosen) continue
    if (chosen.kind === "skills-line" && !mentionsAny(lead, skill.aliases)) continue
    overlaps.push({
      skill: skill.id,
      display: skill.display,
      factId: chosen.id,
      org: chosen.org,
      evidence: chosen.text,
      kind: chosen.kind,
      inLead: mentionsAny(lead, skill.aliases)
    })
  }
  overlaps.sort((a, b) => Number(b.inLead) - Number(a.inLead) || Number(a.kind === "skills-line") - Number(b.kind === "skills-line"))

  const gaps = gapCatalog.filter((gap) => gap.pattern.test(haystack)).map((gap) => ({ term: gap.term, advice: gap.advice }))
  const blocked: string[] = []
  const flags: Rank["flags"] = []

  if (/\b(u\.?s\.?|united states)\s+citizen/i.test(haystack) || /\bmust be a citizen\b/i.test(haystack)) {
    blocked.push("The posting requires citizenship. The resume does not state citizenship.")
  }
  if (/\b(secret|top secret|ts\/sci)\s+clearance\b/i.test(haystack) || /\bsecurity clearance\b/i.test(haystack)) {
    blocked.push("The posting requires a security clearance. The resume does not list one.")
  }

  const yearsRequired = minimumYears(haystack)
  if (yearsRequired !== null && yearsRequired > years + 0.5) {
    flags.push({
      id: "years",
      text: `The posting asks for ${yearsRequired}+ years. Full-time work on the resume covers ${fullTime}, from Tectmind in May 2024 through Mueller. Internships are extra and are not included in that span. Do not write ${yearsRequired} years.`
    })
  }
  if (/\b(authorized to work|no sponsorship|without sponsorship)\b/i.test(haystack)) {
    flags.push({
      id: "authorization",
      text: "The posting talks about work authorization. The resume does not state it. Do not guess it in the letter."
    })
  }
  if (staff.test(posting.title)) {
    flags.push({ id: "level", text: "The title is staff or principal. The full-time titles on the resume are Software Engineer and Data Analyst (Data Engineering)." })
  } else if (senior.test(posting.title)) {
    flags.push({ id: "level", text: "The title is senior. The full-time titles on the resume are Software Engineer and Data Analyst (Data Engineering)." })
  } else if (leadTitle.test(posting.title)) {
    flags.push({ id: "level", text: "The title is a lead role. The resume does not show a lead title." })
  }

  const placeText = `${posting.location}\n${posting.title}`
  const usOnly = /\b(united states|u\.s\.a?\.?|usa)\b/i.test(placeText) && !/\bcanada\b/i.test(placeText)
  const locationOk = !posting.location.trim() || /\b(worldwide|anywhere|global)\b/i.test(posting.location) || prefer.some((place) => posting.location.toLowerCase().includes(place.toLowerCase()))
  if (usOnly) {
    flags.push({ id: "us-only", text: "The location reads as the United States, and the resume does not state U.S. work authorization." })
  }
  if (!locationOk) {
    flags.push({
      id: "place",
      text: `The posting is in ${posting.location}. This desk prefers ${prefer.join(" and ")}. That is a fit check, not a line on the resume.`
    })
  }

  let score = 10
  for (const overlap of overlaps.slice(0, 8)) score += overlap.kind === "bullet" ? 7 : 3
  if (junior.test(posting.title) && !staff.test(posting.title) && !senior.test(posting.title)) score += 12
  if (titleFit.test(posting.title)) score += 8
  if (prefer.some((place) => `${posting.location}\n${posting.title}\n${posting.description.slice(0, 300)}`.toLowerCase().includes(place.toLowerCase()))) {
    score += 8
  }
  if (staff.test(posting.title)) score -= 28
  else if (senior.test(posting.title)) score -= 18
  else if (leadTitle.test(posting.title)) score -= 8
  if (yearsRequired !== null && yearsRequired >= years + 3) score -= 12
  if (usOnly) score -= 8
  if (!locationOk) score -= 16
  score = Math.max(0, Math.min(100, score))

  const excluded = (preferences?.exclude ?? []).find((phrase) => phrase.trim() && haystack.toLowerCase().includes(phrase.trim().toLowerCase()))
  if (excluded) blocked.push(`You asked the agent to skip postings that say “${excluded}”.`)

  const bulletOverlaps = overlaps.filter((overlap) => overlap.kind === "bullet")
  let band: Rank["band"] = "screened-out"
  if (blocked.length === 0 && locationOk && !staff.test(posting.title) && bulletOverlaps.length >= 2 && score >= 58) band = "interview"
  else if (blocked.length === 0 && (overlaps.length >= 1 || score >= 24)) band = "stretch"

  const resumeMoves = [
    ...bulletOverlaps.filter((overlap) => overlap.inLead).slice(0, 3).map((overlap) => `If you apply, lead with the ${overlap.org} bullet that matches ${overlap.display}.`),
    ...overlaps.filter((overlap) => overlap.kind === "skills-line").slice(0, 2).map((overlap) => `${overlap.display} is only on the skills list. A posting that names it will not see a role bullet. Add one only if the story is true; the resume does not tell it yet.`),
    ...gaps.map((gap) => gap.advice),
    ...flags.map((flag) => flag.text)
  ]

  const rationale = [
    `Score ${score} from the rules engine. Band: ${band}. Full-time span: ${fullTime}.`,
    ...bulletOverlaps.slice(0, 4).map((overlap) => `${overlap.display} matches the ${overlap.org} bullet (${overlap.factId}).`),
    ...gaps.map((gap) => gap.advice),
    ...blocked
  ]

  return { score, band, blocked, overlaps, gaps, flags, resumeMoves, rationale, fullTime }
}

function minimumYears(text: string): number | null {
  const patterns = [
    /\b(\d{1,2})\s*\+\s*years?\b/gi,
    /\b(\d{1,2})\s*-\s*\d{1,2}\s*years?\b/gi,
    /\bminimum of\s+(\d{1,2})\s+years?\b/gi,
    /\bat least\s+(\d{1,2})\s+years?\b/gi
  ]
  const values = patterns.flatMap((pattern) => [...text.matchAll(pattern)].map((match) => Number(match[1])))
  const plausible = values.filter((value) => value >= 1 && value <= 30)
  return plausible.length ? Math.max(...plausible) : null
}

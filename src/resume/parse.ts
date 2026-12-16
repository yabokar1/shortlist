import { mentionsAny } from "../text.js"
import { skills } from "../rank/lexicon.js"
import type { Profile, Role } from "../types.js"

const monthName = "Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?"
const rangeRe = new RegExp(
  `\\b(${monthName})\\.?\\s+(\\d{4})\\s*[–—-]\\s*((?:${monthName})\\.?\\s+\\d{4}|Present|Current)\\b`,
  "i"
)

const monthNumber: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12"
}

export function parseResume(raw: string): Profile {
  const text = raw.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").trim()
  if (text.length < 40) throw new Error("That file is too short to be a resume.")
  const lines = text.split("\n").map((line) => line.trim()).filter(Boolean)
  const name = lines.find((line) => !line.includes("@") && !/https?:|linkedin|github/i.test(line) && line.length < 80 && !rangeRe.test(line)) || "Candidate"
  const roles: Role[] = []
  const skillLines: Profile["lines"] = []
  let inSkills = false
  let current: Role | null = null

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (/^skills$/i.test(line)) {
      inSkills = true
      current = null
      continue
    }
    if (/^(education|publications|certifications|work experience|experience)$/i.test(line)) {
      inSkills = false
      continue
    }
    if (inSkills) {
      skillLines.push({ id: `skills-${skillLines.length + 1}`, org: "Skills", text: line, skills: skillsIn(line) })
      continue
    }
    if (rangeRe.test(line)) {
      const when = readRange(line)
      const title = line.replace(rangeRe, "").replace(/\s+/g, " ").trim() || "Role"
      let org = "Unknown"
      const next = lines[index + 1]
      if (next && !rangeRe.test(next) && !isBullet(next) && next.length < 80 && !/^skills$/i.test(next)) {
        org = next
        index += 1
      }
      current = {
        id: `role-${roles.length + 1}`,
        org,
        title,
        start: when?.start || "2024-01",
        end: when?.end ?? null,
        kind: /intern/i.test(title) ? "intern" : "full-time",
        facts: []
      }
      roles.push(current)
      continue
    }
    if (current && isBullet(line)) {
      const body = line.replace(/^[•●\-*]\s*/, "").trim()
      if (body) current.facts.push({ id: `${current.id}-f${current.facts.length + 1}`, text: body, skills: skillsIn(body) })
      continue
    }
    if (current && current.facts.length > 0) {
      const last = current.facts[current.facts.length - 1]
      last.text = `${last.text} ${line}`.replace(/\s+/g, " ").trim()
      last.skills = skillsIn(last.text)
      continue
    }
    if (current && line.length > 50) {
      current.facts.push({ id: `${current.id}-f${current.facts.length + 1}`, text: line, skills: skillsIn(line) })
    }
  }

  const withFacts = roles.filter((role) => role.facts.length > 0)
  if (!withFacts.length) throw new Error("No dated roles with bullets were found. Use a resume that includes titles, dates, and bullets.")
  return {
    name,
    fit: { prefer: ["Canada", "Remote"], note: "Used only to judge whether a posting is a realistic fit. Not a line on the resume." },
    roles: withFacts,
    lines: skillLines
  }
}

export async function textFromUpload(name: string, bytes: Uint8Array): Promise<string> {
  const pdf = name.toLowerCase().endsWith(".pdf") || bytes[0] === 0x25
  if (!pdf) return new TextDecoder("utf-8", { fatal: false }).decode(bytes)
  const { extractText, getDocumentProxy } = await import("unpdf")
  const document = await getDocumentProxy(bytes)
  const extracted = await extractText(document, { mergePages: true })
  return Array.isArray(extracted.text) ? extracted.text.join("\n") : String(extracted.text || "")
}

function isBullet(line: string) {
  return /^[•●\-*]\s+/.test(line)
}

function skillsIn(line: string): string[] {
  return skills.filter((skill) => mentionsAny(line, skill.aliases)).map((skill) => skill.id)
}

function readRange(line: string): { start: string; end: string | null } | null {
  const match = line.match(rangeRe)
  if (!match) return null
  const start = toMonth(match[1], match[2])
  if (/present|current/i.test(match[3])) return { start, end: null }
  const end = match[3].match(new RegExp(`(${monthName})\\.?\\s+(\\d{4})`, "i"))
  return { start, end: end ? toMonth(end[1], end[2]) : null }
}

function toMonth(month: string, year: string): string {
  return `${year}-${monthNumber[month.slice(0, 3).toLowerCase()] || "01"}`
}

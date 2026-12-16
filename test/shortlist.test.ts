import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { draftApplication, reviewStatus } from "../src/apply/draft.js"
import { publicJobUrl } from "../src/apply/page.js"
import { jobsForTab, visibleJobs } from "../src/desk.js"
import { MapMemory } from "../src/memory/map.js"
import { allFacts, formatMonths, fullTimeMonths, loadProfile } from "../src/profile.js"
import { skills } from "../src/rank/lexicon.js"
import { rankPosting } from "../src/rank/score.js"
import { parseResume } from "../src/resume/parse.js"
import { fromRemotive, keepTitle } from "../src/search/boards.js"
import { runSearch } from "../src/search/run.js"
import { narrate } from "../src/explain.js"
import { MemoryJobStore } from "../src/store/memory.js"
import type { Posting, Rank } from "../src/types.js"

const now = new Date("2026-12-16T17:00:00Z")
const profile = loadProfile(fileURLToPath(new URL("../data/profile.json", import.meta.url)))

function posting(patch: Partial<Posting>): Posting {
  return {
    id: "fixture:1",
    source: "remotive",
    title: "Software Engineer",
    company: "Northwind",
    location: "Remote",
    url: "https://remotive.com/remote-jobs/example",
    description: "",
    tags: [],
    salary: null,
    publishedAt: null,
    ...patch
  }
}

describe("profile", () => {
  it("only names skills the lexicon knows, and counts full-time months from the resume", () => {
    const known = new Set(skills.map((skill) => skill.id))
    for (const fact of allFacts(profile)) {
      for (const skill of fact.skills) expect(known.has(skill), skill).toBe(true)
    }
    expect(fullTimeMonths(profile, now)).toBe(32)
    expect(formatMonths(32)).toBe("2 years, 8 months")
  })
})

describe("rank", () => {
  it("treats a strong stack outside the preferred places as a stretch", () => {
    const rank = rankPosting(
      profile,
      posting({
        title: "Software Engineer",
        location: "Amsterdam",
        description: "Python, Flask, PostgreSQL, AWS, Docker, and GitHub Actions. REST APIs."
      }),
      now
    )
    expect(rank.band).toBe("stretch")
    expect(rank.flags.some((flag) => flag.id === "place" && flag.text.includes("Amsterdam"))).toBe(true)
  })

  it("ranks a junior Canada posting that names the Tectmind stack as an interview", () => {
    const rank = rankPosting(
      profile,
      posting({
        title: "Junior Software Engineer",
        location: "Canada, Remote",
        description: "Python, Flask, PostgreSQL, AWS, Docker, and GitHub Actions. REST APIs."
      }),
      now
    )
    expect(rank.band).toBe("interview")
    expect(rank.score).toBeGreaterThanOrEqual(58)
    expect(rank.overlaps.some((overlap) => overlap.factId === "tectmind-etl" && overlap.kind === "bullet")).toBe(true)
    const letter = draftApplication(profile, posting({ title: "Junior Software Engineer", company: "Northwind", location: "Canada, Remote" }), rank)
    expect(letter.letter.find((paragraph) => paragraph.kind === "evidence")?.factId).not.toBe("dita-tests")
    expect(rank.fullTime).toBe("2 years, 8 months")
  })

  it("screens out citizenship and clearance, and refuses React and Kubernetes", () => {
    const rank = rankPosting(
      profile,
      posting({
        title: "Staff Engineer",
        location: "United States",
        description: "Must be a U.S. citizen with an active Secret clearance. 8+ years. React and Kubernetes."
      }),
      now
    )
    expect(rank.band).toBe("screened-out")
    expect(rank.blocked.length).toBeGreaterThanOrEqual(2)
    expect(rank.gaps.map((gap) => gap.term)).toEqual(expect.arrayContaining(["React", "Kubernetes"]))
    expect(rank.gaps.every((gap) => gap.advice.includes("Do not add"))).toBe(true)
    expect(rank.flags.some((flag) => flag.id === "years" && flag.text.includes("Do not write 8 years"))).toBe(true)
    expect(() => draftApplication(profile, posting({ title: "Staff Engineer" }), rank)).toThrow(/screened-out/)
  })

  it("keeps a skills-list match out of the letter", () => {
    const job = posting({
      title: "Backend Engineer",
      location: "Remote",
      description: "Redis and Kafka."
    })
    const rank = rankPosting(profile, job, now)
    expect(rank.band).toBe("stretch")
    expect(rank.overlaps.find((overlap) => overlap.skill === "redis")?.kind).toBe("skills-line")
    const draft = draftApplication(profile, job, rank)
    const letter = draft.letter.map((paragraph) => paragraph.text).join("\n")
    expect(letter).not.toMatch(/Redis/)
    expect(letter).toContain("Kafka")
    expect(draft.notes.some((note) => note.includes("Do not") || note.includes("skills list"))).toBe(true)
  })

  it("does not put React in a letter for a Node posting", () => {
    const job = posting({ description: "React and Node.js.", location: "Remote" })
    const rank = rankPosting(profile, job, now)
    const letter = draftApplication(profile, job, rank).letter.map((paragraph) => paragraph.text).join("\n")
    expect(letter).not.toMatch(/\bReact\b/)
    expect(letter).toContain("Node.js")
  })
})

describe("review", () => {
  it("rejects a status that would send the application", () => {
    expect(reviewStatus("approved")).toBe("approved")
    expect(reviewStatus("discarded")).toBe("discarded")
    expect(() => reviewStatus("submitted")).toThrow(/does not submit/)
  })

  it("refuses pages that are not public https", () => {
    expect(publicJobUrl("https://remotive.com/remote-jobs/example")?.hostname).toBe("remotive.com")
    expect(publicJobUrl("https://fda.gov/jobs")).not.toBeNull()
    expect(publicJobUrl("http://example.com/jobs")).toBeNull()
    expect(publicJobUrl("https://127.0.0.1/latest")).toBeNull()
    expect(publicJobUrl("https://169.254.169.254/")).toBeNull()
    expect(publicJobUrl("https://10.0.0.8/admin")).toBeNull()
    expect(publicJobUrl("file:///etc/passwd")).toBeNull()
  })
})

describe("search memory", () => {
  it("drops a passed job from the shortlist", () => {
    const job = { posting: posting({ id: "remotive:9" }), rank: { band: "interview" } as Rank }
    expect(visibleJobs([job], { "remotive:9": "pass" }, "active")).toHaveLength(0)
    expect(visibleJobs([job], { "remotive:9": "save" }, "active")[0]?.posting.id).toBe("remotive:9")
    const passed = jobsForTab([job], { "remotive:9": "pass" }, "passed")
    const interview = jobsForTab([job], { "remotive:9": "pass" }, "interview")
    expect(passed).toHaveLength(1)
    expect(interview).toHaveLength(0)
  })

  it("does not call a board again inside six hours", async () => {
    const memory = new MapMemory()
    const store = new MemoryJobStore()
    await memory.markFetched("remotive", now.toISOString())
    let calls = 0
    const record = await runSearch({
      profile,
      memory,
      store,
      now: new Date(now.getTime() + 60 * 60 * 1000),
      refresh: true,
      boards: [{ name: "remotive", fetch: async () => { calls += 1; return [] } }]
    })
    expect(calls).toBe(0)
    expect(record.detail.skipped).toContain("remotive")
  })

  it("keeps the Remotive name and the original url", () => {
    const job = fromRemotive({
      id: 42,
      title: "Junior <b>Software Engineer</b>",
      company_name: "Northwind",
      url: "https://remotive.com/remote-jobs/northwind",
      description: "<p>Python</p>",
      candidate_required_location: "Canada"
    })
    expect(job?.id).toBe("remotive:42")
    expect(job?.title).toBe("Junior Software Engineer")
    expect(job?.url).toBe("https://remotive.com/remote-jobs/northwind")
    expect(job?.description).toBe("Python")
    expect(keepTitle("Personalreferent")).toBe(false)
  })
})

describe("resume upload", () => {
  it("reads dated roles and bullets from resume text", () => {
    const parsed = parseResume(`Yonis Abokar
yabokar@gmail.com

Work Experience
Software Engineer May 2024 – Feb. 2025
Tectmind
• Built an agentic AI assistant with LangGraph and the OpenAI API and RAG over PostGIS
for non-technical users.

Skills
Languages listed: Python, TypeScript, C#
`)
    expect(parsed.name).toBe("Yonis Abokar")
    expect(parsed.roles[0]?.org).toBe("Tectmind")
    expect(parsed.roles[0]?.kind).toBe("full-time")
    expect(parsed.roles[0]?.facts).toHaveLength(1)
    expect(parsed.roles[0]?.facts[0]?.text).toContain("non-technical users")
    expect(parsed.roles[0]?.facts[0]?.skills).toEqual(expect.arrayContaining(["langgraph", "openai", "rag"]))
    expect(parsed.lines.some((line) => line.skills.includes("python"))).toBe(true)
  })
})

describe("narration", () => {
  it("stays with the rules engine when no model key is set", async () => {
    const rank = rankPosting(profile, posting({ description: "Python and Flask." }), now)
    const narration = await narrate(rank, {})
    expect(narration.narrationSource).toBe("rules")
    expect(narration.scoreSource).toBe("rules")
    expect(narration.text).toContain(String(rank.score))
  })
})

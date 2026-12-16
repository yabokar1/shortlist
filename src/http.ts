import path from "node:path"
import { draftApplication, DraftError, reviewStatus } from "./apply/draft.js"
import { readPublicPage } from "./apply/read.js"
import { jobsForTab, type DeskTab } from "./desk.js"
import { loadEnv } from "./env.js"
import { narrate } from "./explain.js"
import { MapMemory } from "./memory/map.js"
import { RedisMemory } from "./memory/redis.js"
import { clampInterval, type AgentMemory } from "./memory/types.js"
import { formatMonths, fullTimeMonths } from "./profile.js"
import { parseResume, textFromUpload } from "./resume/parse.js"
import { liveBoards, sourceLabel } from "./search/boards.js"
import { runSearch } from "./search/run.js"
import { SqliteStore } from "./store/sqlite.js"
import type { JobStore } from "./store/types.js"
import type { Profile } from "./types.js"

loadEnv(path.join(process.cwd(), ".env"))

type Desk = {
  profile: Profile | null
  resumeText: string
  uploaded: boolean
  store: JobStore
  memory: AgentMemory
  redis: boolean
}

const globalDesk = globalThis as { shortlistDesk?: Promise<Desk> }

export function getDesk(): Promise<Desk> {
  globalDesk.shortlistDesk ??= openDesk().catch((error: unknown) => {
    globalDesk.shortlistDesk = undefined
    throw error
  })
  return globalDesk.shortlistDesk
}

async function openDesk(): Promise<Desk> {
  const published = (process.env.CURSOR_APP_ID?.trim() ?? "") !== ""
  const store = new SqliteStore(published ? "/tmp/shortlist.sqlite" : path.join(process.cwd(), "data", "shortlist.sqlite"))
  let memory: AgentMemory = new MapMemory()
  let redis = false
  if (!published || process.env.REDIS_URL) {
    try {
      memory = await RedisMemory.connect()
      redis = true
    } catch {
      memory = new MapMemory()
    }
  }
  const desk: Desk = { profile: null, resumeText: "", uploaded: false, store, memory, redis }
  setInterval(() => {
    void (async () => {
      if (!desk.uploaded || !desk.profile) return
      const schedule = await memory.getSchedule()
      if (!schedule.nextRunAt || Date.parse(schedule.nextRunAt) > Date.now()) return
      await runSearch({ profile: desk.profile, memory, store, boards: liveBoards(), now: new Date(), refresh: true })
    })()
  }, 60_000)
  return desk
}

export async function handleApi(request: Request): Promise<Response> {
  const desk = await getDesk()
  const url = new URL(request.url)
  try {
    if (request.method === "GET" && url.pathname === "/api/resume") {
      return json(resumePayload(desk))
    }
    if (request.method === "POST" && url.pathname === "/api/resume") {
      return acceptResume(desk, request)
    }
    if (!desk.uploaded || !desk.profile) {
      return json({ error: "need_resume", message: "Upload a resume first." }, 409)
    }
    if (request.method === "GET" && url.pathname === "/api/state") {
      const tab = url.searchParams.get("tab")
      const selected: DeskTab = tab === "screened" || tab === "saved" || tab === "passed" ? tab : "interview"
      return json(await statePayload(desk, selected))
    }
    if (request.method === "POST" && url.pathname === "/api/runs") {
      return runOnce(desk, await readBody(request))
    }
    if (request.method === "PUT" && url.pathname === "/api/preferences") {
      const body = await readBody(request)
      const exclude = Array.isArray(body.exclude) ? body.exclude.map(String) : []
      const locations = Array.isArray(body.locations) ? body.locations.map(String) : []
      await desk.memory.setPreferences({ exclude, locations })
      if (typeof body.intervalMinutes === "number") {
        const schedule = await desk.memory.getSchedule()
        await desk.memory.setSchedule({ ...schedule, intervalMinutes: clampInterval(body.intervalMinutes) })
      }
      return json({ ok: true })
    }
    const action = url.pathname.match(/^\/api\/jobs\/([^/]+)\/(read|draft|review|feedback|explain)$/)
    const plain = url.pathname.match(/^\/api\/jobs\/([^/]+)$/)
    const id = decodeURIComponent((action?.[1] || plain?.[1] || "").trim())
    if (!id) return json({ error: "not_found" }, 404)
    const job = desk.store.get(id)
    if (!job) return json({ error: "not_found", message: "That posting is not in the desk." }, 404)
    if (request.method === "GET" && plain) {
      return json({
        posting: job.posting,
        pageText: job.pageText,
        rank: job.rank,
        draft: desk.store.getDraft(id),
        sourceLabel: sourceLabel[job.posting.source],
        feedback: await desk.memory.feedbackOf(id)
      })
    }
    if (!action || request.method !== "POST") return json({ error: "not_found" }, 404)
    const body = await readBody(request)
    if (action[2] === "feedback") {
      if (body.decision !== "save" && body.decision !== "pass") return json({ error: "bad_decision" }, 400)
      await desk.memory.setFeedback(id, body.decision)
      return json({ ok: true })
    }
    if (action[2] === "read") {
      const page = await readPublicPage(job.posting.url)
      if (!page.ok) return json({ error: "page", message: page.reason }, 400)
      desk.store.setPageText(id, page.text)
      return json({ text: page.text })
    }
    if (action[2] === "explain") {
      if (!job.rank) return json({ error: "unranked" }, 409)
      return json(await narrate(job.rank))
    }
    if (!job.rank) return json({ error: "unranked", message: "Re-rank before drafting." }, 409)
    if (action[2] === "draft") {
      try {
        const draft = draftApplication(desk.profile, job.posting, job.rank)
        desk.store.saveDraft(id, draft, new Date().toISOString())
        return json(draft)
      } catch (error) {
        if (error instanceof DraftError) return json({ error: "screened-out", message: "This posting was screened out. There is no letter to send." }, 409)
        throw error
      }
    }
    try {
      const status = reviewStatus(String(body.status || ""))
      if (status === "approved" && body.confirmed !== true) {
        return json({ error: "confirm", message: "Read the letter and the do-not-claim notes, then confirm." }, 400)
      }
      const existing = desk.store.getDraft(id) ?? draftApplication(desk.profile, job.posting, job.rank)
      const next = { ...existing, status }
      desk.store.saveDraft(id, next, new Date().toISOString())
      return json(next)
    } catch (error) {
      if (error instanceof DraftError) return json({ error: "screened-out", message: "This posting was screened out. There is no letter to send." }, 409)
      return json({ error: "bad_status", message: error instanceof Error ? error.message : "The agent does not submit applications." }, 400)
    }
  } catch (error) {
    return json({ error: "server", message: error instanceof Error ? error.message : "Something went wrong." }, 500)
  }
}

const runs = new Set<Promise<unknown>>()

async function acceptResume(desk: Desk, request: Request): Promise<Response> {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return json({ error: "resume", message: "The upload did not arrive." }, 400)
  }
  const file = form.get("resume")
  if (!(file instanceof File)) return json({ error: "missing", message: "Choose a resume file." }, 400)
  if (file.size > 5_000_000) return json({ error: "large", message: "The resume must be under 5 MB." }, 400)
  try {
    const text = await textFromUpload(file.name || "resume.txt", new Uint8Array(await file.arrayBuffer()))
    const profile = parseResume(text)
    const record = await runSearch({
      profile,
      memory: desk.memory,
      store: desk.store,
      boards: liveBoards(),
      now: new Date(),
      refresh: desk.store.listJobs().length === 0
    })
    desk.profile = profile
    desk.resumeText = text
    desk.uploaded = true
    return json({ ok: true, name: profile.name, ranked: record.ranked })
  } catch (error) {
    return json({ error: "resume", message: error instanceof Error ? error.message : "The resume could not be read." }, 400)
  }
}

function resumePayload(desk: Desk) {
  if (!desk.uploaded || !desk.profile) return { uploaded: false }
  return {
    uploaded: true,
    name: desk.profile.name,
    text: desk.resumeText,
    roles: desk.profile.roles.map((role) => ({
      org: role.org,
      title: role.title,
      start: role.start,
      end: role.end,
      facts: role.facts.map((fact) => fact.text)
    }))
  }
}

async function runOnce(desk: Desk, body: Record<string, unknown>): Promise<Response> {
  if (!desk.profile) return json({ error: "need_resume", message: "Upload a resume first." }, 409)
  if (runs.size) return json({ error: "busy", message: "A search is already running." }, 409)
  const work = runSearch({
    profile: desk.profile,
    memory: desk.memory,
    store: desk.store,
    boards: liveBoards(),
    now: new Date(),
    refresh: body.refresh === true
  })
  runs.add(work)
  try {
    return json(await work)
  } finally {
    runs.delete(work)
  }
}

async function statePayload(desk: Desk, tab: DeskTab) {
  if (!desk.profile) return { error: "need_resume" }
  const feedback = await desk.memory.allFeedback()
  const jobs = desk.store.listJobs()
  const visible = jobsForTab(jobs, feedback, tab)
  const counts = { interview: 0, stretch: 0, screened: 0, saved: 0, passed: 0 }
  for (const job of jobs) {
    if (!job.rank) continue
    if (feedback[job.posting.id] === "pass") {
      counts.passed += 1
      continue
    }
    if (job.rank.band === "interview") counts.interview += 1
    else if (job.rank.band === "stretch") counts.stretch += 1
    else if (job.rank.band === "screened-out") counts.screened += 1
    if (feedback[job.posting.id] === "save") counts.saved += 1
  }
  return {
    tab,
    profile: {
      name: desk.profile.name,
      fullTime: formatMonths(fullTimeMonths(desk.profile, new Date())),
      roles: desk.profile.roles.map((role) => ({ org: role.org, title: role.title, start: role.start, end: role.end }))
    },
    redis: desk.redis,
    schedule: await desk.memory.getSchedule(),
    preferences: await desk.memory.getPreferences(),
    lastRun: desk.store.lastRun(),
    counts,
    jobs: visible.map((job) => ({
      id: job.posting.id,
      title: job.posting.title,
      company: job.posting.company,
      location: job.posting.location,
      url: job.posting.url,
      source: job.posting.source,
      sourceLabel: sourceLabel[job.posting.source],
      score: job.rank?.score ?? 0,
      band: job.rank?.band,
      feedback: feedback[job.posting.id] ?? null,
      overlapCount: job.rank?.overlaps.filter((overlap) => overlap.kind === "bullet").length ?? 0,
      gapTerms: job.rank?.gaps.map((gap) => gap.term) ?? []
    }))
  }
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status })
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text()
  if (text.length > 100_000) throw new Error("Body is too large.")
  if (!text) return {}
  const parsed = JSON.parse(text) as unknown
  return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
}

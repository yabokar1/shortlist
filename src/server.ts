import { createServer, type IncomingMessage, type ServerResponse } from "node:http"
import { readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { draftApplication, DraftError, reviewStatus } from "./apply/draft.js"
import { readPublicPage } from "./apply/read.js"
import { visibleJobs } from "./desk.js"
import { loadEnv } from "./env.js"
import { narrate } from "./explain.js"
import { clampInterval, type AgentMemory } from "./memory/types.js"
import { RedisMemory } from "./memory/redis.js"
import { formatMonths, fullTimeMonths, loadProfile } from "./profile.js"
import { liveBoards, sourceLabel } from "./search/boards.js"
import { runSearch } from "./search/run.js"
import { SqliteStore } from "./store/sqlite.js"
import type { JobStore } from "./store/types.js"
import type { Profile } from "./types.js"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const publicDir = path.join(root, "public")

loadEnv(path.join(root, ".env"))

const pages: Record<string, string> = {
  "/": "index.html",
  "/app.css": "app.css",
  "/app.js": "app.js"
}

export function createHandler(deps: { profile: Profile; store: JobStore; memory: AgentMemory | null; now?: () => Date }) {
  let running = false
  return async function handle(req: IncomingMessage, res: ServerResponse) {
    const url = new URL(req.url || "/", "http://127.0.0.1")
    try {
      if (req.method === "GET" && pages[url.pathname]) {
        const file = pages[url.pathname]
        const body = await readFile(path.join(publicDir, file))
        res.writeHead(200, { "content-type": file.endsWith(".css") ? "text/css; charset=utf-8" : file.endsWith(".js") ? "text/javascript; charset=utf-8" : "text/html; charset=utf-8" })
        res.end(body)
        return
      }
      if (req.method === "GET" && url.pathname === "/api/state") {
        await sendState(deps, url.searchParams.get("band") === "screened" ? "screened" : "active", res)
        return
      }
      if (!deps.memory) {
        send(res, 503, { error: "redis_unavailable", message: "Redis is not running. Start Redis on 127.0.0.1:6379 and refresh." })
        return
      }
      if (req.method === "POST" && url.pathname === "/api/runs") {
        if (running) {
          send(res, 409, { error: "busy", message: "A search is already running." })
          return
        }
        const body = await readJson(req)
        running = true
        try {
          const record = await runSearch({
            profile: deps.profile,
            memory: deps.memory,
            store: deps.store,
            boards: liveBoards(),
            now: (deps.now ?? (() => new Date()))(),
            refresh: body.refresh === true
          })
          send(res, 200, record)
        } finally {
          running = false
        }
        return
      }
      if (req.method === "PUT" && url.pathname === "/api/preferences") {
        const body = await readJson(req)
        const exclude = Array.isArray(body.exclude) ? body.exclude.map(String) : []
        const locations = Array.isArray(body.locations) ? body.locations.map(String) : []
        await deps.memory.setPreferences({ exclude, locations })
        if (typeof body.intervalMinutes === "number") {
          const schedule = await deps.memory.getSchedule()
          await deps.memory.setSchedule({ ...schedule, intervalMinutes: clampInterval(body.intervalMinutes) })
        }
        send(res, 200, { ok: true })
        return
      }
      const action = url.pathname.match(/^\/api\/jobs\/([^/]+)\/(read|draft|review|feedback|explain)$/)
      const plain = url.pathname.match(/^\/api\/jobs\/([^/]+)$/)
      const id = decodeURIComponent((action?.[1] || plain?.[1] || "").trim())
      if (!id) {
        send(res, 404, { error: "not_found" })
        return
      }
      const job = await deps.store.get(id)
      if (!job) {
        send(res, 404, { error: "not_found", message: "That posting is not in the desk." })
        return
      }
      if (req.method === "GET" && plain) {
        send(res, 200, {
          posting: job.posting,
          pageText: job.pageText,
          rank: job.rank,
          draft: await deps.store.getDraft(id),
          sourceLabel: sourceLabel[job.posting.source],
          feedback: await deps.memory.feedbackOf(id)
        })
        return
      }
      if (!action || req.method !== "POST") {
        send(res, 404, { error: "not_found" })
        return
      }
      const body = await readJson(req)
      if (action[2] === "feedback") {
        if (body.decision !== "save" && body.decision !== "pass") {
          send(res, 400, { error: "bad_decision" })
          return
        }
        await deps.memory.setFeedback(id, body.decision)
        send(res, 200, { ok: true })
        return
      }
      if (action[2] === "read") {
        const page = await readPublicPage(job.posting.url)
        if (!page.ok) {
          send(res, 400, { error: "page", message: page.reason })
          return
        }
        await deps.store.setPageText(id, page.text)
        send(res, 200, { text: page.text })
        return
      }
      if (action[2] === "explain") {
        if (!job.rank) {
          send(res, 409, { error: "unranked" })
          return
        }
        send(res, 200, await narrate(job.rank))
        return
      }
      if (!job.rank) {
        send(res, 409, { error: "unranked", message: "Re-rank before drafting." })
        return
      }
      if (action[2] === "draft") {
        try {
          const draft = draftApplication(deps.profile, job.posting, job.rank)
          await deps.store.saveDraft(id, draft, new Date().toISOString())
          send(res, 200, draft)
        } catch (error) {
          if (error instanceof DraftError) {
            send(res, 409, { error: "screened-out", message: "This posting was screened out. There is no letter to send." })
            return
          }
          throw error
        }
        return
      }
      try {
        const status = reviewStatus(String(body.status || ""))
        if (status === "approved" && body.confirmed !== true) {
          send(res, 400, { error: "confirm", message: "Read the letter and the do-not-claim notes, then confirm." })
          return
        }
        const existing = (await deps.store.getDraft(id)) ?? draftApplication(deps.profile, job.posting, job.rank)
        const next = { ...existing, status }
        await deps.store.saveDraft(id, next, new Date().toISOString())
        send(res, 200, next)
      } catch (error) {
        if (error instanceof DraftError) {
          send(res, 409, { error: "screened-out", message: "This posting was screened out. There is no letter to send." })
          return
        }
        send(res, 400, { error: "bad_status", message: error instanceof Error ? error.message : "The agent does not submit applications." })
      }
    } catch (error) {
      send(res, 500, { error: "server", message: error instanceof Error ? error.message : "Something went wrong." })
    }
  }
}

async function sendState(deps: { profile: Profile; store: JobStore; memory: AgentMemory | null }, band: "active" | "screened", res: ServerResponse) {
  const feedback = deps.memory ? await deps.memory.allFeedback() : {}
  const jobs = await deps.store.listJobs()
  const visible = visibleJobs(jobs, feedback, band)
  const counts = { interview: 0, stretch: 0, screened: 0, saved: 0, passed: 0 }
  for (const job of jobs) {
    if (feedback[job.posting.id] === "pass") {
      counts.passed += 1
      continue
    }
    if (job.rank?.band === "interview") counts.interview += 1
    else if (job.rank?.band === "stretch") counts.stretch += 1
    else if (job.rank?.band === "screened-out") counts.screened += 1
    if (feedback[job.posting.id] === "save") counts.saved += 1
  }
  send(res, 200, {
    profile: {
      name: deps.profile.name,
      fullTime: formatMonths(fullTimeMonths(deps.profile, new Date())),
      roles: deps.profile.roles.map((role) => ({ org: role.org, title: role.title, start: role.start, end: role.end }))
    },
    redis: Boolean(deps.memory),
    schedule: deps.memory ? await deps.memory.getSchedule() : null,
    preferences: deps.memory ? await deps.memory.getPreferences() : null,
    lastRun: await deps.store.lastRun(),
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
  })
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" })
  res.end(JSON.stringify(body))
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > 100_000) throw new Error("Body is too large.")
    chunks.push(buffer)
  }
  if (!chunks.length) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown
  return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
}

const entry = process.argv[1] || ""
const isMain = entry.endsWith(`${path.sep}server.ts`) || entry.endsWith(`${path.sep}server.js`) || entry.endsWith("/server.ts")

if (isMain) {
  const profile = loadProfile(path.join(root, "data", "profile.json"))
  const store = new SqliteStore(path.join(root, "data", "shortlist.sqlite"))
  let memory: AgentMemory | null = null
  try {
    memory = await RedisMemory.connect()
  } catch {
    memory = null
  }
  const handle = createHandler({ profile, store, memory })
  if (memory && (await store.listJobs()).length === 0) {
    await runSearch({ profile, memory, store, boards: liveBoards(), now: new Date(), refresh: true })
  }
  if (memory) {
    setInterval(() => {
      void (async () => {
        const schedule = await memory!.getSchedule()
        if (!schedule.nextRunAt || Date.parse(schedule.nextRunAt) > Date.now()) return
        await runSearch({ profile, memory: memory!, store, boards: liveBoards(), now: new Date(), refresh: true })
      })()
    }, 60_000)
  }
  const port = Number(process.env.PORT || 4174)
  createServer((req, res) => {
    void handle(req, res)
  }).listen(port, "127.0.0.1", () => {
    console.log(`Shortlist is on http://127.0.0.1:${port}`)
  })
}

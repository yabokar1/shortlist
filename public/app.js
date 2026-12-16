const app = document.querySelector("#app")
const status = document.querySelector("#status")
let band = "active"
let state = null
let selected = null
let detail = null

document.querySelector("#rerank").addEventListener("click", () => run(false))
document.querySelector("#refresh").addEventListener("click", () => run(true))

await load()

async function load() {
  const response = await fetch(`/api/state?band=${band}`)
  state = await response.json()
  render()
}

async function run(refresh) {
  setStatus(refresh ? "Asking the boards…" : "Re-ranking saved postings…")
  const response = await fetch("/api/runs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ refresh })
  })
  const body = await response.json()
  if (!response.ok) {
    setStatus(body.message || "The run did not finish.")
    return
  }
  const skipped = body.detail?.skipped?.length ? ` Skipped ${body.detail.skipped.join(", ")} because the last fetch was inside six hours.` : ""
  const errors = body.detail?.errors?.length ? ` ${body.detail.errors.map((error) => `${error.source}: ${error.message}`).join(" ")}` : ""
  setStatus(`Ranked ${body.ranked}. New postings this fetch: ${body.found}.${skipped}${errors}`)
  await load()
}

function render() {
  app.replaceChildren()
  const layout = document.createElement("div")
  layout.className = selected ? "layout open" : "layout"
  layout.append(rail(), list())
  if (selected) layout.append(detailPane())
  app.append(layout)
}

function rail() {
  const node = document.createElement("aside")
  node.className = "rail"
  const counts = state.counts || {}
  node.append(h2("Resume"))
  node.append(p(`${state.profile.name}. Full-time span used for years: ${state.profile.fullTime}.`))
  for (const role of state.profile.roles) {
    node.append(p(`${role.title}, ${role.org}`))
  }
  node.append(h2("Memory"))
  node.append(
    p(
      state.durable
        ? "Saves, passes, letters, and the schedule stay in the desk database."
        : state.redis
          ? "Redis is holding seen jobs, saves, passes, and the schedule."
          : "Saves and passes stay for this run of the site. A restart clears them."
    )
  )
  if (state.schedule) {
    node.append(p(`Next search: ${state.schedule.nextRunAt ? new Date(state.schedule.nextRunAt).toLocaleString() : "after the first run"}.`))
  }
  node.append(p(`Interview ${counts.interview || 0} · Stretch ${counts.stretch || 0} · Screened ${counts.screened || 0} · Saved ${counts.saved || 0} · Passed ${counts.passed || 0}`))
  const exclude = field("Skip phrases", "exclude", (state.preferences?.exclude || []).join(", "))
  const locations = field("Prefer places", "locations", (state.preferences?.locations || []).join(", "))
  node.append(exclude.label, locations.label)
  const save = button("Save preferences", () => savePreferences(exclude.input.value, locations.input.value))
  const toggle = button(band === "active" ? "Show screened out" : "Show the shortlist", async () => {
    band = band === "active" ? "screened" : "active"
    selected = null
    await load()
  })
  node.append(save, toggle)
  return node
}

function list() {
  const node = document.createElement("section")
  node.className = "list"
  if (!state.jobs.length) {
    node.append(p(band === "screened" ? "Nothing screened out in the saved postings." : "No shortlist yet. Refresh boards, or the saved postings are all passes."))
    return node
  }
  for (const job of state.jobs) {
    const card = document.createElement("button")
    card.type = "button"
    card.className = job.id === selected ? "job on" : "job"
    const title = document.createElement("strong")
    title.textContent = job.title
    card.append(title)
    card.append(p(`${job.company} · ${job.location || "Location not listed"}`))
    const row = document.createElement("div")
    row.className = "row"
    row.append(pill(job.band, `${job.band} · ${job.score}`), span(`${job.sourceLabel} · ${job.overlapCount} resume bullets`))
    if (job.gapTerms.length) row.append(span(`Do not add ${job.gapTerms.join(", ")}`))
    if (job.feedback === "save") row.append(span("Saved"))
    card.append(row)
    card.addEventListener("click", () => openJob(job.id))
    node.append(card)
  }
  return node
}

function detailPane() {
  const node = document.createElement("section")
  node.className = "detail"
  node.id = "detail"
  node.append(p("Loading the posting…"))
  return node
}

async function openJob(id) {
  selected = id
  render()
  const response = await fetch(`/api/jobs/${encodeURIComponent(id)}`)
  detail = await response.json()
  const node = document.querySelector("#detail")
  if (!node || selected !== id) return
  node.replaceChildren()
  if (!response.ok) {
    node.append(p(detail.message || "Could not open that posting."))
    return
  }
  node.append(h2(detail.posting.title))
  node.append(p(`${detail.posting.company} · ${detail.posting.location || ""}`))
  const source = document.createElement("p")
  source.className = "source"
  source.textContent = `Source: ${detail.sourceLabel}. `
  const link = document.createElement("a")
  link.className = "link"
  link.href = detail.posting.url
  link.target = "_blank"
  link.rel = "noreferrer"
  link.textContent = "Open the posting"
  source.append(link)
  node.append(source)

  const rank = detail.rank
  if (rank?.blocked?.length) {
    node.append(h3("Screened out"))
    node.append(listOf(rank.blocked))
  }
  node.append(h3("What matches"))
  const matches = (rank?.overlaps || []).filter((overlap) => overlap.kind === "bullet")
  node.append(matches.length ? listOf(matches.map((overlap) => `${overlap.display}: ${overlap.evidence}`)) : p("No role bullet matches a named requirement."))
  if (rank?.resumeMoves?.length) {
    node.append(h3("Resume notes"))
    node.append(listOf(rank.resumeMoves))
  }

  const controls = document.createElement("div")
  controls.className = "row"
  controls.append(
    button("Draft the letter", () => act("draft")),
    button("Read the public page", () => act("read")),
    button(detail.feedback === "save" ? "Saved" : "Save", () => act("feedback", { decision: "save" })),
    button("Pass", () => act("feedback", { decision: "pass" })),
    button("Rephrase", () => act("explain"))
  )
  node.append(controls)

  if (detail.draft) node.append(letterBlock(detail.draft))
  if (detail.pageText) {
    node.append(h3("Public page"))
    const page = document.createElement("div")
    page.className = "page"
    page.textContent = detail.pageText.slice(0, 2500)
    node.append(page)
  }
  if (detail.narration) {
    node.append(h3(`Explanation · ${detail.narration.narrationSource}`))
    node.append(p(detail.narration.text))
    node.append(p("The score still comes from the rules engine."))
  }
}

function letterBlock(draft) {
  const wrap = document.createElement("div")
  wrap.append(h3(draft.status === "approved" ? "Letter · ready for you to send" : "Letter"))
  const letter = document.createElement("div")
  letter.className = "letter"
  letter.textContent = draft.letter.map((paragraph) => paragraph.text).join("\n\n")
  wrap.append(letter)
  if (draft.notes?.length) {
    wrap.append(h3("Not part of the letter"))
    const notes = document.createElement("div")
    notes.className = "notes"
    notes.textContent = draft.notes.join("\n\n")
    wrap.append(notes)
  }
  const checks = document.createElement("label")
  checks.className = "checks"
  const box = document.createElement("input")
  box.type = "checkbox"
  checks.append(box, document.createTextNode(" I read the letter and the notes."))
  const approve = button("I'll send this", () => act("review", { status: "approved", confirmed: box.checked }))
  const discard = button("Discard", () => act("review", { status: "discarded", confirmed: false }))
  wrap.append(checks, approve, discard)
  return wrap
}

async function act(name, body) {
  const response = await fetch(`/api/jobs/${encodeURIComponent(selected)}/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {})
  })
  const payload = await response.json()
  if (!response.ok) {
    setStatus(payload.message || "That did not work.")
    return
  }
  if (name === "feedback" && body.decision === "pass") {
    selected = null
    setStatus("Passed. It stays passed.")
    await load()
    return
  }
  if (name === "review" && payload.status === "approved") setStatus("Marked ready. Shortlist did not send it.")
  await openJob(selected)
  if (name === "explain") {
    const node = document.querySelector("#detail")
    if (!node) return
    node.append(h3(`Explanation · ${payload.narrationSource}`))
    node.append(p(payload.text))
    node.append(p("The score still comes from the rules engine."))
  }
}

async function savePreferences(exclude, locations) {
  const response = await fetch("/api/preferences", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      exclude: split(exclude),
      locations: split(locations)
    })
  })
  const body = await response.json()
  if (!response.ok) {
    setStatus(body.message || "Could not save preferences.")
    return
  }
  setStatus("Preferences saved. Re-ranking…")
  await run(false)
}

function split(value) {
  return value.split(",").map((item) => item.trim()).filter(Boolean)
}

function h2(text) { return tag("h2", text) }
function h3(text) { return tag("h3", text) }
function p(text) { return tag("p", text) }
function span(text) { return tag("span", "meta", text) }
function tag(name, className, text) {
  if (text === undefined) {
    text = className
    className = ""
  }
  const node = document.createElement(name)
  if (className) node.className = className
  node.textContent = text
  return node
}
function pill(bandName, text) {
  const node = tag("span", `pill ${bandName}`, text)
  return node
}
function listOf(items) {
  const node = document.createElement("ul")
  for (const item of items) node.append(tag("li", item))
  return node
}
function button(text, onClick) {
  const node = document.createElement("button")
  node.type = "button"
  node.textContent = text
  node.addEventListener("click", onClick)
  return node
}
function field(label, name, value) {
  const wrap = document.createElement("label")
  wrap.textContent = label
  const input = document.createElement("input")
  input.type = "text"
  input.name = name
  input.value = value
  wrap.append(input)
  return { label: wrap, input }
}
function setStatus(text) { status.textContent = text }

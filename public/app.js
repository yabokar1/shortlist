const app = document.querySelector("#app")
const tabs = [
  ["interview", "Interview"],
  ["screened", "Screened"],
  ["saved", "Saved"],
  ["passed", "Passed"],
  ["resume", "Resume"]
]
let tab = "interview"
let state = null
let resume = null
let selected = null
let detail = null
let screen = "upload"

await boot()

async function boot() {
  const response = await fetch("/api/resume")
  resume = await response.json()
  if (!resume.uploaded) {
    screen = "upload"
    render()
    return
  }
  screen = "desk"
  await load()
}

async function load() {
  if (tab === "resume") {
    const response = await fetch("/api/resume")
    resume = await response.json()
    render()
    return
  }
  const response = await fetch(`/api/state?tab=${tab}`)
  state = await response.json()
  if (state.error === "need_resume") {
    screen = "upload"
    render()
    return
  }
  screen = "desk"
  render()
}

function render() {
  app.replaceChildren()
  if (screen === "upload") {
    app.append(uploadScreen())
    return
  }
  if (screen === "loading") {
    app.append(loadingScreen())
    return
  }
  app.append(header(), tabBar())
  if (tab === "resume") app.append(resumeScreen())
  else app.append(jobsScreen())
}

function uploadScreen() {
  const node = document.createElement("section")
  node.className = "gate"
  node.append(tag("p", "kicker", "Job search desk"))
  node.append(tag("h1", "Shortlist"))
  node.append(tag("p", "lede", "Upload a resume. The desk reads it, searches public boards, and sorts the postings."))
  const form = document.createElement("form")
  form.className = "upload"
  const input = document.createElement("input")
  input.type = "file"
  input.name = "resume"
  input.accept = ".pdf,.txt,.md,application/pdf,text/plain"
  input.required = true
  const submit = button("Upload resume", () => {})
  submit.className = "solid"
  submit.type = "submit"
  form.append(input, submit)
  form.addEventListener("submit", (event) => {
    event.preventDefault()
    if (!input.files?.[0]) return
    void upload(input.files[0])
  })
  node.append(form)
  if (resume?.uploaded) node.append(button("Back to jobs", () => { screen = "desk"; void load() }))
  return node
}

function loadingScreen() {
  const node = document.createElement("section")
  node.className = "gate"
  node.append(tag("p", "kicker", "Working"))
  node.append(tag("h1", "Reading your resume"))
  node.append(tag("p", "lede", "Searching public boards and ranking the postings against what you uploaded."))
  const bar = document.createElement("div")
  bar.className = "bar"
  node.append(bar)
  return node
}

async function upload(file) {
  screen = "loading"
  selected = null
  render()
  const body = new FormData()
  body.append("resume", file)
  const response = await fetch("/api/resume", { method: "POST", body })
  const payload = await response.json()
  if (!response.ok) {
    screen = "upload"
    render()
    const note = tag("p", "notes", payload.message || "The resume could not be read.")
    app.querySelector(".gate")?.append(note)
    return
  }
  tab = "interview"
  screen = "desk"
  await boot()
}

function header() {
  const node = document.createElement("header")
  const copy = document.createElement("div")
  copy.append(tag("p", "kicker", "Job search desk"))
  copy.append(tag("h1", "Shortlist"))
  copy.append(tag("p", "lede", resume?.name ? `Ranked against ${resume.name}.` : "Ranked against the uploaded resume."))
  const actions = document.createElement("div")
  actions.className = "actions"
  actions.append(button("Replace resume", () => { screen = "upload"; render() }))
  node.append(copy, actions)
  return node
}

function tabBar() {
  const node = document.createElement("nav")
  node.className = "tabs"
  const counts = state?.counts || {}
  const numbers = {
    interview: (counts.interview || 0) + (counts.stretch || 0),
    screened: counts.screened || 0,
    saved: counts.saved || 0,
    passed: counts.passed || 0,
    resume: ""
  }
  for (const [id, label] of tabs) {
    const item = button(numbers[id] === "" ? label : `${label} ${numbers[id]}`, () => {
      tab = id
      selected = null
      void load()
    })
    if (tab === id) item.setAttribute("aria-selected", "true")
    node.append(item)
  }
  return node
}

function jobsScreen() {
  const layout = document.createElement("div")
  layout.className = selected ? "layout open single" : "layout single"
  layout.append(list())
  if (selected) layout.append(detailPane())
  return layout
}

function list() {
  const node = document.createElement("section")
  node.className = "list"
  const jobs = state?.jobs || []
  if (tab === "interview" && jobs.length && !state?.counts?.interview) {
    node.append(tag("p", "note", "None of these cleared the interview bar. They are stretch matches."))
  }
  if (!jobs.length) {
    const empty = {
      interview: "No interview or stretch postings in this search.",
      screened: "Nothing was screened out.",
      saved: "You have not saved a posting.",
      passed: "You have not passed on a posting."
    }
    node.append(tag("p", "empty", empty[tab] || "Nothing here."))
    return node
  }
  for (const job of jobs) {
    const card = document.createElement("button")
    card.type = "button"
    card.className = job.id === selected ? "job on" : "job"
    const title = document.createElement("strong")
    title.textContent = job.title
    card.append(title)
    card.append(tag("p", "", `${job.company} · ${job.location || "Location not listed"}`))
    const row = document.createElement("div")
    row.className = "row"
    row.append(pill(job.band, `${job.band} · ${job.score}`), tag("span", "meta", `${job.sourceLabel} · ${job.overlapCount} resume bullets`))
    if (job.gapTerms.length) row.append(tag("span", "meta", `Do not add ${job.gapTerms.join(", ")}`))
    if (job.feedback === "save") row.append(tag("span", "meta", "Saved"))
    card.append(row)
    card.addEventListener("click", () => openJob(job.id))
    node.append(card)
  }
  return node
}

function resumeScreen() {
  const node = document.createElement("section")
  node.className = "list resume"
  node.append(tag("h2", resume?.name || "Resume"))
  if (resume?.roles?.length) {
    for (const role of resume.roles) {
      node.append(tag("h3", `${role.title}, ${role.org}`))
      node.append(tag("p", "meta", `${role.start} – ${role.end || "present"}`))
      node.append(listOf(role.facts || []))
    }
  }
  node.append(tag("h3", "Uploaded text"))
  const block = document.createElement("div")
  block.className = "letter"
  block.textContent = resume?.text || ""
  node.append(block)
  return node
}

function detailPane() {
  const node = document.createElement("section")
  node.className = "detail"
  node.id = "detail"
  node.append(tag("p", "", "Loading the posting…"))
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
    node.append(tag("p", "", detail.message || "Could not open that posting."))
    return
  }
  node.append(tag("h2", detail.posting.title))
  node.append(tag("p", "", `${detail.posting.company} · ${detail.posting.location || ""}`))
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
    node.append(tag("h3", "Screened out"))
    node.append(listOf(rank.blocked))
  }
  node.append(tag("h3", "What matches"))
  const matches = (rank?.overlaps || []).filter((overlap) => overlap.kind === "bullet")
  node.append(matches.length ? listOf(matches.map((overlap) => `${overlap.display}: ${overlap.evidence}`)) : tag("p", "", "No role bullet matches a named requirement."))
  if (rank?.resumeMoves?.length) {
    node.append(tag("h3", "Resume notes"))
    node.append(listOf(rank.resumeMoves.slice(0, 6)))
  }
  const controls = document.createElement("div")
  controls.className = "row"
  controls.append(
    button("Draft the letter", () => act("draft")),
    button("Read the public page", () => act("read")),
    button(detail.feedback === "save" ? "Saved" : "Save", () => act("feedback", { decision: "save" })),
    button("Pass", () => act("feedback", { decision: "pass" }))
  )
  node.append(controls)
  if (detail.draft) node.append(letterBlock(detail.draft))
  if (detail.pageText) {
    node.append(tag("h3", "Public page"))
    const page = document.createElement("div")
    page.className = "page"
    page.textContent = detail.pageText.slice(0, 2500)
    node.append(page)
  }
}

function letterBlock(draft) {
  const wrap = document.createElement("div")
  wrap.append(tag("h3", draft.status === "approved" ? "Letter · ready for you to send" : "Letter"))
  const letter = document.createElement("div")
  letter.className = "letter"
  letter.textContent = draft.letter.map((paragraph) => paragraph.text).join("\n\n")
  wrap.append(letter)
  if (draft.notes?.length) {
    wrap.append(tag("h3", "Not part of the letter"))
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
  wrap.append(checks, button("I'll send this", () => act("review", { status: "approved", confirmed: box.checked })), button("Discard", () => act("review", { status: "discarded", confirmed: false })))
  return wrap
}

async function act(name, body) {
  const response = await fetch(`/api/jobs/${encodeURIComponent(selected)}/${name}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {})
  })
  const payload = await response.json()
  if (!response.ok) return
  if (name === "feedback") {
    if (body.decision === "pass") selected = null
    await load()
    if (selected) await openJob(selected)
    return
  }
  await openJob(selected)
}

function tag(name, className, text) {
  if (text === undefined) {
    text = className
    className = ""
  }
  const node = document.createElement(name)
  if (className) node.className = className
  if (text) node.textContent = text
  return node
}
function pill(bandName, text) {
  return tag("span", `pill ${bandName}`, text)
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

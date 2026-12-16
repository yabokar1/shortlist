import { stripHtml } from "../text.js"
import type { Posting, Source } from "../types.js"

export const sourceLabel: Record<Source, string> = {
  remotive: "Remotive",
  remoteok: "Remote OK",
  arbeitnow: "Arbeitnow"
}

const softwareTitle = /\b(software|engineer|developer|backend|back-end|frontend|front-end|full[ -]?stack|sdet|devops|data engineer)\b/i

export function keepTitle(title: string): boolean {
  return softwareTitle.test(title)
}

type RemoteJob = {
  id?: number | string
  title?: string
  company_name?: string
  candidate_required_location?: string
  url?: string
  description?: string
  tags?: string[]
  salary?: string
  publication_date?: string
  position?: string
  company?: string
  location?: string
  apply_url?: string
  date?: string
  salary_min?: number
  salary_max?: number
  slug?: string
  remote?: boolean
  created_at?: number | string
  job_types?: string[]
}

export function fromRemotive(job: RemoteJob): Posting | null {
  if (!job.id || !job.title || !job.url || !job.company_name) return null
  const posting = base("remotive", String(job.id), job.title, job.company_name, job.candidate_required_location || "Remote", job.url, job.description || "", job.tags ?? [], job.salary || null, job.publication_date || null)
  return keepTitle(posting.title) ? posting : null
}

export function fromRemoteOk(job: RemoteJob): Posting | null {
  if (!job.id || !job.position || !job.company) return null
  const url = job.apply_url || job.url || `https://remoteok.com/l/${job.id}`
  const salary = job.salary_min || job.salary_max ? [job.salary_min, job.salary_max].filter(Boolean).join("–") : null
  const tags = (job.tags ?? []).filter((tag) => typeof tag === "string")
  const posting = base("remoteok", String(job.id), job.position, job.company, job.location || "Remote", url, job.description || "", tags, salary, job.date || null)
  return keepTitle(posting.title) ? posting : null
}

export function fromArbeitnow(job: RemoteJob): Posting | null {
  if (!job.slug || !job.title || !job.company_name || !job.url) return null
  const tags = [...(job.tags ?? []), ...(job.job_types ?? [])]
  const posting = base("arbeitnow", job.slug, job.title, job.company_name, job.location || (job.remote ? "Remote" : ""), job.url, job.description || "", tags, null, job.created_at ? String(job.created_at) : null)
  return keepTitle(posting.title) ? posting : null
}

function base(source: Source, id: string, title: string, company: string, location: string, url: string, description: string, tags: string[], salary: string | null, publishedAt: string | null): Posting {
  return {
    id: `${source}:${id}`,
    source,
    title: stripHtml(title),
    company: stripHtml(company),
    location: stripHtml(location),
    url,
    description: stripHtml(description).slice(0, 20000),
    tags,
    salary,
    publishedAt
  }
}

export type Board = {
  name: Source
  fetch: () => Promise<Posting[]>
}

export function liveBoards(fetchImpl: typeof fetch = fetch): Board[] {
  return [
    {
      name: "remotive",
      async fetch() {
        const response = await fetchImpl("https://remotive.com/api/remote-jobs?search=software%20engineer", { headers: { "user-agent": "shortlist/0.1" } })
        if (!response.ok) throw new Error(`Remotive returned ${response.status}`)
        const body = (await response.json()) as { jobs?: RemoteJob[] }
        return (body.jobs ?? []).map(fromRemotive).filter((job): job is Posting => job !== null)
      }
    },
    {
      name: "remoteok",
      async fetch() {
        const response = await fetchImpl("https://remoteok.com/api", { headers: { "user-agent": "shortlist/0.1" } })
        if (!response.ok) throw new Error(`Remote OK returned ${response.status}`)
        const body = (await response.json()) as RemoteJob[]
        return body.map(fromRemoteOk).filter((job): job is Posting => job !== null)
      }
    },
    {
      name: "arbeitnow",
      async fetch() {
        const response = await fetchImpl("https://www.arbeitnow.com/api/job-board-api", { headers: { "user-agent": "shortlist/0.1" } })
        if (!response.ok) throw new Error(`Arbeitnow returned ${response.status}`)
        const body = (await response.json()) as { data?: RemoteJob[] }
        return (body.data ?? []).map(fromArbeitnow).filter((job): job is Posting => job !== null)
      }
    }
  ]
}

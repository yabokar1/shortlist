import { stripHtml } from "../text.js"
import { publicJobUrl } from "./page.js"

export async function readPublicPage(value: string, fetchImpl: typeof fetch = fetch): Promise<{ ok: true; text: string } | { ok: false; reason: string }> {
  const url = publicJobUrl(value)
  if (!url) return { ok: false, reason: "Only a public https job page can be read." }
  try {
    const response = await fetchImpl(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(8000),
      headers: { "user-agent": "shortlist/0.1 (personal job desk; reads the public posting)" }
    })
    const finalUrl = publicJobUrl(response.url)
    if (!response.ok || !finalUrl) return { ok: false, reason: "The public page did not load." }
    const raw = await response.text()
    const text = stripHtml(raw).slice(0, 8000)
    if (!text) return { ok: false, reason: "The public page had no text." }
    return { ok: true, text }
  } catch {
    return { ok: false, reason: "The public page did not load." }
  }
}

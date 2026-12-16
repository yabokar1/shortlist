import type { Rank } from "./types.js"

export async function narrate(
  rank: Rank,
  env: { OPENAI_API_KEY?: string; GEMINI_API_KEY?: string; OPENAI_MODEL?: string; GEMINI_MODEL?: string } = process.env as Record<string, string | undefined>
): Promise<{ narrationSource: "rules" | "openai" | "gemini"; text: string; scoreSource: "rules" }> {
  const rules = rank.rationale.join(" ")
  const packet = JSON.stringify({
    score: rank.score,
    band: rank.band,
    fullTime: rank.fullTime,
    rationale: rank.rationale,
    gaps: rank.gaps,
    blocked: rank.blocked
  })
  try {
    if (env.OPENAI_API_KEY) {
      const text = await completeOpenAi(packet, env.OPENAI_API_KEY, env.OPENAI_MODEL || "gpt-4o-mini")
      if (text) return { narrationSource: "openai", text, scoreSource: "rules" }
    } else if (env.GEMINI_API_KEY) {
      const text = await completeGemini(packet, env.GEMINI_API_KEY, env.GEMINI_MODEL || "gemini-2.0-flash")
      if (text) return { narrationSource: "gemini", text, scoreSource: "rules" }
    }
  } catch {
    return { narrationSource: "rules", text: rules, scoreSource: "rules" }
  }
  return { narrationSource: "rules", text: rules, scoreSource: "rules" }
}

async function completeOpenAi(packet: string, key: string, model: string): Promise<string> {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [
        { role: "system", content: instruction },
        { role: "user", content: packet }
      ]
    }),
    signal: AbortSignal.timeout(20000)
  })
  if (!response.ok) throw new Error(`OpenAI returned ${response.status}`)
  const body = (await response.json()) as { choices?: { message?: { content?: string } }[] }
  return body.choices?.[0]?.message?.content?.trim() || ""
}

async function completeGemini(packet: string, key: string, model: string): Promise<string> {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: `${instruction}\n\n${packet}` }] }]
    }),
    signal: AbortSignal.timeout(20000)
  })
  if (!response.ok) throw new Error(`Gemini returned ${response.status}`)
  const body = (await response.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] }
  return body.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || ""
}

const instruction = "Rewrite this job-rank explanation in four short sentences. Use only the JSON. Do not add employers, tools, dates, or numbers that are not in the JSON. Do not change the score or the band. The score was computed by a rules engine, not by you."

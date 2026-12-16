const blockedHosts = new Set(["localhost", "localhost.localdomain"])

export function publicJobUrl(value: string): URL | null {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return null
  }
  if (url.protocol !== "https:" || url.username || url.password) return null
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "")
  if (blockedHosts.has(host) || host.endsWith(".local") || host.endsWith(".internal")) return null
  if (isPrivateAddress(host)) return null
  return url
}

function isPrivateAddress(host: string): boolean {
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!ipv4) return host === "::1" || host.startsWith("fe80:") || /^f[cd][0-9a-f:]+$/i.test(host)
  const parts = ipv4.slice(1).map(Number)
  if (parts.some((part) => part > 255)) return true
  const [a, b] = parts
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127)
}

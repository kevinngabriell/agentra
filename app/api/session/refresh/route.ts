import type { NextRequest } from "next/server"
import { callApi, clearSession, isOwnRequest, readSession, sessionJson, writeSession } from "@/lib/auth/server-session"

/** Trades the cookie's refresh token for a new access token; the rotated refresh token stays in the cookie. */
export async function POST(req: NextRequest) {
  if (!isOwnRequest(req)) return sessionJson({ error: "forbidden" }, 403)
  const session = readSession(req)
  if (!session) return sessionJson({ error: "no_session" }, 401)

  let upstream: Response
  try {
    upstream = await callApi("/auth/refresh", { refresh_token: session.refreshToken })
  } catch {
    return sessionJson({ error: "unavailable" }, 502)
  }
  const json = (await upstream.json().catch(() => null)) as { data?: { access_token?: string; refresh_token?: string } } | null
  const data = json?.data

  if (upstream.ok && data?.access_token && data.refresh_token) {
    const res = sessionJson({ access_token: data.access_token })
    writeSession(res, { refreshToken: data.refresh_token, persist: session.persist })
    return res
  }
  // Only a definitive rejection ends the session; a 5xx or rate limit must not log the user out.
  if ([400, 401, 403, 422].includes(upstream.status)) {
    const res = sessionJson({ error: "expired" }, 401)
    clearSession(res)
    return res
  }
  return sessionJson({ error: "unavailable" }, 502)
}

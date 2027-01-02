import type { NextRequest } from "next/server"
import { callApi, clearSession, isOwnRequest, readSession, sessionJson, writeSession } from "@/lib/auth/server-session"

/** Stores the refresh token of a fresh login in the HttpOnly cookie. */
export async function POST(req: NextRequest) {
  if (!isOwnRequest(req)) return sessionJson({ error: "forbidden" }, 403)
  const body = (await req.json().catch(() => null)) as { refresh_token?: unknown; persist?: unknown } | null
  const token = body?.refresh_token
  // Shape check only: the API verifies the token when it is used.
  if (typeof token !== "string" || token.length > 3000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) {
    return sessionJson({ error: "invalid" }, 400)
  }
  const res = sessionJson({ ok: true })
  writeSession(res, { refreshToken: token, persist: body?.persist === true })
  return res
}

/** Logout: revokes this session in the API and drops the cookie. The cookie goes even if the API is down. */
export async function DELETE(req: NextRequest) {
  if (!isOwnRequest(req)) return sessionJson({ error: "forbidden" }, 403)
  const session = readSession(req)
  if (session) {
    try {
      const upstream = await callApi("/auth/logout", { refresh_token: session.refreshToken })
      if (!upstream.ok && upstream.status !== 401) console.error("Logout: API answered", upstream.status)
    } catch (err) {
      console.error("Logout: API unreachable, the session expires on its own", err)
    }
  }
  const res = sessionJson({ ok: true })
  clearSession(res)
  return res
}

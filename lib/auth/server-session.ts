// Server side of the session (app/api/session/*). The refresh token lives only in an HttpOnly cookie on
// this origin, so page scripts can use a session but can never read the credential that keeps it alive (FI-02).
import { NextResponse, type NextRequest } from "next/server"

const COOKIE = "agentra_rt"
const COOKIE_PATH = "/api/session"
const PERSIST_MAX_AGE = 7 * 24 * 60 * 60 // same lifetime as the API's refresh token

export interface StoredSession {
  refreshToken: string
  /** "Ingat Saya": the cookie survives closing the browser. */
  persist: boolean
}

export function readSession(req: NextRequest): StoredSession | null {
  const raw = req.cookies.get(COOKIE)?.value
  if (!raw) return null
  const persist = raw.startsWith("p.")
  return { refreshToken: raw.slice(2), persist }
}

export function writeSession(res: NextResponse, { refreshToken, persist }: StoredSession) {
  res.cookies.set(COOKIE, `${persist ? "p" : "s"}.${refreshToken}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: COOKIE_PATH,
    ...(persist ? { maxAge: PERSIST_MAX_AGE } : {}),
  })
}

export function clearSession(res: NextResponse) {
  res.cookies.set(COOKIE, "", { httpOnly: true, sameSite: "strict", path: COOKIE_PATH, maxAge: 0 })
}

export function sessionJson(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } })
}

// CSRF: a custom header can't be sent cross-origin without a preflight, and these routes allow none.
export function isOwnRequest(req: NextRequest): boolean {
  return req.headers.get("x-agentra-session") === "1"
}

/** Calls the API from the Next server. API_INTERNAL_URL can point at it directly, bypassing the public proxy. */
export function callApi(path: string, body: unknown): Promise<Response> {
  const base = (process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || "").replace(/\/+$/, "")
  return fetch(`${base}/api/v1${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  })
}

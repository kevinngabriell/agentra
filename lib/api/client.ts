import { getAccessToken, requestAccessToken, saveAccessToken, isOtherAccount, endServerSession, clearTokens, isTokenExpired, onSessionEndedElsewhere } from "@/lib/auth/session"
import { ApiError, NETWORK_ERROR, TIMEOUT_ERROR, baseUrl, errorFromBody, rawFetch, safeParse, translateApiMessage, unwrapList } from "./http"

export { ApiError, translateApiMessage, unwrapList }

// Shared fetch layer for every authenticated call to the Agentra API.
// - Refreshes an expired access token before the request, and retries once on 401.
// - Never calls res.json() blindly: non-JSON bodies (502 HTML pages, 204s) keep their HTTP status.
// - Turns network failures into ApiError(status 0) instead of a bare "Failed to fetch".
// - When the session can't be recovered it clears the tokens and sends the user to /login.

/** True when the API refused a feature because the company's plan doesn't include it (ERR_PLAN_005). */
export function isPlanLockedError(err: unknown): err is ApiError {
  return err instanceof ApiError && err.code === "ERR_PLAN_005"
}

/** Reads `.status` off anything thrown by the API layer (ApiError or the auth helpers). */
export function errorStatus(err: unknown): number | undefined {
  const s = (err as { status?: unknown } | null)?.status
  return typeof s === "number" ? s : undefined
}

/** User-facing message for a caught error, with a fallback for non-Error values. */
export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}

/** Message plus the API `request_id` (when there is one), for error surfaces that show an ID to quote to support. */
export function errorInfo(err: unknown, fallback: string): { message: string; requestId?: string } {
  return { message: errorMessage(err, fallback), requestId: err instanceof ApiError ? err.requestId : undefined }
}

const SESSION_EXPIRED = "Sesi berakhir. Silakan login kembali."

/**
 * Tagged template that percent-encodes every interpolated path segment:
 * apiPath`/policies/${id}/coverages/${coverageId}`
 */
export function apiPath(strings: TemplateStringsArray, ...values: (string | number)[]): string {
  return strings.reduce(
    (acc, s, i) => acc + s + (i < values.length ? encodeURIComponent(String(values[i])) : ""),
    "",
  )
}

/** Appends a query string only when it is non-empty. */
export function withQuery(path: string, qs: URLSearchParams): string {
  const q = qs.toString()
  return q ? `${path}?${q}` : path
}

// Refresh tokens rotate on use, so several requests refreshing in parallel would look like a replay.
// Callers in this tab share one in-flight refresh, and navigator.locks serialises it across tabs
// (FI-17), so each tab sends the cookie the previous one left behind.
let refreshInFlight: Promise<string | null> | null = null

async function doRefresh(stale?: string): Promise<string | null> {
  const current = getAccessToken()
  if (current && current !== stale && !isTokenExpired(current)) return current
  let fresh: string | null
  try {
    fresh = await requestAccessToken()
  } catch {
    // Only a definitive rejection ends the session; a network blip or 5xx must not log the user out.
    throw new ApiError(NETWORK_ERROR, 0)
  }
  if (!fresh) return null
  // Another tab signed in as someone else: this page still shows the old account's data, so reload.
  if (isOtherAccount(fresh)) window.location.assign("/agentra/dashboard")
  saveAccessToken(fresh)
  return fresh
}

function refreshAccessToken(stale?: string): Promise<string | null> {
  if (!refreshInFlight) {
    const run: Promise<string | null> = typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request("agentra-refresh", () => doRefresh(stale)).then((v) => v)
      : doRefresh(stale)
    const p: Promise<string | null> = run.finally(() => { refreshInFlight = null })
    refreshInFlight = p
    return p
  }
  return refreshInFlight
}

async function getValidToken(): Promise<string | null> {
  const at = getAccessToken()
  if (at && !isTokenExpired(at)) return at
  // Nothing in memory after a reload: the refresh cookie brings the session back.
  return refreshAccessToken(at ?? undefined)
}

let redirecting = false

// A page restored from the back/forward cache keeps module state; without this reset a later
// expired session would no longer redirect (FI-32).
if (typeof window !== "undefined") {
  window.addEventListener("pageshow", (e) => { if (e.persisted) redirecting = false })
  // Logout/expiry in another tab: leave here too instead of failing on the next request (FI-07).
  onSessionEndedElsewhere(() => {
    if (window.location.pathname.startsWith("/agentra")) {
      redirectToLogin()
    }
  })
}

function redirectToLogin() {
  clearTokens(false)
  if (typeof window !== "undefined" && !redirecting && !window.location.pathname.startsWith("/login")) {
    redirecting = true
    const from = window.location.pathname + window.location.search
    window.location.assign(`/login?from=${encodeURIComponent(from)}`)
  }
}

// Also drops the refresh cookie: a session the API no longer accepts must not be revived by /login.
function endSession(): ApiError {
  endServerSession().catch(() => {})
  clearTokens()
  redirectToLogin()
  return new ApiError(SESSION_EXPIRED, 401)
}

/**
 * For route guards: resolves true once an access token is in memory, otherwise sends the user to
 * /login?from=<current page> (FI-08). Rejects when the server can't be reached.
 */
export async function ensureSession(): Promise<boolean> {
  if (await getValidToken()) return true
  endSession()
  return false
}

/** Like ensureSession, but stays put when there is no session (the login page). */
export async function restoreSession(): Promise<boolean> {
  return (await getValidToken().catch(() => null)) !== null
}

/** Synchronous guard for pages rendered inside the /agentra layout, where the session is already loaded. */
export function requireSession(): boolean {
  if (getAccessToken()) return true
  endSession()
  return false
}

export interface ApiRequestOptions {
  method?: string
  /** Plain objects are sent as JSON; FormData is passed through untouched. */
  body?: unknown
  signal?: AbortSignal
  headers?: Record<string, string>
  /** Message used when the API returns an error without one. */
  errorMessage?: string
}

/**
 * Sends an authenticated request and returns the raw Response once it is known to be OK.
 * Use for non-JSON payloads (file exports); everything else should use apiFetch.
 */
export async function apiRequest(path: string, opts: ApiRequestOptions = {}): Promise<Response> {
  const token = await getValidToken()
  if (!token) throw endSession()

  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData
  const hasBody = opts.body !== undefined

  const method = opts.method ?? "GET"
  const send = (bearer: string) => rawFetch(path, {
    method,
    signal: opts.signal,
    cache: "no-store",
    // File uploads can legitimately take longer than a JSON call.
    timeoutMs: isForm ? 120_000 : undefined,
    retry: method === "GET",
    headers: {
      Authorization: `Bearer ${bearer}`,
      ...(hasBody && !isForm ? { "Content-Type": "application/json" } : {}),
      ...opts.headers,
    },
    body: !hasBody ? undefined : isForm ? (opts.body as FormData) : JSON.stringify(opts.body),
  })

  let res = await send(token)

  if (res.status === 401) {
    const fresh = await refreshAccessToken(token)
    if (!fresh) throw endSession()
    res = await send(fresh)
    if (res.status === 401) throw endSession()
  }

  if (!res.ok) {
    const json = safeParse(await res.text().catch(() => ""))
    // Reads (page loads, background pickers) show their own inline locked state; only actions the user triggered get the dialog.
    if (opts.method && opts.method !== "GET") announcePlanLimit(json)
    throw errorFromBody(json, res.status, opts.errorMessage)
  }

  return res
}

/** Fired when the API refuses something because of the company's plan (ERR_PLAN_005 feature, ERR_PLAN_006 policy cap). */
export const PLAN_LIMIT_EVENT = "agentra:plan-limit"
export interface PlanLimitDetail { code: string; message: string; requiredPlan?: string }

function announcePlanLimit(json: Record<string, unknown>) {
  if (typeof window === "undefined") return
  const env = json.error as { code?: unknown; message?: unknown; details?: { required_plan?: unknown } } | null | undefined
  const code = typeof env?.code === "string" ? env.code : ""
  if (code !== "ERR_PLAN_005" && code !== "ERR_PLAN_006") return
  const detail: PlanLimitDetail = {
    code,
    message: typeof env?.message === "string" ? env.message : "Fitur ini tidak tersedia di paket Anda.",
    requiredPlan: typeof env?.details?.required_plan === "string" ? env.details.required_plan : undefined,
  }
  window.dispatchEvent(new CustomEvent<PlanLimitDetail>(PLAN_LIMIT_EVENT, { detail }))
}

/** Sends an authenticated request and returns the `data` field of the JSON envelope. */
/**
 * `T` describes the `data` field. Endpoints that answer `{ success: true }` without data resolve to
 * `undefined` at runtime, so declare `T` as `X | undefined` for those (FI-33).
 */
export async function apiFetch<T>(path: string, opts: ApiRequestOptions = {}): Promise<T> {
  let res: Response
  try {
    res = await apiRequest(path, opts)
  } catch (err) {
    // Lists answer 404 ERR_COMMON_020 when no row matches (API listResponse). For the caller that is an
    // empty page, the same shape a 200 list would have had, not an error.
    if (err instanceof ApiError && err.code === EMPTY_LIST_CODE) return { data: [], pagination: null } as T
    throw err
  }
  const json = safeParse(await res.text())
  return json.data as T
}

export interface ApiUploadOptions {
  /** Message used when the API returns an error without one. */
  errorMessage?: string
  /** Called with 0–100 as the request body is sent, and 100 once it is fully sent (the server may still be working). */
  onProgress?: (percent: number) => void
}

/**
 * Sends a FormData upload with the same auth as apiRequest (refresh and retry once on 401), and reports
 * upload progress. fetch cannot report upload progress, so this uses XMLHttpRequest. Resolves to the `data` field.
 */
export async function apiUpload<T>(path: string, form: FormData, opts: ApiUploadOptions = {}): Promise<T> {
  const token = await getValidToken()
  if (!token) throw endSession()

  let res = await sendUpload(path, form, token, opts)
  if (res.status === 401) {
    const fresh = await refreshAccessToken(token)
    if (!fresh) throw endSession()
    res = await sendUpload(path, form, fresh, opts)
    if (res.status === 401) throw endSession()
  }

  const json = safeParse(res.text)
  if (res.status < 200 || res.status >= 300) {
    announcePlanLimit(json)
    throw errorFromBody(json, res.status, opts.errorMessage)
  }
  return json.data as T
}

function sendUpload(path: string, form: FormData, bearer: string, opts: ApiUploadOptions): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${baseUrl()}/api/v1${path}`)
    xhr.setRequestHeader("Authorization", `Bearer ${bearer}`)
    // Same budget as a form request in apiRequest: uploads can take longer than a JSON call.
    xhr.timeout = 120_000
    xhr.responseType = "text"
    opts.onProgress?.(0)
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) opts.onProgress?.(Math.min(100, Math.round((e.loaded / e.total) * 100)))
    }
    xhr.upload.onload = () => opts.onProgress?.(100)
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText })
    xhr.onerror = () => reject(new ApiError(NETWORK_ERROR, 0))
    xhr.ontimeout = () => reject(new ApiError(TIMEOUT_ERROR, 0))
    xhr.send(form)
  })
}

/** Error code of a list endpoint with no matching rows. Keep in step with listResponse() in agentra_api/general.php. */
export const EMPTY_LIST_CODE = "ERR_COMMON_020"

/**
 * Like apiFetch, but resolves to `notFoundValue` on 404 — several list endpoints
 * answer 404 when nothing matches the filter, which is not an error for the UI.
 */
export async function apiFetchOr<T>(path: string, opts: ApiRequestOptions, notFoundValue: T): Promise<T> {
  try {
    return await apiFetch<T>(path, opts)
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return notFoundValue
    throw err
  }
}

/** Downloads a file response, using the server's Content-Disposition filename when present. */
export async function apiDownload(path: string, opts: ApiRequestOptions, fallbackName: string): Promise<{ blob: Blob; filename: string }> {
  const res = await apiRequest(path, opts)
  const blob = await res.blob()
  const disposition = res.headers.get("Content-Disposition") ?? ""
  const match = disposition.match(/filename\*?=(?:UTF-8'')?"?([^";\r\n]+)"?/i)
  let filename = fallbackName
  if (match?.[1]) {
    try { filename = decodeURIComponent(match[1]) } catch { filename = match[1] }
  }
  return { blob, filename }
}

/** Triggers a browser download for a Blob without revoking the URL before the download starts. */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

// Lowest layer of every HTTP call to the Agentra API (FI-16): base URL guard, timeout,
// tolerant JSON parsing, network errors as status 0, and ONE error type for all callers.
// lib/api/client.ts adds the bearer token and refresh on top; the public calls
// (login, register, plans, wilayah) use rawFetch directly.

export const DEFAULT_TIMEOUT_MS = 20_000

export const NETWORK_ERROR = "Koneksi terputus. Periksa internet Anda."
export const TIMEOUT_ERROR = "Server lambat merespons. Coba lagi."

export class ApiError extends Error {
  status: number
  /** Most specific error text the API returned (e.g. `data.error` on a failed delete). */
  detail?: string
  /** Raw parsed JSON body, when there was one. */
  body?: Record<string, unknown>
  /** `error.request_id` from the API envelope, for support to trace the failure. */
  requestId?: string
  /** `error.code` from the API envelope (e.g. ERR_PLAN_005). */
  code?: string
  /** `error.details.required_plan` on plan errors, e.g. "Tim". */
  requiredPlan?: string
  /** Field errors (`errors` object) some endpoints return on validation failures, e.g. registration. */
  errors?: Record<string, string>
  constructor(message: string, status: number, detail?: string, body?: Record<string, unknown>) {
    super(message)
    this.name = "ApiError"
    this.status = status
    this.detail = detail
    this.body = body
    const env = body?.error as { request_id?: unknown; code?: unknown; details?: { required_plan?: unknown } } | null | undefined
    if (typeof env?.request_id === "string" && env.request_id) this.requestId = env.request_id
    if (typeof env?.code === "string" && env.code) this.code = env.code
    if (typeof env?.details?.required_plan === "string") this.requiredPlan = env.details.required_plan
    const errors = body?.errors
    if (errors && typeof errors === "object") this.errors = errors as Record<string, string>
  }
}

/** `NEXT_PUBLIC_API_URL`, or an ApiError instead of requests to ".../undefined/api/v1". */
export function baseUrl(): string {
  const url = process.env.NEXT_PUBLIC_API_URL
  if (!url) throw new ApiError("Alamat server belum dikonfigurasi.", 0)
  return url.replace(/\/+$/, "")
}

export function safeParse(text: string): Record<string, unknown> {
  if (!text) return {}
  try {
    const parsed: unknown = JSON.parse(text)
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {}
  } catch {
    return {}
  }
}

/** Reads and parses a response body without ever throwing on non-JSON (502 HTML pages, 204s). */
export async function readJson(res: Response): Promise<Record<string, unknown>> {
  return safeParse(await res.text().catch(() => ""))
}

// The API answers in Indonesian for every ERR_* code it knows. These fallbacks only cover plain
// English messages from older endpoints, and only whole-sentence patterns: partial replacement
// produced mixed-language text and leaked field names (FI-23).
const MESSAGE_ID: Array<[RegExp, string]> = [
  [/^a master product with this code already exists\.?$/i, "Kode produk ini sudah digunakan. Gunakan kode lain."],
  [/^(?:forbidden|access denied|permission denied)\.?$/i, "Anda tidak memiliki akses untuk tindakan ini."],
  [/^unauthorized\.?$/i, "Sesi berakhir. Silakan login kembali."],
  [/^not found\.?$/i, "Data tidak ditemukan."],
  [/^internal server error\.?$/i, "Terjadi kesalahan pada server. Coba lagi nanti."],
  [/^(?:too many requests|rate limit(?: exceeded)?)\.?$/i, "Terlalu banyak permintaan. Coba lagi sebentar lagi."],
  [/^validation (?:failed|error)\.?$/i, "Data yang dikirim belum valid. Periksa kembali isian Anda."],
]

/** Curated texts per `error.code` (preferred over matching message text). */
const CODE_MESSAGE: Record<string, string> = {
  // Notification settings: the API's own text names database fields, so the user gets a plain sentence instead.
  ERR_USER_033: "Nomor WhatsApp tidak valid. Gunakan nomor HP Indonesia tanpa angka 0 di depan, contoh: 811-4411-307.",
  ERR_USER_034: "Pengingat polis harus antara 1 dan 90 hari.",
  ERR_USER_035: "Nomor WhatsApp wajib diisi.",
  ERR_AUTH_001: "Email atau password salah. Silakan coba lagi.",
  ERR_AUTH_002: "Sesi berakhir. Silakan login kembali.",
  ERR_AUTH_003: "Akun Anda tidak dapat masuk saat ini. Hubungi dukungan.",
  ERR_AUTH_004: "Sesi berakhir. Silakan login kembali.",
  ERR_COMMON_003: "Anda tidak memiliki akses untuk tindakan ini.",
  ERR_COMMON_004: "Terlalu banyak permintaan. Coba lagi sebentar lagi.",
  ERR_COMMON_005: "Terjadi kesalahan pada server. Coba lagi nanti.",
}

const NO_MESSAGE = (status: number) => `Permintaan gagal (HTTP ${status})`

export function translateApiMessage(msg: string): string {
  for (const [re, id] of MESSAGE_ID) {
    if (re.test(msg.trim())) return id
  }
  return msg
}

/** Builds an ApiError from a failed response body (current envelope and the older shapes). */
export function errorFromBody(json: Record<string, unknown>, status: number, fallback?: string): ApiError {
  // Current envelope: { success: false, error: { code, message } }; older endpoints used status_message.
  const envelope = json.error as { code?: unknown; message?: unknown } | null | undefined
  const code = typeof envelope?.code === "string" ? envelope.code : ""
  const msg = (typeof envelope?.message === "string" && envelope.message)
    || (typeof json.status_message === "string" && json.status_message)
    || (typeof json.message === "string" && json.message)
    || fallback
    || NO_MESSAGE(status)
  const data = json.data as { error?: unknown } | undefined
  const detail = typeof data?.error === "string" ? translateApiMessage(data.error) : undefined
  return new ApiError(CODE_MESSAGE[code] ?? translateApiMessage(msg), status, detail, json)
}

export interface RawFetchInit extends Omit<RequestInit, "signal"> {
  signal?: AbortSignal
  /** Overrides DEFAULT_TIMEOUT_MS. Pass 0 to disable (long uploads). */
  timeoutMs?: number
  /** One retry (with jitter) on network errors / 502 / 503 / 504. Only applied to GET. */
  retry?: boolean
}

function withTimeout(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal | undefined {
  if (timeoutMs <= 0) return signal
  const timeout = AbortSignal.timeout(timeoutMs)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

/**
 * fetch() against `${API}/api/v1${path}` with a timeout. Network failures and timeouts become
 * ApiError(status 0). A caller-initiated abort is rethrown untouched so effects can ignore it.
 * Does NOT inspect the HTTP status: callers decide what a 4xx/5xx means.
 */
export async function rawFetch(path: string, init: RawFetchInit = {}): Promise<Response> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, retry, signal, ...rest } = init
  const url = `${baseUrl()}/api/v1${path}`
  const idempotent = !rest.method || rest.method === "GET"
  const attempts = retry && idempotent ? 2 : 1

  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { ...rest, signal: withTimeout(signal, timeoutMs) })
      if (attempt < attempts && (res.status === 502 || res.status === 503 || res.status === 504)) {
        await sleep(300 + Math.random() * 400, signal)
        continue
      }
      return res
    } catch (e) {
      const name = (e as { name?: string } | null)?.name
      if (name === "AbortError" && signal?.aborted) throw e
      if (attempt < attempts) {
        await sleep(300 + Math.random() * 400, signal)
        continue
      }
      if (name === "TimeoutError" || name === "AbortError") throw new ApiError(TIMEOUT_ERROR, 0)
      throw new ApiError(NETWORK_ERROR, 0)
    }
  }
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException("Aborted", "AbortError"))
    const t = setTimeout(resolve, ms)
    signal?.addEventListener("abort", () => { clearTimeout(t); reject(new DOMException("Aborted", "AbortError")) }, { once: true })
  })
}

/** Unwraps a list endpoint that answers either `data: [...]` or the paginated `data: { data: [...] }`. */
export function unwrapList<T>(res: T[] | { data?: T[] } | null | undefined): T[] {
  return Array.isArray(res) ? res : res?.data ?? []
}

export function fmtIDR(n: number): string {
  return "Rp " + Math.round(n).toLocaleString("id-ID")
}

const idNumber1 = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 1 })

/** "Rp 1,5 jt" / "Rp 2 M" / "-Rp 3 rb": Indonesian decimal comma, negatives are abbreviated too. */
export function fmtIDRCompact(n: number): string {
  const sign = n < 0 ? "-" : ""
  const abs = Math.abs(n)
  if (abs >= 1_000_000_000) return `${sign}Rp ${idNumber1.format(abs / 1_000_000_000)} M`
  if (abs >= 1_000_000) return `${sign}Rp ${idNumber1.format(abs / 1_000_000)} jt`
  if (abs >= 1_000) return `${sign}Rp ${Math.round(abs / 1_000)} rb`
  return sign + fmtIDR(abs)
}

/**
 * Parses a number typed the Indonesian way: "." groups thousands, "," is the decimal mark
 * ("15.750,5" → 15750.5). A lone "." followed by exactly 3 digits is thousands ("15.750" → 15750);
 * otherwise it is a decimal point ("15750.5"). Returns null for empty, non-numeric or ≤ 0 input.
 */
export function parseDecimalID(v: string): number | null {
  const t = v.trim().replace(/\s/g, "")
  if (!t || !/^\d[\d.,]*$/.test(t)) return null
  let s: string
  if (t.includes(",")) s = t.replace(/\./g, "").replace(",", ".")
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) s = t.replace(/\./g, "")
  else s = t
  const n = Number(s)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Sums percentages without float noise (33.3 + 33.3 + 33.4 → 100). */
export function sumPct(values: number[]): number {
  return Math.round(values.reduce((s, v) => s + v, 0) * 100) / 100
}

// ── Dates ────────────────────────────────────────────────────────────────────
// `new Date().toISOString()` is UTC, so between 00:00 and 07:00 WIB it still
// reports yesterday (and on the 1st, last month). These use the local calendar.

function pad2(n: number): string {
  return String(n).padStart(2, "0")
}

/** Today's local date as "YYYY-MM-DD". */
export function localISODate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** The local month as "YYYY-MM". */
export function localMonth(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`
}

/** Shifts a "YYYY-MM" string by `delta` months. */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number)
  return localMonth(new Date(y, m - 1 + delta, 1))
}

/** "YYYY-MM" → "Oktober 2026". */
export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString("id-ID", { month: "long", year: "numeric" })
}

/** "2026-12-31" → "31 Des 2026" (calendar date, no time-zone shift); "—" for empty or invalid input. */
export function fmtDateID(iso: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "2-digit", month: "short", year: "numeric" }): string {
  if (!iso) return "—"
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
  if (!y || !m || !d) return "—"
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", opts)
}

/**
 * Whole calendar days from today (local) to the date: 0 = today, negative = already past.
 * Compares calendar dates, so a policy ending today is still in force all day (FF-13).
 */
export function daysUntilLocal(iso: string, now: Date = new Date()): number {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
  const end = new Date(y, m - 1, d)
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((end.getTime() - today.getTime()) / 86_400_000)
}

/** Adds whole years/days to a "YYYY-MM-DD" date without any time-zone drift. */
export function addToISODate(iso: string, { years = 0, days = 0 }: { years?: number; days?: number }): string {
  const [y, m, d] = iso.split("-").map(Number)
  const date = new Date(Date.UTC(y + years, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

// ── People ───────────────────────────────────────────────────────────────────

/** Up to two initials from a display name; "??" when there is nothing usable. */
export function getInitials(name: string | null | undefined): string {
  if (!name) return "??"
  return name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("").toUpperCase() || "??"
}

/**
 * wa.me link for an Indonesian phone number. Numbers are stored in local form
 * ("0812…"), but wa.me needs the international form without "+" ("62812…").
 */
export function whatsappUrl(phone: string): string | null {
  let digits = phone.replace(/\D/g, "")
  if (!digits) return null
  if (digits.startsWith("0")) digits = "62" + digits.slice(1)
  else if (digits.startsWith("8")) digits = "62" + digits
  return `https://wa.me/${digits}`
}

export function fmtFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`
  return `${bytes} B`
}

// ── Phone numbers (Indonesia, +62) ───────────────────────────────────────────
// The API stores "628114411307"; the UI shows the fixed "+62" prefix and only the
// local part, grouped as "811-4411-307".

/** Digits only, without a leading "0" or "62" country code — what the user types after "+62". */
export function localPhoneDigits(input: string | null | undefined): string {
  const digits = (input ?? "").replace(/\D/g, "")
  return digits.replace(/^(?:62)?0*/, "")
}

/** "628114411307" / "08114411307" / "811-4411-307" → "811-4411-307". */
export function formatLocalPhone(input: string | null | undefined): string {
  const d = localPhoneDigits(input).slice(0, 12)
  return [d.slice(0, 3), d.slice(3, 7), d.slice(7)].filter(Boolean).join("-")
}

/** "811-4411-307" → "628114411307" (empty string when nothing was entered). */
export function toApiPhone(input: string): string {
  const d = localPhoneDigits(input)
  return d ? `62${d}` : ""
}

// ── Masking (list views and pickers; full values belong on detail pages) ─────

export function maskId(value: string | null | undefined): string {
  if (!value || value === "—" || value.length <= 8) return value ?? "—"
  return `${value.slice(0, 4)}****${value.slice(-4)}`
}

export function maskPhone(value: string | null | undefined): string {
  if (!value || value === "—") return "—"
  if (value.length <= 4) return value
  return `${value.slice(0, 3)}***${value.slice(-3)}`
}

export function maskEmail(value: string | null | undefined): string {
  if (!value || value === "—") return "—"
  const at = value.indexOf("@")
  if (at <= 1) return value
  return `${value.slice(0, 1)}***${value.slice(at)}`
}


// ── Display of stored values ─────────────────────────────────────────────────

/** Digits typed into a money input, grouped the Indonesian way: "1500000" → "1.500.000". */
export function groupDigits(raw: string): string {
  return raw.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}

/** "26 Desember 2026" */
export function fmtDateLongID(iso: string | null | undefined): string {
  return fmtDateID(iso, { day: "2-digit", month: "long", year: "numeric" })
}

/** "26 Des" */
export function fmtDayMonthID(iso: string | null | undefined): string {
  return fmtDateID(iso, { day: "2-digit", month: "short" })
}

/** "Des 2026" */
export function fmtMonthYearID(iso: string | null | undefined): string {
  return fmtDateID(iso, { month: "short", year: "numeric" })
}

// Timestamps come as "2026-12-26 14:05:00" (server) or ISO with "T"; Safari only parses the latter.
function parseTimestamp(value: string): Date {
  return new Date(value.replace(" ", "T"))
}

/** Timestamp → "14.05" in the viewer's time zone. */
export function fmtTimeID(value: string): string {
  return parseTimestamp(value).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false })
}

/** Timestamp → "26 Des, 14.05"; pass `{ year: "numeric" }` to include the year. */
export function fmtDateTimeID(value: string, opts: Intl.DateTimeFormatOptions = {}): string {
  return parseTimestamp(value).toLocaleDateString("id-ID", { day: "2-digit", month: "short", ...opts }) + ", " + fmtTimeID(value)
}

/** Plain number with Indonesian separators: 15750.5 → "15.750,5". */
export function fmtNumberID(n: number, opts?: Intl.NumberFormatOptions): string {
  return n.toLocaleString("id-ID", opts)
}

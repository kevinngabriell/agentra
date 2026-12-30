// Content-Security-Policy for the web app. proxy.ts sends it on every page response.
//
// Two variants:
// - buildCsp() for public pages. They are prerendered, so no per-request nonce exists and
//   inline scripts must stay allowed.
// - buildCsp(nonce) for pages that hold session tokens (/agentra/* and /login). Those pages are
//   rendered per request, Next.js puts the nonce on its own inline scripts, and any other inline
//   script (an injected <script>) is refused. This is what stops a stored-XSS payload from
//   reading the tokens in localStorage/sessionStorage.

const isDev = process.env.NODE_ENV === "development"

// connect-src source for the API: origin plus path prefix. In production the API sits under
// /agentra-api on the main domain, and a bare origin would also allow every other path there (FI-22).
function apiOrigin(): string {
  try {
    const u = new URL(process.env.NEXT_PUBLIC_API_URL ?? "");
    const path = u.pathname.replace(/\/+$/, "");
    return path ? `${u.origin}${path}/` : u.origin;
  } catch {
    return "";
  }
}

const GEOCODE_ORIGIN = "https://nominatim.openstreetmap.org";

// Document previews load a short-lived signed URL straight from object storage, so its origin
// must be allowed in img-src / frame-src. Set NEXT_PUBLIC_STORAGE_URL (comma-separated for several).
function storageOrigins(): string {
  const origins = (process.env.NEXT_PUBLIC_STORAGE_URL ?? "")
    .split(",")
    .map((u) => { try { return new URL(u.trim()).origin; } catch { return ""; } })
    .filter(Boolean);
  if (isDev) origins.push("http://localhost:*", "http://127.0.0.1:*");
  return origins.join(" ");
}

export function buildCsp(nonce?: string): string {
  // React only needs eval in development (debug stack reconstruction); see Next's CSP guide.
  const devEval = isDev ? " 'unsafe-eval'" : "";
  const scriptSrc = nonce
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devEval}`
    : `script-src 'self' 'unsafe-inline'${devEval}`;

  return [
    "default-src 'self'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${storageOrigins()}`.trim(),
    `frame-src 'self' ${storageOrigins()}`.trim(),
    "font-src 'self' data:",
    // The browser talks to the API directly, so connect-src allows exactly that origin
    // (not any https: host, which would let injected script exfiltrate tokens).
    // GEOCODE_ORIGIN: the kelurahan coordinate lookup in the policy form (lib/geocode.ts). Exact origin only.
    `connect-src 'self' ${apiOrigin()} ${GEOCODE_ORIGIN} ${storageOrigins()}${isDev ? " ws: http://localhost:*" : ""}`.trim(),
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Optional: where the browser reports CSP violations (set CSP_REPORT_URI at build/run time).
    ...(process.env.CSP_REPORT_URI ? [`report-uri ${process.env.CSP_REPORT_URI}`] : []),
  ].join("; ");
}

/** Pages that hold session tokens (or read them) and therefore get the nonce policy. */
export function needsNonce(pathname: string): boolean {
  return pathname === "/login" || pathname === "/agentra" || pathname.startsWith("/agentra/");
}

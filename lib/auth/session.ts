// Session on the browser side (FI-02). The access token (15 minutes) is kept in memory only; the refresh
// token sits in an HttpOnly cookie that only app/api/session/* can read. Nothing secret is in web storage.
const REMEMBER_EMAIL_KEY = 'agentra_remember_email'
const AUTH_COOKIE = 'agentra_authed'
const PERSIST_KEY = 'agentra_persist'
// Set on logout, cleared by the next login. Until the DELETE finishes (or if it never reaches the server)
// the refresh cookie still exists, and it must not bring the session back.
const SIGNED_OUT_KEY = 'agentra_signed_out'
// Where tokens lived before the cookie. Only read once, to move an existing login over.
const LEGACY_AT_KEY = 'agentra_at'
const LEGACY_RT_KEY = 'agentra_rt'

let accessToken: string | null = null

// `agentra_authed` is only a presence flag that lets proxy.ts redirect signed-out visitors
// before an /agentra page renders. It carries no credential; the API still authorizes every call.
function setAuthCookie(persist: boolean) {
    if (typeof document === 'undefined') return
    const maxAge = persist ? '; max-age=2592000' : ''
    const secure = window.location.protocol === 'https:' ? '; secure' : ''
    document.cookie = `${AUTH_COOKIE}=1${maxAge}; path=/; samesite=lax${secure}`
}

function clearAuthCookie() {
    if (typeof document === 'undefined') return
    document.cookie = `${AUTH_COOKIE}=; path=/; max-age=0; samesite=lax`
}

// Module-level caches (product list, profile...) outlive a soft navigation, so they must be cleared
// when the session ends. Register with onSessionEnd; the hooks run on logout, on an expired session,
// and when a different account signs in.
const sessionEndHooks = new Set<() => void>()

export function onSessionEnd(hook: () => void): void {
    sessionEndHooks.add(hook)
}

function runSessionEndHooks() {
    for (const hook of sessionEndHooks) hook()
}

function tokenSubject(token: string | null): string | null {
    if (!token) return null
    try {
        const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')))
        return typeof payload.sub === 'string' ? payload.sub : null
    } catch {
        return null
    }
}

function setAccessToken(token: string) {
    // A refresh keeps the same subject; a different subject means another account is signing in.
    if (tokenSubject(accessToken) !== tokenSubject(token)) runSessionEndHooks()
    accessToken = token
}

/** True when `token` belongs to another account than the one this tab is showing. */
export function isOtherAccount(token: string): boolean {
    return accessToken !== null && tokenSubject(accessToken) !== tokenSubject(token)
}

async function sessionFetch(path: string, method: 'POST' | 'DELETE', body?: unknown): Promise<Response> {
    return fetch(path, {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        keepalive: method === 'DELETE',
        headers: { 'X-Agentra-Session': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(20_000),
    })
}

async function storeRefreshToken(refreshToken: string, persist: boolean): Promise<void> {
    const res = await sessionFetch('/api/session', 'POST', { refresh_token: refreshToken, persist })
    if (!res.ok) throw new Error('Sesi tidak bisa disimpan. Coba lagi.')
    localStorage.removeItem(SIGNED_OUT_KEY)
    localStorage.setItem(PERSIST_KEY, persist ? '1' : '0')
    setAuthCookie(persist)
}

/** Call after a successful login. */
export async function startSession(token: string, refreshToken: string, persist: boolean): Promise<void> {
    await storeRefreshToken(refreshToken, persist)
    setAccessToken(token)
}

// A browser that still holds tokens in web storage is moved to the cookie instead of being logged out.
async function migrateLegacyTokens(): Promise<void> {
    const persisted = localStorage.getItem(LEGACY_RT_KEY)
    const legacy = persisted ?? sessionStorage.getItem(LEGACY_RT_KEY)
    if (!legacy) return
    await storeRefreshToken(legacy, persisted !== null)
    removeLegacyTokens()
}

function removeLegacyTokens() {
    for (const storage of [localStorage, sessionStorage]) {
        storage.removeItem(LEGACY_AT_KEY)
        storage.removeItem(LEGACY_RT_KEY)
    }
}

/**
 * Gets a new access token using the refresh cookie. Null means there is no usable session;
 * it throws when that can't be known (server unreachable), which must not log the user out.
 */
export async function requestAccessToken(): Promise<string | null> {
    if (localStorage.getItem(SIGNED_OUT_KEY)) return null
    await migrateLegacyTokens()
    const res = await sessionFetch('/api/session/refresh', 'POST')
    if (res.status === 401) return null
    const data = res.ok ? ((await res.json()) as { access_token?: string }) : {}
    if (!data.access_token) throw new Error('session refresh unavailable')
    return data.access_token
}

export function saveAccessToken(token: string) {
    setAccessToken(token)
    setAuthCookie(wasPersisted())
}

/** Re-creates the proxy presence cookie for a session that is still valid (e.g. after the cookie expired). */
export function restoreAuthCookie() {
    if (typeof window === 'undefined') return
    if (accessToken) setAuthCookie(wasPersisted())
}

export function getAccessToken(): string | null {
    return accessToken
}

/** Forgets the session in this tab. `broadcast` tells other tabs to leave too (FI-07). */
export function clearTokens(broadcast = true) {
    if (typeof window === 'undefined') return
    accessToken = null
    removeLegacyTokens()
    localStorage.removeItem(PERSIST_KEY)
    clearAuthCookie()
    runSessionEndHooks()
    if (broadcast) postSessionEnded()
}

/** Revokes the session in the API and drops the refresh cookie. */
export async function endServerSession(): Promise<void> {
    localStorage.setItem(SIGNED_OUT_KEY, '1')
    removeLegacyTokens()
    await sessionFetch('/api/session', 'DELETE')
}

// UX hint only: decides whether to refresh *before* a request. The signature is not
// (and cannot be) verified client-side; the API's 401 remains the authority.
// Treats a token as expired 30s early so it doesn't lapse mid-request.
export function isTokenExpired(token: string): boolean {
    if (typeof window === 'undefined') return true
    // Not a JWT (no payload segment): we cannot tell, so don't force a refresh on every request;
    // the API's 401 stays the authority (FI-33).
    if (token.split('.').length < 2) return false
    try {
        const payloadB64 = token.split('.')[1]
        const base64 = payloadB64.replace(/-/g, '+').replace(/_/g, '/')
        const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
        const payload = JSON.parse(atob(padded))
        if (typeof payload.exp !== 'number') return false
        return payload.exp * 1000 < Date.now() + 30_000
    } catch {
        return true
    }
}

export function wasPersisted(): boolean {
    if (typeof window === 'undefined') return false
    return localStorage.getItem(PERSIST_KEY) === '1' || localStorage.getItem(LEGACY_RT_KEY) !== null
}

// "Ingat Saya" only remembers the email. The password is never written to web storage;
// it is left to the browser's password manager (see saveBrowserCredential).
export function getRememberedEmail(): string | null {
    if (typeof window === 'undefined') return null
    return localStorage.getItem(REMEMBER_EMAIL_KEY)
}

export function setRememberedEmail(email: string | null) {
    if (typeof window === 'undefined') return
    if (email) localStorage.setItem(REMEMBER_EMAIL_KEY, email)
    else localStorage.removeItem(REMEMBER_EMAIL_KEY)
}

// Asks the browser to store the credential where it supports the Credential Management API
// (Chromium). Elsewhere the browser's own "save password" prompt handles it via the login <form>.
export async function saveBrowserCredential(email: string, password: string) {
    if (typeof window === 'undefined') return
    const PasswordCredential = (window as unknown as {
        PasswordCredential?: new (data: { id: string; password: string }) => Credential
    }).PasswordCredential
    if (!PasswordCredential) return
    try {
        await navigator.credentials.store(new PasswordCredential({ id: email, password }))
    } catch {
        // Best effort only; login must not fail because the browser refused to store it.
    }
}

const CHANNEL = 'agentra-session'
function postSessionEnded() {
    if (typeof BroadcastChannel === 'undefined') return
    const ch = new BroadcastChannel(CHANNEL)
    ch.postMessage('ended')
    ch.close()
}

/** Calls `onEnded` when another tab ends the session (logout or expiry). Returns an unsubscribe function. */
export function onSessionEndedElsewhere(onEnded: () => void): () => void {
    if (typeof BroadcastChannel === 'undefined') return () => {}
    const ch = new BroadcastChannel(CHANNEL)
    ch.onmessage = () => onEnded()
    return () => ch.close()
}

const AT_KEY = 'agentra_at'
const RT_KEY = 'agentra_rt'
const REMEMBER_EMAIL_KEY = 'agentra_remember_email'
const AUTH_COOKIE = 'agentra_authed'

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

export function saveTokens(accessToken: string, refreshToken: string, persist: boolean) {
    if (typeof window === 'undefined') return
    // A refresh keeps the same subject; a different subject means another account is signing in.
    if (tokenSubject(getAccessToken()) !== tokenSubject(accessToken)) runSessionEndHooks()
    const storage = persist ? localStorage : sessionStorage
    const other = persist ? sessionStorage : localStorage
    // Drop tokens from the other storage, otherwise getAccessToken() (which prefers
    // localStorage) could keep returning a stale token from an earlier session.
    other.removeItem(AT_KEY)
    other.removeItem(RT_KEY)
    storage.setItem(AT_KEY, accessToken)
    storage.setItem(RT_KEY, refreshToken)
    setAuthCookie(persist)
}

/** Re-creates the proxy presence cookie for a session that already has tokens (e.g. after the cookie expired). */
export function restoreAuthCookie() {
    if (typeof window === 'undefined') return
    if (getAccessToken()) setAuthCookie(wasPersisted())
}

export function getAccessToken(): string | null {
    if (typeof window === 'undefined') return null
    return localStorage.getItem(AT_KEY) ?? sessionStorage.getItem(AT_KEY)
}

export function getRefreshToken(): string | null {
    if (typeof window === 'undefined') return null
    return localStorage.getItem(RT_KEY) ?? sessionStorage.getItem(RT_KEY)
}

/** `broadcast` tells other tabs to leave too; a tab reacting to that message passes false (FI-07). */
export function clearTokens(broadcast = true) {
    if (typeof window === 'undefined') return
    localStorage.removeItem(AT_KEY)
    localStorage.removeItem(RT_KEY)
    sessionStorage.removeItem(AT_KEY)
    sessionStorage.removeItem(RT_KEY)
    clearAuthCookie()
    runSessionEndHooks()
    if (broadcast) postSessionEnded()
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
    return localStorage.getItem(AT_KEY) !== null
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

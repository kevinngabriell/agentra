import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { buildCsp, needsNonce } from '@/lib/security/csp'

// Optimistic route guard: `agentra_authed` is a presence flag set by lib/auth/session.ts
// next to the tokens. It only decides whether to render /agentra/* or bounce to /login;
// the API still authorizes every request with the bearer token.
//
// Auth pages (/login, /register, /forgot-password) are intentionally NOT redirected here:
// the flag can outlive the tokens (sessionStorage is per-tab, the cookie per-browser), and
// bouncing /login back to /agentra in that state caused an endless redirect loop. The
// login page itself forwards users that still hold a valid token.
//
// This proxy also sends the Content-Security-Policy. Pages that handle tokens get a fresh nonce
// per request (see lib/security/csp.ts); the rest keep the policy that allows inline scripts.
export function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl

  if (pathname.startsWith('/agentra') && !req.cookies.has('agentra_authed')) {
    const url = req.nextUrl.clone()
    url.pathname = '/login'
    url.search = ''
    url.searchParams.set('from', pathname + search)
    return NextResponse.redirect(url)
  }

  const nonce = needsNonce(pathname) ? Buffer.from(crypto.randomUUID()).toString('base64') : undefined
  const csp = buildCsp(nonce)

  const requestHeaders = new Headers(req.headers)
  if (nonce) {
    // Next.js reads the nonce from the request's CSP header during rendering and applies it to its own scripts.
    requestHeaders.set('x-nonce', nonce)
    requestHeaders.set('Content-Security-Policy', csp)
  }

  const res = NextResponse.next({ request: { headers: requestHeaders } })
  res.headers.set('Content-Security-Policy', csp)
  return res
}

export const config = {
  matcher: [
    {
      // Everything except API routes, static build assets, image optimisation and the favicon.
      // Router prefetches are skipped: they render nothing, and the real navigation is still checked.
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}

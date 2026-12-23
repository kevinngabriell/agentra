import { getAccessToken, clearTokens } from "./session"
import { Logout } from "./auth"
import { clearProfileCache } from "@/lib/api/user"

// Ends the session locally first and does NOT wait for the API (FI-04): a slow or hanging server
// must never keep the user on a screen they already signed out of. The API only logs this call and
// does NOT revoke the tokens: they stay valid server-side until they expire or the password changes (FI-02).
export function logout(): Promise<void> {
    const at = getAccessToken()
    clearTokens()
    clearProfileCache()
    if (at) {
        Logout(at).catch((err) => {
            console.error("Logout API call failed; the token may remain valid server-side until it expires", err)
        })
    }
    return Promise.resolve()
}

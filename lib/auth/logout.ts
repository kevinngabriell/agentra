import { clearTokens, endServerSession } from "./session"
import { clearProfileCache } from "@/lib/api/user"

// Ends the session locally first and does NOT wait for the server (FI-04): a slow or hanging server
// must never keep the user on a screen they already signed out of. The server call revokes this
// session and removes the refresh cookie (FI-02); other devices stay signed in.
export function logout(): Promise<void> {
    endServerSession().catch((err) => {
        console.error("Logout failed; the session stays valid on the server until it expires", err)
    })
    clearTokens()
    clearProfileCache()
    return Promise.resolve()
}

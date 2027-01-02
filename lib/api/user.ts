import { apiFetch, apiFetchOr } from "./client"
import { onSessionEnd } from "@/lib/auth/session"

export interface UserProfile {
    user_id: string
    username: string
    first_name: string
    email: string
    phone_number: string
    language: string
    app_role_id: string
    account_status: string
}

// TopBar re-reads the name on every navigation, so the profile is cached for the session instead of
// re-fetching /users/me each time.
let profileCache: Promise<UserProfile> | null = null

export function clearProfileCache() {
    profileCache = null
}
// Also cleared when the session ends through endSession()/clearTokens(), not only via logout().
onSessionEnd(clearProfileCache)

export async function getMyProfile(): Promise<UserProfile> {
    if (!profileCache) {
        profileCache = apiFetch<UserProfile>('/users/me')
        profileCache.catch(() => { profileCache = null })
    }
    return profileCache
}

export interface UpdateProfilePayload {
    first_name?: string
    phone_number?: string
    language?: string
    current_password?: string
}

// PUT /users/me answers with a message and no profile: the API's data field defaults to [], not the
// profile. Only a real profile object is kept; anything else returns undefined so the caller merges
// its own values instead of replacing the user with [].
export async function updateProfile(data: UpdateProfilePayload): Promise<UserProfile | undefined> {
    const updated = await apiFetch<unknown>('/users/me', { method: 'PUT', body: data })
    if (updated && typeof updated === 'object' && !Array.isArray(updated) && 'user_id' in updated) {
        const profile = updated as UserProfile
        profileCache = Promise.resolve(profile)
        return profile
    }
    clearProfileCache()
    return undefined
}

export async function changePassword(
    currentPassword: string,
    newPassword: string,
): Promise<void> {
    await apiFetch<unknown>('/users/me/password', {
        method: 'PUT',
        body: { current_password: currentPassword, new_password: newPassword },
    })
}

export interface NotificationSettingsPayload {
    daily_digest_enabled?: boolean
    daily_digest_time?: string
    daily_days_of_week?: string
    monthly_digest_enabled?: boolean
    monthly_digest_day?: number
    monthly_digest_time?: string
    whatsapp_target_number?: string
    renewal_reminder_enabled?: boolean
    renewal_reminder_days?: number
    renewal_wa_message_template?: string
    customer_renewal_wa_enabled?: boolean
}

export interface NotificationSettings {
    setting_id: string
    company_id: string
    user_id: string
    daily_digest_enabled: boolean
    daily_digest_time: string | null
    daily_days_of_week: string | null
    monthly_digest_enabled: boolean
    monthly_digest_day: number | null
    monthly_digest_time: string | null
    whatsapp_target_number: string | null
    renewal_reminder_enabled?: boolean
    renewal_reminder_days: number
    renewal_wa_message_template: string | null
    customer_renewal_wa_enabled?: boolean
    updated_by?: string
    updated_at?: string
}

export async function updateNotificationSettings(
    data: NotificationSettingsPayload,
): Promise<void> {
    await apiFetch<unknown>('/users/me/notification-settings', { method: 'PUT', body: data })
}

// 404 = the user never saved notification settings yet.
export async function getNotificationSettings(): Promise<NotificationSettings | null> {
    return apiFetchOr<NotificationSettings | null>('/users/me/notification-settings', {  }, null)
}

/** Agency identity and bank account printed on invoices (FF-10). Saving is limited to the owner. */
export interface AgencyProfile {
    agency_name: string | null
    address: string | null
    phone: string | null
    email: string | null
    bank_name: string | null
    bank_account_number: string | null
    bank_account_name: string | null
}

export async function getAgencyProfile(): Promise<AgencyProfile> {
    return apiFetch<AgencyProfile>('/users/me/agency-profile')
}

export async function updateAgencyProfile(data: AgencyProfile): Promise<AgencyProfile> {
    return apiFetch<AgencyProfile>('/users/me/agency-profile', { method: 'PUT', body: data })
}

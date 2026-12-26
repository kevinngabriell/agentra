import { ApiError, rawFetch, readJson } from "@/lib/api/http";

export interface RegisterAgentPayload {
    name: string;
    email: string;
    password: string;
    password_confirmation: string;
    phone: string;
    whatsapp_number: string;
    business_name: string;
    city?: string;
    plan: string;
    /** Version of the Terms/Privacy text the user agreed to, and when (UU PDP: provable consent). */
    terms_version?: string;
    terms_accepted_at?: string;
}

export interface LoginPayload {
    email: string;
    password: string;
}

export interface AuthTokens {
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
}

// Auth endpoints are called without a token, so they use rawFetch directly (lib/api/http.ts):
// same timeout, same network-error handling and same ApiError type as the rest of the app.
async function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<{ res: Response; json: Record<string, unknown> }> {
    const res = await rawFetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { res, json: await readJson(res) };
}

function authError(message: string, status: number, json?: Record<string, unknown>): ApiError {
    return new ApiError(message, status, undefined, json);
}

function backendMessage(json: Record<string, unknown>): string | undefined {
    const env = json.error as { message?: unknown } | null | undefined;
    const m = (typeof env?.message === 'string' && env.message) || json.status_message || json.message;
    return typeof m === 'string' && m ? m : undefined;
}

const RATE_LIMITED = 'Terlalu banyak percobaan. Silakan coba lagi dalam beberapa menit.';
const SERVICE_DOWN = 'Layanan sedang tidak tersedia. Silakan coba lagi nanti.';

export async function RegisterAgent(input: RegisterAgentPayload): Promise<Record<string, unknown>> {
    // The API assigns app and role itself for self-registration; nothing about them is sent (FI-28).
    const { res, json } = await post('/auth/register', {
        name: input.name,
        email: input.email,
        password: input.password,
        password_confirmation: input.password_confirmation,
        phone: input.phone,
        whatsapp_number: input.whatsapp_number,
        business_name: input.business_name,
        city: input.city ?? '',
        plan: input.plan,
        terms_version: input.terms_version,
        terms_accepted_at: input.terms_accepted_at,
    });

    if (!res.ok) {
        const message = res.status === 429 ? RATE_LIMITED
            : res.status >= 500 ? SERVICE_DOWN
            : backendMessage(json) ?? 'Pendaftaran gagal';
        const err = authError(message, res.status, json);
        err.errors ??= {};
        throw err;
    }

    return json;
}

// The response deliberately does not reveal whether the email is registered: a 404
// ("email not found") resolves like a success so the form can't be used to enumerate accounts.
export async function ForgotPassword(email: string): Promise<void> {
    const { res } = await post('/auth/forgot-password', { email });
    if (res.ok || res.status === 404) return;
    if (res.status === 429) throw authError(RATE_LIMITED, 429);
    if (res.status >= 500) throw authError(SERVICE_DOWN, res.status);
    throw authError('Gagal mengirim kode OTP. Periksa email Anda lalu coba lagi.', res.status);
}

export interface ResetPasswordPayload {
    /** Account email the code was requested for. Required by the API. */
    email: string;
    /** The 32-character hex reset code sent via WhatsApp (not a 6-digit OTP). */
    token: string;
    password: string;
    password_confirmation: string;
}

export async function ResetPassword(input: ResetPasswordPayload): Promise<void> {
    const { res } = await post('/auth/reset-password', input);
    if (res.ok) return;
    if (res.status === 429) throw authError(RATE_LIMITED, 429);
    if (res.status >= 500) throw authError(SERVICE_DOWN, res.status);
    throw authError('Kode reset salah atau sudah kedaluwarsa.', res.status);
}

export async function RefreshToken(refreshToken: string): Promise<AuthTokens> {
    const { res, json } = await post('/auth/refresh', { refresh_token: refreshToken });
    const data = json.data as AuthTokens | undefined;
    if (!res.ok || !data?.access_token) {
        throw authError(backendMessage(json) ?? 'Token refresh failed', res.ok ? 401 : res.status);
    }
    return data;
}

// Notifies the API, which only writes an audit log entry. It does NOT revoke the tokens
// (see FI-02): they stay valid until they expire or the password changes. Throws on network
// failure so callers can log it, but callers must clear local tokens regardless.
export async function Logout(accessToken?: string): Promise<void> {
    await rawFetch('/auth/logout', {
        method: 'POST',
        keepalive: true,
        timeoutMs: 8_000,
        headers: {
            'Content-Type': 'application/json',
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
    });
}

/** Error code the API sends when the password is right but the account still awaits OTP / payment (AC-31). */
export const ERR_ACCOUNT_PENDING = 'ERR_AUTH_016';

/** Sends the 6-digit WhatsApp OTP check for a self-registered account. */
export async function VerifyAccount(input: { email: string; otp: string }): Promise<void> {
    const { res, json } = await post('/auth/verify-account', input);
    if (res.ok) return;
    if (res.status === 429) throw authError(RATE_LIMITED, 429);
    if (res.status >= 500) throw authError(SERVICE_DOWN, res.status);
    throw authError(backendMessage(json) ?? 'Kode verifikasi tidak valid atau sudah kedaluwarsa.', res.status, json);
}

/** Asks for a new OTP. The response is the same whether or not the email has a pending account. */
export async function ResendVerification(email: string): Promise<void> {
    const { res } = await post('/auth/resend-verification', { email });
    if (res.ok) return;
    if (res.status === 429) throw authError(RATE_LIMITED, 429);
    if (res.status >= 500) throw authError(SERVICE_DOWN, res.status);
    throw authError('Gagal mengirim ulang kode. Periksa email Anda lalu coba lagi.', res.status);
}

export async function LoginAgent(input: LoginPayload): Promise<AuthTokens> {
    const { res, json } = await post('/auth/login', { email: input.email, password: input.password });
    const data = json.data as AuthTokens | undefined;

    if (!res.ok || !data?.access_token) {
        const apiCode = (json.error as { code?: unknown } | null | undefined)?.code;
        if (apiCode === ERR_ACCOUNT_PENDING) {
            const pending = authError('Akun belum terverifikasi.', res.status, json);
            pending.code = ERR_ACCOUNT_PENDING;
            throw pending;
        }
        // Generic message on purpose: the backend's text can distinguish "unknown email"
        // from "wrong password", which would let the form enumerate accounts.
        const message = res.status === 429 ? RATE_LIMITED
            : res.status >= 500 ? SERVICE_DOWN
            : res.status === 403 ? 'Akun Anda tidak dapat masuk saat ini. Hubungi dukungan.' // curated: the backend text confirms the email exists (FI-25)
            : 'Email atau password salah. Silakan coba lagi.';
        throw authError(message, res.ok ? 500 : res.status, json);
    }

    return data;
}

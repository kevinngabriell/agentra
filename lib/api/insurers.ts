import { apiFetch, apiPath, withQuery, unwrapList } from "./client"

export interface ApiInsurer {
    insurer_id: string
    name: string
    short_name: string
    agent_code?: string | null
    is_primary: boolean
    is_active: boolean
    notes?: string | null
    /** 24-hour emergency assistance number (travel / motor). */
    assistance_phone?: string | null
}

/** A product line (GET /master-products/types). The insurer's default commission is set per line. */
export type ApiInsurerProductType = string

export interface ApiInsurerProduct {
    /** Null until a rate was saved for this line. */
    insurer_product_id: string | null
    label?: string
    insurer_id: string
    product_type: ApiInsurerProductType
    commission_rate: number
    is_active: boolean
}

export interface CreateInsurerPayload {
    name: string
    short_name: string
    agent_code?: string
    notes?: string
    is_primary?: boolean
    is_active?: boolean
    assistance_phone?: string | null
}

export async function getInsurers(isActive?: boolean): Promise<ApiInsurer[]> {
    const qs = new URLSearchParams()
    if (isActive !== undefined) qs.set('is_active', String(isActive))
    const res = await apiFetch<ApiInsurer[] | { data?: ApiInsurer[] }>(withQuery('/insurers', qs))
    // Tolerate both `data: [...]` and a nested `data: { data: [...] }` envelope.
    return unwrapList(res)
}

export async function getInsurerDetail(insurerId: string): Promise<ApiInsurer> {
    return apiFetch<ApiInsurer>(apiPath`/insurers/${insurerId}`)
}

export async function createInsurer(
    data: CreateInsurerPayload,
): Promise<{ insurer_id: string }> {
    return apiFetch<{ insurer_id: string }>('/insurers', { method: 'POST', body: data })
}

export async function updateInsurer(
    insurerId: string,
    data: Partial<CreateInsurerPayload>,
): Promise<void> {
    await apiFetch<unknown>(apiPath`/insurers/${insurerId}`, { method: 'PUT', body: data })
}

export async function deleteInsurer(insurerId: string): Promise<void> {
    await apiFetch<unknown>(apiPath`/insurers/${insurerId}`, { method: 'DELETE' })
}

export async function getInsurerProducts(insurerId: string): Promise<ApiInsurerProduct[]> {
    const res = await apiFetch<ApiInsurerProduct[] | { data?: ApiInsurerProduct[] }>(apiPath`/insurers/${insurerId}/products`)
    return unwrapList(res)
}

export async function upsertInsurerProduct(
    insurerId: string,
    data: { product_type: ApiInsurerProductType; commission_rate: number; is_active: boolean },
): Promise<void> {
    await apiFetch<unknown>(apiPath`/insurers/${insurerId}/products`, { method: 'POST', body: data })
}

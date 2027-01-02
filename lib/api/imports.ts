import { apiDownload, apiFetch, apiPath } from "./client"

export type ImportKind = 'customers' | 'policies' | 'occupations'
export type ImportTemplateFormat = 'xlsx' | 'csv'

export interface ImportRowError {
    row: number
    reason: string
}

export interface ImportPreviewRow {
    row: number
    errors: string[]
    // customers
    customer_type?: string
    display_name?: string
    identifier?: string
    // policies
    policy_number?: string
    customer_name?: string | null
    insurer_name?: string | null
    product_type?: string
    premium_amount?: number
    // occupations
    code?: string
    description?: string
    tariff_class?: string
}

/** Answer to a dry run: nothing was saved. `preview` covers only the first rows; `failed` covers every invalid row. */
export interface ImportPreviewResult {
    dry_run: true
    total: number
    valid_count: number
    failed_count: number
    failed: ImportRowError[]
    preview: ImportPreviewRow[]
}

export interface ImportResult {
    dry_run: false
    total: number
    inserted: number
    failed_count: number
    failed: ImportRowError[]
}

export type PolicyImportJobStatus = 'queued' | 'running' | 'done' | 'failed'

/** Background policy import job. Status goes queued -> running -> done or failed. */
export interface PolicyImportJob {
    job_id: string
    file_name: string
    status: PolicyImportJobStatus
    total_rows: number
    processed_rows: number
    inserted_count: number
    failed_count: number
    failed: ImportRowError[]
    error: string | null
    created_at: string
    started_at: string | null
    finished_at: string | null
}

/** API path of an import. Occupation codes live under the tariffs module. */
function importPath(kind: ImportKind): string {
    return kind === 'occupations' ? '/tariffs/occupations/import' : `/${kind}/import`
}

function importForm(file: File, dryRun: boolean): FormData {
    const formData = new FormData()
    formData.append('file', file)
    if (dryRun) formData.append('dry_run', '1')
    return formData
}

// FormData: the client leaves Content-Type unset so the browser adds the multipart boundary.
export async function previewImport(kind: ImportKind, file: File): Promise<ImportPreviewResult> {
    return apiFetch<ImportPreviewResult>(importPath(kind), {
        method: 'POST', body: importForm(file, true), errorMessage: 'Gagal memeriksa file',
    })
}

export async function runImport(kind: ImportKind, file: File): Promise<ImportResult> {
    return apiFetch<ImportResult>(importPath(kind), {
        method: 'POST', body: importForm(file, false), errorMessage: 'Import gagal',
    })
}

/** Queues a policy import for the background worker. Answers 202; the job is not run yet. */
export async function startPolicyImportJob(file: File): Promise<{ job_id: string; status: string; total_rows: number }> {
    return apiFetch<{ job_id: string; status: string; total_rows: number }>(`/policies/import/jobs`, {
        method: 'POST', body: importForm(file, false), errorMessage: 'Gagal memulai import',
    })
}

export async function getPolicyImportJob(jobId: string): Promise<PolicyImportJob> {
    return apiFetch<PolicyImportJob>(apiPath`/policies/import/jobs/${jobId}`, { errorMessage: 'Gagal mengambil status import' })
}

export async function downloadImportTemplate(kind: ImportKind, format: ImportTemplateFormat) {
    return apiDownload(`${importPath(kind)}/template?format=${format}`, { errorMessage: 'Gagal mengunduh template' },
        `template-import-${kind}.${format}`)
}

"use client"

import { getCustomerDetail, createCustomer, updateCustomer, getCustomerPolicies, type ApiCustomerDetail, type ApiCustomerPolicy } from "@/lib/api/customers";
import { errorInfo, errorStatus } from "@/lib/api/client";
import { FormDialog, type FormError } from "@/components/ui/form-dialog";
import { ErrorAlert } from "@/components/ui/error-alert";
import { fmtIDR, fmtFileSize, fmtDateID, fmtDateLongID } from "@/lib/format";
import { PhoneCountryInput } from "@/components/ui/phone-country-input";
import { PHONE_NATIONAL_MAX, formatNational, joinCountryPhone, splitCountryPhone } from "@/lib/phone-country";
import {
    Badge, Box, Button, Card, Checkbox, Field, Flex, Icon, Image,
    Input, List, SimpleGrid, Skeleton, Table, Tabs, Text, Textarea,
} from "@chakra-ui/react";
import { FaInfoCircle, FaArrowRight, FaRegFileImage, FaArrowLeft, FaEye } from "react-icons/fa";
import { LuUpload, LuUser, LuFileText, LuChevronLeft, LuChevronRight, LuPencil } from "react-icons/lu";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import verifiedImg from "@/assets/verified.png";
import companyImg from "@/assets/company.png";
import { SearchSelect } from "@/components/ui/search-select";
import { SubAgentSelect } from "@/components/sub-agents";
import { DocumentsPanel, UploadDocumentDialog } from "@/components/documents";
import { ClaimsPanel } from "@/components/claims";
import { TasksPanel } from "@/components/tasks";
import { Customer360Panel } from "@/components/customer-360";
import { CompliancePanel } from "@/components/customer-360/CompliancePanel";
import { useProductOptions } from "@/lib/hooks/useProductOptions";
import { CustomerMessagesPanel } from "@/components/communications";
import { DOCUMENT_MAX_BYTES, uploadDocument, type ApiDocumentType } from "@/lib/api/documents";

// ─── Style constants ────────────────────────────────────────────────────────

// Dokumen identitas (KTP, NPWP, NIB, akta) hanya gambar atau PDF.
const KYC_FILE_ACCEPT = "image/jpeg,image/png,application/pdf,.jpg,.jpeg,.png,.pdf";

const lbl  = { color: "#5D6D7E", fontSize: "13px", fontWeight: "semibold" } as const;
const clbl = { color: "#1C2833", fontSize: "15px", fontWeight: "medium"   } as const;

const STATUS_OPTIONS = [
    { value: "active",   label: "Aktif" },
    { value: "inactive", label: "Tidak Aktif" },
    { value: "lapsed",   label: "Lapse" },
];
const SOURCE_OPTIONS = [
    { value: "direct",   label: "Direct" },
    { value: "referral", label: "Referral" },
];
const BUSINESS_TYPE_OPTIONS = ["PT", "CV", "Firma", "Koperasi"].map(v => ({ value: v, label: v }));

// ─── Phone helpers ───────────────────────────────────────────────────────────

// Nilai telepon di form sudah dalam bentuk API (kode negara + digit, mis. "628114411307"), jadi
// format yang sama dipakai di form dan di API; satu nomor tidak pernah tersimpan dengan dua bentuk (FF-09).
// Nomor lama "08…" dibaca sebagai Indonesia dan dinormalisasi ke "62…".
function toDisplay(raw?: string | null) { const { dial, national } = splitCountryPhone(raw); return joinCountryPhone(dial, national) }
function toApi(v: string) { return v }

// ─── Field rules (dipakai saat mengetik dan saat simpan) ─────────────────────
// Aturan format berjalan saat mengetik. Kolom yang dikosongkan langsung bebas dari pesan error;
// "wajib diisi" hanya dicek saat simpan.

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_MIN_DIGITS = 8

const emailRule = (v: string) => (EMAIL_RE.test(v) ? undefined : "Format email tidak valid")
const npwpRule = (v: string) => {
    const n = v.replace(/\D/g, "").length
    return n === 15 || n === 16 ? undefined : "NPWP harus 15 digit (atau 16 digit NIK)"
}
// Nomor dengan pilihan kode negara: yang dihitung hanya digit nasional (tanpa kode negara).
const phoneRule = (label: string) => (v: string) => {
    const n = splitCountryPhone(v).national.length
    if (n === 0) return undefined
    if (n < PHONE_MIN_DIGITS) return `${label} minimal ${PHONE_MIN_DIGITS} digit`
    if (n > PHONE_NATIONAL_MAX) return `${label} maksimal ${PHONE_NATIONAL_MAX} digit`
    return undefined
}
// Nomor biasa (telepon kantor): hitung digit saja, karena boleh berisi kurung atau spasi.
const digitsPhoneRule = (label: string) => (v: string) => {
    const n = v.replace(/\D/g, "").length
    if (n === 0) return undefined
    if (n < PHONE_MIN_DIGITS) return `${label} minimal ${PHONE_MIN_DIGITS} digit`
    if (n > PHONE_NATIONAL_MAX) return `${label} maksimal ${PHONE_NATIONAL_MAX} digit`
    return undefined
}

const FIELD_RULES: Record<string, (v: string) => string | undefined> = {
    nik:               (v) => (/^\d{16}$/.test(v.trim()) ? undefined : "NIK harus terdiri dari 16 digit angka"),
    npwp_personal:     npwpRule,
    npwp_company:      npwpRule,
    personal_email:    emailRule,
    company_email:     emailRule,
    personal_phone:    phoneRule("No. Telepon"),
    personal_whatsapp: phoneRule("No. WhatsApp"),
    pic_phone:         phoneRule("No. HP PIC"),
    pic_whatsapp:      phoneRule("No. WA PIC"),
    company_phone:     digitsPhoneRule("No. Telp Kantor"),
}

/** Pesan error format untuk satu field; kosong berarti tidak ada error. */
function ruleError(k: string, v: string): string | undefined {
    if (!v.trim()) return undefined
    return FIELD_RULES[k]?.(v)
}

/** Ganti (atau hapus) pesan error satu field tanpa mengubah field lain. */
function withErr(e: Record<string, string>, k: string, msg: string | undefined): Record<string, string> {
    const n = { ...e }
    if (msg) n[k] = msg
    else delete n[k]
    return n
}

/** Jalankan aturan format untuk daftar field tertentu; hanya field yang gagal yang masuk hasil. */
function ruleErrors(values: Record<string, string>, keys: string[]): Record<string, string> {
    const out: Record<string, string> = {}
    for (const k of keys) {
        const m = ruleError(k, values[k] ?? "")
        if (m) out[k] = m
    }
    return out
}

// ─── Friendly API error parser ───────────────────────────────────────────────

const FIELD_ID: Record<string, string> = {
    display_name:       "Nama Lengkap",
    nik:                "NIK",
    npwp_personal:      "NPWP",
    date_of_birth:      "Tanggal Lahir",
    personal_phone:     "No. Telepon",
    personal_whatsapp:  "No. WhatsApp",
    personal_email:     "Email",
    personal_address:   "Alamat",
    company_legal_name: "Nama Legal",
    npwp_company:       "NPWP Perusahaan",
    pic_name:           "Nama PIC",
    pic_phone:          "No. HP PIC",
    pic_whatsapp:       "No. WA PIC",
}

const MSG_ID: Record<string, string> = {
    "cannot be empty": "tidak boleh kosong",
    "is required":     "wajib diisi",
    "already exists":  "sudah terdaftar",
    "invalid":         "tidak valid",
    "must be":         "harus berupa",
}

function friendlyError(raw: string): string {
    // Database internals (constraint names, SQL) must never reach the user (FF-41).
    if (/foreign key|constraint|sql|mysqli|stack trace/i.test(raw)) return "Data belum bisa disimpan. Periksa isian Anda atau coba lagi."
    let msg = raw
    // Whole-word matches only, so "nik" inside another word is left alone.
    Object.entries(FIELD_ID).forEach(([en, id]) => { msg = msg.replace(new RegExp(`\\b${en}\\b`, "g"), id) })
    Object.entries(MSG_ID).forEach(([en, id])  => { msg = msg.replace(new RegExp(`\\b${en}\\b`, "g"), id) })
    return msg.charAt(0).toUpperCase() + msg.slice(1)
}

// ─── PhoneInput component ─────────────────────────────────────────────────────

interface PhoneProps {
    value: string
    onChange: (v: string) => void
    placeholder?: string
    disabled?: boolean
    invalid?: boolean
}
function PhoneInput({ value, onChange, placeholder, disabled, invalid }: PhoneProps) {
    return <PhoneCountryInput value={value} onChange={onChange} placeholder={placeholder} disabled={disabled} invalid={invalid} />
}

// ─── Pending file preview ─────────────────────────────────────────────────────
// Thumbnail for a picked image (the file is only uploaded after save). PDFs get an icon instead.

function FilePreview({ file }: { file: File }) {
    // URL dibuat dan dicabut di dalam effect yang sama. Dulu URL dibuat di useMemo dan dicabut saat cleanup;
    // di StrictMode effect jalan dua kali, jadi URL tercabut sebelum gambar sempat dimuat.
    const [url, setUrl] = useState<string | null>(null)
    useEffect(() => {
        if (!file.type.startsWith("image/")) return
        const next = URL.createObjectURL(file)
        setUrl(next)
        return () => URL.revokeObjectURL(next)
    }, [file])
    if (!url) {
        return (
            <Flex boxSize="44px" align="center" justify="center" bg="#F1F5F9" borderRadius="8px" flexShrink={0}>
                <FaRegFileImage size={16} color="#64748B" aria-hidden="true" />
            </Flex>
        )
    }
    return <Image src={url} alt="Pratinjau dokumen" boxSize="44px" objectFit="cover" borderRadius="8px" flexShrink={0} />
}

// ─── PDP consent ──────────────────────────────────────────────────────────────
// KTP, NPWP, NIB and akta are personal data (UU PDP No. 27/2022). The agent records that the customer
// was told why the document is collected and agreed. Once recorded, the box stays checked and locked.

function PdpConsentBox({ checked, onChange, recordedAt }: { checked: boolean; onChange: (v: boolean) => void; recordedAt?: string | null }) {
    const locked = !!recordedAt
    return (
        <Box w="100%" textAlign="left" border="1px solid" borderColor={checked ? "#BBF7D0" : "#E2E8F0"}
            bg={checked ? "#F0FDF4" : "#F8FAFC"} borderRadius="10px" p="12px">
            <Checkbox.Root size="sm" checked={checked} disabled={locked} alignItems="flex-start"
                onCheckedChange={(e) => onChange(e.checked === true)}>
                <Checkbox.HiddenInput />
                <Checkbox.Control />
                <Checkbox.Label fontSize="13px" color="#1C2833" lineHeight="1.5">
                    Nasabah sudah diberi tahu dan menyetujui pengumpulan dokumen identitas ini untuk verifikasi (KYC APU-PPT).
                </Checkbox.Label>
            </Checkbox.Root>
            <Text fontSize="12px" color="#64748B" lineHeight="1.5" mt="8px">
                Disimpan di penyimpanan privat terenkripsi, hanya diakses tim berwenang, dan dihapus sesuai kebijakan retensi.
                Nasabah berhak meminta akses, koreksi, atau penghapusan data.
            </Text>
            {locked && <Text fontSize="12px" color="#16A34A" fontWeight="medium" mt="6px">Persetujuan tercatat {fmtDateID(recordedAt)}</Text>}
        </Box>
    )
}

// ─── Form initial states ─────────────────────────────────────────────────────

const initInd = () => ({
    nik: "", npwp_personal: "", display_name: "", date_of_birth: "",
    personal_email: "", personal_phone: "", personal_whatsapp: "",
    personal_address: "", status: "active", source: "direct", referred_by_agent_id: "", notes: "",
})

const initCorp = () => ({
    display_name: "", company_legal_name: "", npwp_company: "", nib: "",
    business_type: "", company_email: "", company_phone: "",
    operational_address: "", legal_address: "",
    pic_name: "", pic_role: "", pic_phone: "", pic_whatsapp: "",
    status: "active", source: "direct", referred_by_agent_id: "",
})

// ─── Error text helper ────────────────────────────────────────────────────────

function ErrText({ msg }: { msg?: string }) {
    if (!msg) return null
    return <Field.ErrorText fontSize="13px">{msg}</Field.ErrorText>
}

// ─── Customer policies section (list 5.10) ───────────────────────────────────


const RENEWAL_STATUS_CONFIG: Record<string, { label: string; bg: string; color: string }> = {
    pending:   { label: "Pending",     bg: "#FEF3C7", color: "#D97706" },
    renewed:   { label: "Diperbarui",  bg: "#DCFCE7", color: "#16A34A" },
    lapsed:    { label: "Lapse",       bg: "#FEE2E2", color: "#DC2626" },
    cancelled: { label: "Dibatalkan",  bg: "#F1F5F9", color: "#64748B" },
}

const POL_PAGE_SIZE = 5

function CustomerPoliciesSection({ customerId }: { customerId: string }) {
    const productCatalog = useProductOptions()
    const router = useRouter()
    const [page, setPage]         = useState(1)
    // Tagged with the page it answers so `loading` can be derived and stale responses ignored.
    const [result, setResult]     = useState<{ key: string; policies: ApiCustomerPolicy[]; total: number; error: FormError | null } | null>(null)
    const queryKey = `${customerId}|${page}`

    useEffect(() => {
        const key = `${customerId}|${page}`
        let cancelled = false
        getCustomerPolicies(customerId, { page, limit: POL_PAGE_SIZE })
            .then((res) => {
                if (!cancelled) setResult({ key, policies: res.data ?? [], total: res.pagination?.total ?? 0, error: null })
            })
            .catch((err: unknown) => {
                if (!cancelled) setResult({ key, policies: [], total: 0, error: errorInfo(err, "Data polis nasabah belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") })
            })
        return () => { cancelled = true }
    }, [customerId, page])

    const loading  = result?.key !== queryKey
    const policies = loading ? [] : result?.policies ?? []
    const total    = result?.total ?? 0
    const error    = loading ? null : result?.error ?? null

    const totalPages = Math.max(1, Math.ceil(total / POL_PAGE_SIZE))

    return (
        <Card.Root borderRadius="12px" border="1px solid" borderColor="#F1F5F9">
            <Card.Body p="0">
                <Flex justify="space-between" align="center" px="32px" pt="24px" pb={loading || policies.length > 0 ? "16px" : "24px"}>
                    <Flex gap="10px" align="center">
                        <Box p="8px" bg="#EFF6FF" borderRadius="8px" color="#0D1B3E"><LuFileText size={18} /></Box>
                        <Flex flexDir="column">
                            <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Polis Dimiliki</Text>
                            <Text color="#5D6D7E" fontSize="13px">{total} polis terdaftar atas nama nasabah ini</Text>
                        </Flex>
                    </Flex>
                </Flex>

                {error && (
                    <Box px="32px" pb="20px">
                        <ErrorAlert status="error" message={error.message} requestId={error.requestId} />
                    </Box>
                )}

                {!error && loading && (
                    <Flex flexDir="column" gap="8px" px="32px" pb="24px">
                        {[1, 2, 3].map((i) => <Skeleton key={i} h="44px" borderRadius="8px" />)}
                    </Flex>
                )}

                {!error && !loading && policies.length === 0 && (
                    <Box px="32px" pb="24px">
                        <Text color="#64748B" fontSize="14px">Nasabah ini belum memiliki polis.</Text>
                    </Box>
                )}

                {!error && !loading && policies.length > 0 && (
                    <>
                        <Table.Root>
                            <Table.Header>
                                <Table.Row bg="#F8FAFC">
                                    {["NO. POLIS", "PRODUK", "PERIODE", "PREMI", "STATUS", ""].map((h) => (
                                        <Table.ColumnHeader key={h} color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" px="20px" py="10px">
                                            {h}
                                        </Table.ColumnHeader>
                                    ))}
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {policies.map((p) => (
                                    <Table.Row key={p.policy_id} borderBottom="1px solid" borderColor="#F1F5F9" _hover={{ bg: "#F8FAFC" }}>
                                        <Table.Cell px="20px" py="12px" color="#1C2833" fontSize="13px" fontFamily="mono">{p.policy_number}</Table.Cell>
                                        <Table.Cell px="20px" py="12px" color="#64748B" fontSize="14px">
                                            {productCatalog.label(p.product_type)}
                                            {p.insurer_short_name ? ` · ${p.insurer_short_name}` : ""}
                                        </Table.Cell>
                                        <Table.Cell px="20px" py="12px" color="#64748B" fontSize="13px">
                                            {fmtDateID(p.coverage_start)} – {fmtDateID(p.coverage_end)}
                                        </Table.Cell>
                                        <Table.Cell px="20px" py="12px" color="#1C2833" fontSize="14px" fontWeight="medium">
                                            {fmtIDR(p.premium_amount)}
                                        </Table.Cell>
                                        <Table.Cell px="20px" py="12px">
                                            <Badge px="8px" py="2px" borderRadius="full" fontSize="13px" fontWeight="medium"
                                                bg={RENEWAL_STATUS_CONFIG[p.renewal_status]?.bg ?? "#F1F5F9"}
                                                color={RENEWAL_STATUS_CONFIG[p.renewal_status]?.color ?? "#64748B"}>
                                                {RENEWAL_STATUS_CONFIG[p.renewal_status]?.label ?? p.renewal_status}
                                            </Badge>
                                        </Table.Cell>
                                        <Table.Cell px="20px" py="12px" textAlign="end">
                                            <Button size="xs" variant="ghost" color="#3B82F6" gap="4px" fontSize="13px"
                                                onClick={() => router.push(`/agentra/policies/${encodeURIComponent(p.policy_id)}`)}>
                                                <FaEye size={12} /> Lihat
                                            </Button>
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table.Root>

                        {totalPages > 1 && (
                            <Flex justify="space-between" align="center" px="32px" py="14px" borderTop="1px solid" borderColor="#F1F5F9">
                                <Text color="#64748B" fontSize="13px">Halaman {page} dari {totalPages}</Text>
                                <Flex gap="6px">
                                    <Button size="xs" variant="outline" borderColor="#E2E8F0" color="#374151"
                                        disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                                        <LuChevronLeft size={13} />
                                    </Button>
                                    <Button size="xs" variant="outline" borderColor="#E2E8F0" color="#374151"
                                        disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                                        <LuChevronRight size={13} />
                                    </Button>
                                </Flex>
                            </Flex>
                        )}
                    </>
                )}
            </Card.Body>
        </Card.Root>
    )
}

// ─── Mode lihat: bagian yang bisa diubah lewat dialog ────────────────────────

type EditSection = "identitas" | "perusahaan" | "kontak" | "pic" | "status" | "preferensi"

const SECTION_TITLE: Record<EditSection, string> = {
    identitas:  "Data Identitas",
    perusahaan: "Informasi Perusahaan",
    kontak:     "Kontak & Alamat",
    pic:        "Informasi PIC",
    status:     "Status & Sumber",
    preferensi: "Preferensi & Persetujuan",
}

// Field yang divalidasi per bagian: dialog hanya memeriksa dan menyimpan field miliknya.
const SECTION_KEYS: Record<EditSection, string[]> = {
    identitas:  ["display_name", "nik", "npwp_personal", "date_of_birth"],
    perusahaan: ["display_name", "company_legal_name", "npwp_company", "nib", "business_type"],
    kontak:     ["personal_email", "personal_phone", "personal_whatsapp", "personal_address",
                 "company_email", "company_phone", "operational_address", "legal_address"],
    pic:        ["pic_name", "pic_role", "pic_phone", "pic_whatsapp"],
    status:     ["status", "source", "referred_by_agent_id"],
    preferensi: [],
}

/** Salinan form saat dialog dibuka; dipulihkan kalau dialog dibatalkan. */
type FormSnapshot = {
    ind: ReturnType<typeof initInd>
    corp: ReturnType<typeof initCorp>
    sameWaInd: boolean
    sameWaCorp: boolean
    waOptOut: boolean
    pdpConsent: boolean
}

const statusLabel = (v?: string) => STATUS_OPTIONS.find((o) => o.value === v)?.label
const sourceLabel = (v?: string) => SOURCE_OPTIONS.find((o) => o.value === v)?.label
const phoneView = (raw?: string | null) => {
    const { dial, national } = splitCountryPhone(raw)
    return national ? `+${dial} ${formatNational(dial, national)}` : undefined
}
const dateView = (iso?: string | null) => (iso ? fmtDateLongID(iso) : undefined)

/** Satu pasangan label dan nilai di mode lihat. Nilai kosong ditampilkan sebagai "Belum diisi". */
function ViewField({ label, value, span = false }: { label: string; value?: string | null; span?: boolean }) {
    return (
        <Flex flexDir="column" gap="4px" minW="0" gridColumn={span ? { md: "span 2" } : undefined}>
            <Text {...lbl}>{label}</Text>
            {value ? (
                <Text fontSize="15px" color="#1C2833" whiteSpace="pre-line" wordBreak="break-word">{value}</Text>
            ) : (
                <Text fontSize="14px" color="#94A3B8" fontStyle="italic">Belum diisi</Text>
            )}
        </Flex>
    )
}

/** Kartu satu bagian di mode lihat, dengan tombol Ubah yang membuka dialog. */
function ViewSection({ title, onEdit, children }: { title: string; onEdit: () => void; children: ReactNode }) {
    return (
        <Card.Root borderRadius="12px" border="1px solid" borderColor="#F1F5F9">
            <Card.Body gap="16px" p={{ base: "16px", md: "24px" }}>
                <Flex justify="space-between" align="center" gap="12px">
                    <Flex borderLeft="4px solid" borderColor="#0D1B3E" pl="12px">
                        <Text color="#0D1B3E" fontSize="17px" fontWeight="semibold">{title}</Text>
                    </Flex>
                    <Button size="sm" variant="outline" borderColor="#0D1B3E" color="#0D1B3E" gap="6px" fontSize="14px"
                        minH={{ base: "44px", md: "36px" }} px="14px" onClick={onEdit} aria-label={`Ubah ${title}`}>
                        <LuPencil size={13} aria-hidden="true" /> Ubah
                    </Button>
                </Flex>
                <SimpleGrid columns={{ md: 2 }} gap="16px 24px">{children}</SimpleGrid>
            </Card.Body>
        </Card.Root>
    )
}

// ─── Main form ────────────────────────────────────────────────────────────────

function CustomerDetailForm() {
    const router      = useRouter()
    const searchParams = useSearchParams()
    const customerId  = searchParams.get("id")
    const isEdit      = !!customerId

    const [fetchLoading, setFetchLoading] = useState(isEdit)
    const [fetchError, setFetchError]     = useState<FormError | null>(null)
    const [saving, setSaving]             = useState(false)
    const [saveError, setSaveError]       = useState<FormError | null>(null)
    const [saveSuccess, setSaveSuccess]   = useState(false)

    const [activeTab, setActiveTab] = useState<"individual" | "corporate">("individual")
    const [ind, setInd]             = useState(initInd())
    const [corp, setCorp]           = useState(initCorp())
    const [kycUpload, setKycUpload]     = useState<ApiDocumentType | null>(null)
    const [docsRefresh, setDocsRefresh] = useState(0)
    // Create mode: the customer doesn't exist yet, so the file is held here and uploaded right after save.
    const [pendingDoc, setPendingDoc]   = useState<{ file: File; type: ApiDocumentType } | null>(null)
    const [pendingErr, setPendingErr]   = useState<FormError | null>(null)
    const pendingInputRef = useRef<HTMLInputElement>(null)
    const pendingTypeRef  = useRef<ApiDocumentType>("ktp")
    const [sameWaInd, setSameWaInd]   = useState(false)
    const [sameWaCorp, setSameWaCorp] = useState(false)
    const [waOptOut, setWaOptOut]     = useState(false)
    // Persetujuan PDP untuk dokumen KYC. pdpRecordedAt terisi di mode lihat kalau sudah pernah dicatat.
    const [pdpConsent, setPdpConsent]       = useState(false)
    const [pdpRecordedAt, setPdpRecordedAt] = useState<string | null>(null)

    const [indErr,  setIndErr]  = useState<Record<string, string>>({})
    const [corpErr, setCorpErr] = useState<Record<string, string>>({})

    // Mode lihat: bagian yang sedang dibuka di dialog, status simpan dialog, dan salinan form untuk dibatalkan.
    const [editing, setEditing]           = useState<EditSection | null>(null)
    const [dialogSaving, setDialogSaving] = useState(false)
    const [dialogError, setDialogError]   = useState<FormError | null>(null)
    const [dialogSaved, setDialogSaved]   = useState(false)
    const snapRef  = useRef<FormSnapshot | null>(null)
    const savedRef = useRef(false)

    // ── Load detail (edit) ─────────────────────────────────────────────────────

    const applyDetail = useCallback((d: ApiCustomerDetail) => {
        setWaOptOut(Number(d.wa_opt_out) === 1)
        setPdpRecordedAt(d.pdp_consent_at ?? null)
        setPdpConsent(!!d.pdp_consent_at)
        if (d.customer_type === "individual") {
            setActiveTab("individual")
            const phone = toDisplay(d.personal_phone)
            const wa    = toDisplay(d.personal_whatsapp)
            setSameWaInd(!!phone && phone === wa)
            setInd({
                nik:               d.nik ?? "",
                npwp_personal:     d.npwp_personal ?? "",
                display_name:      d.display_name,
                date_of_birth:     d.date_of_birth ?? "",
                personal_email:    d.personal_email ?? "",
                personal_phone:    phone,
                personal_whatsapp: wa,
                personal_address:  d.personal_address ?? "",
                status:            d.status,
                source:            d.source ?? "direct",
                referred_by_agent_id: d.referred_by_agent_id ?? "",
                notes:             d.notes ?? "",
            })
        } else {
            setActiveTab("corporate")
            const picPhone = toDisplay(d.pic_phone)
            const picWa    = toDisplay(d.pic_whatsapp)
            setSameWaCorp(!!picPhone && picPhone === picWa)
            setCorp({
                display_name:       d.display_name,
                company_legal_name: d.company_legal_name ?? "",
                npwp_company:       d.npwp_company ?? "",
                nib:                d.nib ?? "",
                business_type:      d.business_type ?? "",
                company_email:      d.company_email ?? "",
                company_phone:      d.company_phone ?? "",
                operational_address: d.operational_address ?? "",
                legal_address:      d.legal_address ?? "",
                pic_name:           d.pic_name ?? "",
                pic_role:           d.pic_role ?? "",
                pic_phone:          picPhone,
                pic_whatsapp:       picWa,
                status:             d.status,
                source:             d.source ?? "direct",
                referred_by_agent_id: d.referred_by_agent_id ?? "",
            })
        }
    }, [])

    const reload = useCallback(async () => {
        if (customerId) applyDetail(await getCustomerDetail(customerId))
    }, [customerId, applyDetail])

    useEffect(() => {
        if (!isEdit || !customerId) return

        let cancelled = false
        getCustomerDetail(customerId)
            .then((d) => { if (!cancelled) applyDetail(d) })
            .catch((err: unknown) => {
                if (!cancelled && errorStatus(err) !== 401) setFetchError(errorInfo(err, "Data nasabah belum bisa dibuka. Periksa sinyal internet, lalu coba lagi."))
            })
            .finally(() => { if (!cancelled) setFetchLoading(false) })
        return () => { cancelled = true }
    }, [customerId, isEdit, router, applyDetail])

    // ── WA mirror ─────────────────────────────────────────────────────────────
    // "Sama" copies the phone into WhatsApp when ticked and keeps it in sync while
    // ticked; done in the event handlers rather than an effect.

    function toggleSameWaInd(checked: boolean) {
        setSameWaInd(checked)
        if (checked) {
            setInd(f => ({ ...f, personal_whatsapp: f.personal_phone }))
            setIndErr(e => withErr(e, "personal_whatsapp", ruleError("personal_whatsapp", ind.personal_phone)))
        }
    }

    function toggleSameWaCorp(checked: boolean) {
        setSameWaCorp(checked)
        if (checked) {
            setCorp(f => ({ ...f, pic_whatsapp: f.pic_phone }))
            setCorpErr(e => withErr(e, "pic_whatsapp", ruleError("pic_whatsapp", corp.pic_phone)))
        }
    }

    // ── Field update helpers (clears error on change) ─────────────────────────

    // Validasi format berjalan saat mengetik: pesan muncul atau hilang mengikuti isian.
    const updInd = (k: keyof typeof ind) => (v: string) => {
        setInd(f => ({ ...f, [k]: v }))
        setIndErr(e => withErr(e, k, ruleError(k, v)))
    }
    const updCorp = (k: keyof typeof corp) => (v: string) => {
        setCorp(f => ({ ...f, [k]: v }))
        setCorpErr(e => withErr(e, k, ruleError(k, v)))
    }

    // ── Validation ────────────────────────────────────────────────────────────

    function validateInd(): Record<string, string> {
        const e: Record<string, string> = {}
        if (!ind.display_name.trim())
            e.display_name = "Nama lengkap wajib diisi"
        if (!ind.nik.trim())
            e.nik = "NIK wajib diisi"
        Object.assign(e, ruleErrors(ind, ["nik", "npwp_personal", "personal_email", "personal_phone", "personal_whatsapp"]))
        return e
    }

    function validateCorp(): Record<string, string> {
        const e: Record<string, string> = {}
        if (!corp.display_name.trim())
            e.display_name = "Nama perusahaan wajib diisi"
        if (!corp.company_legal_name.trim())
            e.company_legal_name = "Nama legal perusahaan wajib diisi"
        if (!corp.npwp_company.trim())
            e.npwp_company = "NPWP perusahaan wajib diisi"
        if (!corp.pic_name.trim())
            e.pic_name = "Nama PIC wajib diisi"
        if (!splitCountryPhone(corp.pic_phone).national)
            e.pic_phone = "No. HP PIC wajib diisi"
        if (!splitCountryPhone(corp.pic_whatsapp).national)
            e.pic_whatsapp = "No. WA PIC wajib diisi"
        Object.assign(e, ruleErrors(corp, ["npwp_company", "company_email", "company_phone", "pic_phone", "pic_whatsapp"]))
        return e
    }

    // ── Payload (dipakai tambah nasabah dan dialog mode lihat) ─────────────────

    function buildPayload(): Record<string, unknown> {
        // On edit an emptied optional field is sent as "" so the API clears it; omitting the key would keep the old value (FF-08).
        const opt = (v: string | undefined | null) => v || (isEdit ? "" : undefined)
        if (activeTab === "individual") {
            return {
                customer_type:     "individual",
                display_name:      ind.display_name,
                nik:               ind.nik,
                npwp_personal:     opt(ind.npwp_personal),
                date_of_birth:     opt(ind.date_of_birth),
                personal_email:    opt(ind.personal_email),
                personal_phone:    ind.personal_phone    ? toApi(ind.personal_phone)    : opt(""),
                personal_whatsapp: ind.personal_whatsapp ? toApi(ind.personal_whatsapp) : opt(""),
                personal_address:  opt(ind.personal_address),
                status:            ind.status,
                source:            ind.source,
                referred_by_agent_id: ind.source === "referral" ? ind.referred_by_agent_id : "",
                notes:             opt(ind.notes),
                wa_opt_out:        waOptOut,
                pdp_consent:       pdpConsent,
            }
        }
        return {
            customer_type:      "company",
            display_name:       corp.display_name,
            company_legal_name: corp.company_legal_name,
            npwp_company:       corp.npwp_company,
            nib:                opt(corp.nib),
            business_type:      opt(corp.business_type),
            company_email:      opt(corp.company_email),
            company_phone:      opt(corp.company_phone),
            operational_address: opt(corp.operational_address),
            legal_address:      opt(corp.legal_address),
            pic_name:           corp.pic_name,
            pic_role:           opt(corp.pic_role),
            pic_phone:          corp.pic_phone    ? toApi(corp.pic_phone)    : "",
            pic_whatsapp:       corp.pic_whatsapp ? toApi(corp.pic_whatsapp) : undefined,
            status:             corp.status,
            source:             corp.source,
            referred_by_agent_id: corp.source === "referral" ? corp.referred_by_agent_id : "",
            wa_opt_out:         waOptOut,
            pdp_consent:        pdpConsent,
        }
    }

    // ── Save (tambah nasabah) ─────────────────────────────────────────────────

    async function handleSave() {
        // FE validation first
        const errors = activeTab === "individual" ? validateInd() : validateCorp()
        if (activeTab === "individual") setIndErr(errors)
        else setCorpErr(errors)

        if (Object.keys(errors).length > 0) {
            // Field errors are shown under their inputs; the error box is for API/network errors only.
            setSaveError(null)
            return
        }

        setSaving(true); setSaveError(null)

        try {
            const newCustomerId = (await createCustomer(buildPayload())).customer_id

            if (pendingDoc && pendingDoc.type === (activeTab === "individual" ? "ktp" : "akta_pendirian")) {
                try {
                    await uploadDocument({ file: pendingDoc.file, document_type: pendingDoc.type, customer_id: newCustomerId })
                } catch (err: unknown) {
                    // The customer is already saved — send them to its page to retry the upload instead of re-submitting.
                    const uploadErr = errorInfo(err, "Gagal mengunggah dokumen")
                    setSaveError({ message: `Nasabah tersimpan, tetapi dokumen gagal diunggah: ${uploadErr.message}. Mengalihkan ke halaman nasabah...`, requestId: uploadErr.requestId })
                    setTimeout(() => router.push(`/agentra/customer/detail?id=${encodeURIComponent(newCustomerId)}`), 2500)
                    return
                }
            }

            setSaveSuccess(true)
            setTimeout(() => router.push("/agentra/customer"), 1200)
        } catch (err: unknown) {
            const saveErr = errorInfo(err, "Gagal menyimpan data")
            setSaveError({ message: friendlyError(saveErr.message), requestId: saveErr.requestId })
        } finally {
            setSaving(false)
        }
    }

    // ── Dialog per bagian (mode lihat) ────────────────────────────────────────

    function openEdit(section: EditSection) {
        snapRef.current = { ind, corp, sameWaInd, sameWaCorp, waOptOut, pdpConsent }
        savedRef.current = false
        setIndErr({}); setCorpErr({})
        setDialogError(null); setDialogSaved(false)
        setEditing(section)
    }

    // Dipanggil setelah dialog selesai ditutup. Kalau dibatalkan, form dikembalikan ke kondisi sebelum dibuka.
    function closeEdit() {
        const snap = snapRef.current
        if (snap && !savedRef.current) {
            setInd(snap.ind); setCorp(snap.corp)
            setSameWaInd(snap.sameWaInd); setSameWaCorp(snap.sameWaCorp)
            setWaOptOut(snap.waOptOut); setPdpConsent(snap.pdpConsent)
        }
        snapRef.current = null
        setEditing(null)
    }

    async function saveSection(section: EditSection) {
        if (!customerId) return
        // Hanya error dari bagian ini yang ditampilkan; bagian lain tidak ikut diperiksa.
        const all = activeTab === "individual" ? validateInd() : validateCorp()
        const scoped = Object.fromEntries(Object.entries(all).filter(([k]) => SECTION_KEYS[section].includes(k)))
        if (Object.keys(scoped).length > 0) {
            if (activeTab === "individual") setIndErr(scoped)
            else setCorpErr(scoped)
            return
        }

        setDialogSaving(true); setDialogError(null)
        try {
            await updateCustomer(customerId, buildPayload())
            // Data sudah tersimpan; dari sini batal tidak boleh mengembalikan isian lama.
            savedRef.current = true
            await reload()
            setDialogSaved(true)
        } catch (err: unknown) {
            const e = errorInfo(err, "Gagal menyimpan data")
            setDialogError({ message: friendlyError(e.message), requestId: e.requestId })
        } finally {
            setDialogSaving(false)
        }
    }

    function pickPendingDoc(f: File | undefined) {
        if (!f) return
        if (f.size > DOCUMENT_MAX_BYTES) { setPendingErr({ message: "File terlalu besar. Maksimal 10MB." }); return }
        setPendingErr(null)
        setPendingDoc({ file: f, type: pendingTypeRef.current })
    }

    // Persetujuan PDP dicabut sebelum save → file yang sudah dipilih ikut dibuang, tidak ikut terunggah.
    function togglePdpConsent(checked: boolean) {
        setPdpConsent(checked)
        if (!checked) setPendingDoc(null)
    }

    // Create mode: file bisa dipilih setelah persetujuan dicentang. Edit mode: upload baru bisa dilakukan
    // setelah persetujuan tercatat (dicatat lewat dialog Preferensi & Persetujuan).
    const pdpReady = isEdit ? !!pdpRecordedAt : pdpConsent

    function renderPendingUpload(type: ApiDocumentType, label: string) {
        const chosen = pendingDoc?.type === type ? pendingDoc : null
        return (
            <>
                {chosen ? (
                    <Flex w="100%" align="center" gap="10px" p="10px" border="1px solid" borderColor="#E2E8F0" borderRadius="10px" bg="white">
                        <FilePreview file={chosen.file} />
                        <Flex flexDir="column" minW="0" flex="1" textAlign="left">
                            <Text color="#1C2833" fontSize="13px" fontWeight="medium" truncate>{chosen.file.name}</Text>
                            <Text color="#64748B" fontSize="12px">{fmtFileSize(chosen.file.size)} · diunggah saat disimpan</Text>
                        </Flex>
                        <Button size="xs" variant="ghost" color="#64748B" disabled={saving} onClick={() => setPendingDoc(null)}>Ganti</Button>
                    </Flex>
                ) : (
                    <Button w="100%" variant="outline" borderColor="#0D1B3E" color="#0D1B3E" gap="8px" fontSize="14px" disabled={saving || !pdpReady}
                        onClick={() => { pendingTypeRef.current = type; pendingInputRef.current?.click() }}>
                        <FaRegFileImage size={15} aria-hidden="true" /> {label}
                    </Button>
                )}
                {!pdpReady && !chosen && (
                    <Text fontSize="12px" color="#64748B" textAlign="center">Centang persetujuan di atas untuk memilih file.</Text>
                )}
                {pendingErr && <ErrorAlert status="error" message={pendingErr.message} requestId={pendingErr.requestId} />}
            </>
        )
    }

    const pageTitle = isEdit
        ? ((activeTab === "individual" ? ind.display_name : corp.display_name) || "Detail Nasabah")
        : "Tambah Nasabah Baru"

    const docCustomer = isEdit && customerId
        ? { id: customerId, name: pageTitle, type: activeTab === "individual" ? "individual" as const : "company" as const }
        : null

    // ── Loading skeleton ──────────────────────────────────────────────────────

    if (fetchLoading) {
        return (
            <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "96px" }}>
                <Flex p={{ base: "16px", md: "32px" }} gap="24px" flexDir="column">
                    <Skeleton h="32px" w="220px" borderRadius="8px" />
                    <Flex gap="32px">
                        <Flex w={{ base: "100%", md: "70%" }} flexDir="column" gap="16px">
                            <Skeleton h="56px" borderRadius="8px" />
                            <Skeleton h="56px" borderRadius="8px" />
                            <Skeleton h="56px" borderRadius="8px" />
                            <Skeleton h="100px" borderRadius="8px" />
                        </Flex>
                        <Flex w={{ base: "100%", md: "30%" }} flexDir="column" gap="12px">
                            <Skeleton h="180px" borderRadius="12px" />
                            <Skeleton h="140px" borderRadius="12px" />
                        </Flex>
                    </Flex>
                </Flex>
            </Box>
        )
    }

    // ── Fetch error ───────────────────────────────────────────────────────────

    if (fetchError) {
        return (
            <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "96px" }}>
                <Flex p={{ base: "16px", md: "32px" }} flexDir="column" gap="16px">
                    <ErrorAlert status="error" message={fetchError.message} requestId={fetchError.requestId} />
                    <Button w="max-content" variant="outline" gap="8px" onClick={() => router.push("/agentra/customer")}>
                        <FaArrowLeft size={12} /> Kembali ke Daftar Nasabah
                    </Button>
                </Flex>
            </Box>
        )
    }

    // ── Save/Cancel action block (tambah nasabah only) ─────────────────────────

    // A render helper, not a nested component: a component declared inside the render
    // body is a new type every render, so React would remount it on every keystroke.
    const renderActionRow = (dark = false) => (
        <Flex flexDir="column" gap="10px">
            {saveError && <ErrorAlert status="error" message={saveError.message} requestId={saveError.requestId} dark={dark} />}
            {saveSuccess && (
                <Flex bg={dark ? "rgba(134,239,172,0.15)" : "#F0FDF4"} border="1px solid"
                    borderColor={dark ? "rgba(134,239,172,0.4)" : "#BBF7D0"}
                    borderRadius="8px" px="12px" py="10px">
                    <Text fontSize="13px" color={dark ? "#86EFAC" : "#16A34A"}>
                        Data berhasil disimpan! Mengalihkan...
                    </Text>
                </Flex>
            )}
            <Checkbox.Root size="sm" checked={waOptOut} onCheckedChange={(e) => setWaOptOut(e.checked === true)} alignItems="flex-start">
                <Checkbox.HiddenInput />
                <Checkbox.Control />
                <Checkbox.Label fontSize="13px" color={dark ? "#DBEAFE" : "#5D6D7E"} lineHeight="1.5">
                    Nasabah tidak mau menerima broadcast dan ucapan WhatsApp
                </Checkbox.Label>
            </Checkbox.Root>
            <Button
                bg={dark ? "white" : "#0D1B3E"}
                color={dark ? "#0D1B3E" : "white"}
                fontSize="15px" fontWeight="bold" py="16px" borderRadius="10px" gap="8px"
                onClick={handleSave} loading={saving} disabled={saving || saveSuccess}
            >
                Simpan Data Nasabah <FaArrowRight />
            </Button>
            <Button
                bg={dark ? "transparent" : "white"}
                color={dark ? "#DBEAFE" : "#5D6D7E"}
                fontSize="15px" border="1px solid"
                borderColor={dark ? "#2F5788" : "#DDE1E7"}
                py="16px" borderRadius="10px"
                onClick={() => router.push("/agentra/customer")} disabled={saving}
            >
                Batalkan
            </Button>
        </Flex>
    )

    // ── Field blocks (dipakai tambah nasabah dan dialog mode lihat) ────────────

    function renderIndIdentitas() {
        return (
            <>
                <SimpleGrid columns={{ md: 2 }} gap="16px">
                    <Field.Root invalid={!!indErr.nik}>
                        <Field.Label {...lbl}>NOMOR INDUK KEPENDUDUKAN (NIK) <Text as="span" color="#DC2626">*</Text></Field.Label>
                        <Input placeholder="Contoh: 3273012345678901" maxLength={16} inputMode="numeric"
                            value={ind.nik} onChange={(e) => updInd("nik")(e.target.value.replace(/\D/g, ""))} />
                        {!indErr.nik && <Field.HelperText fontSize="12px" color="#64748B">Sesuai E-KTP, 16 digit angka.</Field.HelperText>}
                        <ErrText msg={indErr.nik} />
                    </Field.Root>
                    <Field.Root invalid={!!indErr.npwp_personal}>
                        <Field.Label {...lbl}>NPWP (OPSIONAL)</Field.Label>
                        <Input placeholder="00.000.000.0-000.000" maxLength={20} inputMode="numeric"
                            value={ind.npwp_personal} onChange={(e) => updInd("npwp_personal")(e.target.value.replace(/[^\d.\-]/g, ""))} />
                        <ErrText msg={indErr.npwp_personal} />
                    </Field.Root>
                </SimpleGrid>

                <Field.Root invalid={!!indErr.display_name}>
                    <Field.Label {...lbl}>NAMA LENGKAP (SESUAI KTP) <Text as="span" color="#DC2626">*</Text></Field.Label>
                    <Input placeholder="Masukkan nama lengkap"
                        value={ind.display_name} onChange={(e) => updInd("display_name")(e.target.value)} />
                    <ErrText msg={indErr.display_name} />
                </Field.Root>

                <Field.Root>
                    <Field.Label {...lbl}>TANGGAL LAHIR</Field.Label>
                    <Input type="date"
                        value={ind.date_of_birth} onChange={(e) => updInd("date_of_birth")(e.target.value)} />
                </Field.Root>
            </>
        )
    }

    function renderIndKontak() {
        return (
            <>
                <Field.Root invalid={!!indErr.personal_email}>
                    <Field.Label {...lbl}>EMAIL</Field.Label>
                    <Input placeholder="nama@email.com"
                        value={ind.personal_email} onChange={(e) => updInd("personal_email")(e.target.value)} />
                    <ErrText msg={indErr.personal_email} />
                </Field.Root>

                <SimpleGrid columns={{ md: 2 }} gap="16px">
                    <Field.Root invalid={!!indErr.personal_phone}>
                        <Field.Label {...lbl}>NO. TELEPON (HP)</Field.Label>
                        <PhoneInput value={ind.personal_phone}
                            onChange={(v) => { updInd("personal_phone")(v); if (sameWaInd) updInd("personal_whatsapp")(v) }}
                            invalid={!!indErr.personal_phone} />
                        <ErrText msg={indErr.personal_phone} />
                    </Field.Root>
                    <Field.Root invalid={!!indErr.personal_whatsapp}>
                        <Flex justify="space-between" align="center" gap="8px">
                            <Field.Label {...lbl} mb="0">NO. WHATSAPP</Field.Label>
                            <Checkbox.Root size="sm" checked={sameWaInd}
                                onCheckedChange={(e) => toggleSameWaInd(!!e.checked)} colorPalette="green">
                                <Checkbox.HiddenInput />
                                <Checkbox.Control />
                                <Checkbox.Label fontSize="13px" color="#5D6D7E" whiteSpace="nowrap">Sama dengan HP</Checkbox.Label>
                            </Checkbox.Root>
                        </Flex>
                        <PhoneInput value={ind.personal_whatsapp}
                            onChange={updInd("personal_whatsapp")}
                            disabled={sameWaInd}
                            invalid={!!indErr.personal_whatsapp} />
                        {!indErr.personal_whatsapp && <Field.HelperText fontSize="12px" color="#64748B">Dipakai untuk mengirim e-Polis.</Field.HelperText>}
                        <ErrText msg={indErr.personal_whatsapp} />
                    </Field.Root>
                </SimpleGrid>

                <Field.Root>
                    <Field.Label {...lbl}>ALAMAT LENGKAP</Field.Label>
                    <Textarea placeholder="Contoh: Jl. Sudirman No. 123, Kebayoran Baru, Jakarta Selatan"
                        value={ind.personal_address} onChange={(e) => updInd("personal_address")(e.target.value)} />
                </Field.Root>
            </>
        )
    }

    function renderCorpPerusahaan() {
        return (
            <>
                <SimpleGrid columns={{ md: 2 }} gap="16px">
                    <Field.Root invalid={!!corpErr.display_name}>
                        <Field.Label {...clbl}>Nama Perusahaan <Text as="span" color="#DC2626">*</Text></Field.Label>
                        <Input placeholder="Contoh: PT Teknologi Maju Jaya"
                            value={corp.display_name} onChange={(e) => updCorp("display_name")(e.target.value)} />
                        <ErrText msg={corpErr.display_name} />
                    </Field.Root>
                    <Field.Root invalid={!!corpErr.company_legal_name}>
                        <Field.Label {...clbl}>Nama Legal <Text as="span" color="#DC2626">*</Text></Field.Label>
                        <Input placeholder="Sesuai Akta Notaris"
                            value={corp.company_legal_name} onChange={(e) => updCorp("company_legal_name")(e.target.value)} />
                        <ErrText msg={corpErr.company_legal_name} />
                    </Field.Root>
                </SimpleGrid>

                <SimpleGrid columns={{ md: 2 }} gap="16px">
                    <Field.Root invalid={!!corpErr.npwp_company}>
                        <Field.Label {...clbl}>NPWP <Text as="span" color="#DC2626">*</Text></Field.Label>
                        <Input placeholder="00.000.000.0-000.000" maxLength={20} inputMode="numeric"
                            value={corp.npwp_company} onChange={(e) => updCorp("npwp_company")(e.target.value.replace(/[^\d.\-]/g, ""))} />
                        <ErrText msg={corpErr.npwp_company} />
                    </Field.Root>
                    <Field.Root>
                        <Field.Label {...clbl}>NIB</Field.Label>
                        <Input placeholder="Nomor Induk Berusaha"
                            value={corp.nib} onChange={(e) => updCorp("nib")(e.target.value)} />
                    </Field.Root>
                </SimpleGrid>

                <Field.Root>
                    <Field.Label {...clbl}>Tipe Bisnis</Field.Label>
                    <SearchSelect
                        placeholder="Pilih Tipe Bisnis"
                        value={corp.business_type} onChange={updCorp("business_type")}
                        options={BUSINESS_TYPE_OPTIONS} clearable />
                </Field.Root>
            </>
        )
    }

    function renderCorpKontak() {
        return (
            <>
                <SimpleGrid columns={{ md: 2 }} gap="16px">
                    <Field.Root invalid={!!corpErr.company_email}>
                        <Field.Label {...clbl}>Email Kantor</Field.Label>
                        <Input placeholder="corporate@company.com"
                            value={corp.company_email} onChange={(e) => updCorp("company_email")(e.target.value)} />
                        <ErrText msg={corpErr.company_email} />
                    </Field.Root>
                    <Field.Root invalid={!!corpErr.company_phone}>
                        <Field.Label {...clbl}>No. Telp Kantor</Field.Label>
                        <Input placeholder="(021) 1234567"
                            value={corp.company_phone} onChange={(e) => updCorp("company_phone")(e.target.value)} />
                        <ErrText msg={corpErr.company_phone} />
                    </Field.Root>
                </SimpleGrid>

                <Field.Root>
                    <Field.Label {...clbl}>Alamat Operasional</Field.Label>
                    <Textarea rows={3} placeholder="Alamat lengkap operasional saat ini..."
                        value={corp.operational_address} onChange={(e) => updCorp("operational_address")(e.target.value)} />
                </Field.Root>

                <Field.Root>
                    <Flex justify="space-between" align="center">
                        <Field.Label {...clbl} mb="0">Alamat Legal (Sesuai Domisili/NPWP)</Field.Label>
                        <Button type="button" variant="plain" h="auto" minW="0" p="0" fontWeight="normal" color="#3B82F6" fontSize="13px" cursor="pointer"
                            onClick={() => updCorp("legal_address")(corp.operational_address)}>
                            ⟳ Samakan dengan Operasional
                        </Button>
                    </Flex>
                    <Textarea rows={3} placeholder="Alamat sesuai dokumen hukum..." mt="2"
                        value={corp.legal_address} onChange={(e) => updCorp("legal_address")(e.target.value)} />
                </Field.Root>
            </>
        )
    }

    function renderCorpPic() {
        return (
            <>
                <SimpleGrid columns={{ md: 2 }} gap="16px">
                    <Field.Root invalid={!!corpErr.pic_name}>
                        <Field.Label {...clbl}>Nama PIC <Text as="span" color="#DC2626">*</Text></Field.Label>
                        <Input placeholder="Nama Lengkap PIC"
                            value={corp.pic_name} onChange={(e) => updCorp("pic_name")(e.target.value)} />
                        <ErrText msg={corpErr.pic_name} />
                    </Field.Root>
                    <Field.Root>
                        <Field.Label {...clbl}>Jabatan PIC</Field.Label>
                        <Input placeholder="Contoh: Direktur Keuangan"
                            value={corp.pic_role} onChange={(e) => updCorp("pic_role")(e.target.value)} />
                    </Field.Root>
                </SimpleGrid>

                <SimpleGrid columns={{ md: 2 }} gap="16px">
                    <Field.Root invalid={!!corpErr.pic_phone}>
                        <Field.Label {...clbl}>No. HP PIC <Text as="span" color="#DC2626">*</Text></Field.Label>
                        <PhoneInput value={corp.pic_phone}
                            onChange={(v) => { updCorp("pic_phone")(v); if (sameWaCorp) updCorp("pic_whatsapp")(v) }}
                            invalid={!!corpErr.pic_phone} />
                        <ErrText msg={corpErr.pic_phone} />
                    </Field.Root>
                    <Field.Root invalid={!!corpErr.pic_whatsapp}>
                        <Flex justify="space-between" align="center" gap="8px">
                            <Field.Label {...clbl} mb="0">No. WA PIC <Text as="span" color="#DC2626">*</Text></Field.Label>
                            <Checkbox.Root size="sm" checked={sameWaCorp}
                                onCheckedChange={(e) => toggleSameWaCorp(!!e.checked)} colorPalette="green">
                                <Checkbox.HiddenInput />
                                <Checkbox.Control />
                                <Checkbox.Label fontSize="13px" color="#5D6D7E" whiteSpace="nowrap">Sama dengan HP</Checkbox.Label>
                            </Checkbox.Root>
                        </Flex>
                        <PhoneInput value={corp.pic_whatsapp}
                            onChange={updCorp("pic_whatsapp")}
                            disabled={sameWaCorp}
                            invalid={!!corpErr.pic_whatsapp} />
                        <ErrText msg={corpErr.pic_whatsapp} />
                    </Field.Root>
                </SimpleGrid>
            </>
        )
    }

    /** Status dan sumber nasabah; berlaku untuk perorangan maupun perusahaan. */
    function renderStatus() {
        const isInd = activeTab === "individual"
        const cur = isInd ? ind : corp
        const set = (k: string) => (v: string) =>
            isInd ? updInd(k as keyof typeof ind)(v) : updCorp(k as keyof typeof corp)(v)
        return (
            <>
                <SimpleGrid columns={{ md: 2 }} gap="16px">
                    <Field.Root>
                        <Field.Label {...lbl}>STATUS</Field.Label>
                        <SearchSelect value={cur.status} onChange={set("status")} options={STATUS_OPTIONS} />
                    </Field.Root>
                    <Field.Root>
                        <Field.Label {...lbl}>SUMBER</Field.Label>
                        <SearchSelect value={cur.source} onChange={set("source")} options={SOURCE_OPTIONS} />
                    </Field.Root>
                </SimpleGrid>
                {cur.source === "referral" && (
                    <Field.Root>
                        <Field.Label {...lbl}>SUB-AGEN PEREFERENSI</Field.Label>
                        <SubAgentSelect value={cur.referred_by_agent_id} onChange={set("referred_by_agent_id")} ariaLabel="Sub-agen pereferensi" />
                    </Field.Root>
                )}
            </>
        )
    }

    /** Isi dialog Preferensi & Persetujuan: opt-out WhatsApp dan persetujuan PDP. */
    function renderPreferensi() {
        return (
            <>
                <Checkbox.Root size="sm" checked={waOptOut} onCheckedChange={(e) => setWaOptOut(e.checked === true)} alignItems="flex-start">
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                    <Checkbox.Label fontSize="14px" color="#1C2833" lineHeight="1.5">
                        Nasabah tidak mau menerima broadcast dan ucapan WhatsApp
                    </Checkbox.Label>
                </Checkbox.Root>
                <PdpConsentBox checked={pdpConsent} onChange={togglePdpConsent} recordedAt={pdpRecordedAt} />
            </>
        )
    }

    function renderSectionBody(section: EditSection): ReactNode {
        if (section === "preferensi") return renderPreferensi()
        if (section === "status") return renderStatus()
        if (activeTab === "individual") return section === "identitas" ? renderIndIdentitas() : renderIndKontak()
        if (section === "perusahaan") return renderCorpPerusahaan()
        if (section === "kontak") return renderCorpKontak()
        return renderCorpPic()
    }

    // ── Mode lihat: kartu read-only per bagian ─────────────────────────────────

    const renderStatusView = () => {
        const cur = activeTab === "individual" ? ind : corp
        return (
            <ViewSection title={SECTION_TITLE.status} onEdit={() => openEdit("status")}>
                <ViewField label="Status" value={statusLabel(cur.status)} />
                <ViewField label="Sumber" value={sourceLabel(cur.source)} />
                {cur.source === "referral" && (
                    <ViewField label="Sub-agen Pereferensi" value={cur.referred_by_agent_id ? "Tercatat" : undefined} span />
                )}
            </ViewSection>
        )
    }

    const renderPreferensiView = () => (
        <ViewSection title={SECTION_TITLE.preferensi} onEdit={() => openEdit("preferensi")}>
            <ViewField label="Broadcast & ucapan WhatsApp" value={waOptOut ? "Tidak menerima" : "Menerima"} />
            <ViewField label="Persetujuan PDP (KYC)" value={pdpRecordedAt ? `Tercatat ${fmtDateID(pdpRecordedAt)}` : "Belum tercatat"} />
        </ViewSection>
    )

    /** Status persetujuan PDP di kartu Verifikasi. Di mode lihat hanya tampilan; perubahan lewat dialog. */
    function renderPdpStatus() {
        if (!isEdit) return <PdpConsentBox checked={pdpConsent} onChange={togglePdpConsent} recordedAt={pdpRecordedAt} />
        return (
            <Text fontSize="13px" fontWeight="medium" textAlign="center" color={pdpRecordedAt ? "#16A34A" : "#B45309"}>
                {pdpRecordedAt
                    ? `Persetujuan PDP tercatat ${fmtDateID(pdpRecordedAt)}`
                    : "Persetujuan PDP belum tercatat. Atur lewat Preferensi & Persetujuan."}
            </Text>
        )
    }

    // ── Render ────────────────────────────────────────────────────────────────

    return (
        <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "96px" }}>

            <Flex gap="24px" p={{ base: "16px", md: "32px" }} flexDir="column">
                {/* Header */}
                <Flex align="center" gap="12px" flexWrap="wrap">
                    <Button size="sm" variant="ghost" color="#64748B" gap="6px"
                        onClick={() => router.push("/agentra/customer")}>
                        <FaArrowLeft size={12} /> Kembali
                    </Button>
                    <Text color="#1C2833" fontSize="18px" fontWeight="bold">{pageTitle}</Text>
                </Flex>

                <Tabs.Root
                    value={activeTab}
                    onValueChange={(d) => { if (!isEdit) setActiveTab(d.value as "individual" | "corporate") }}
                    variant="plain"
                >
                    {/* Tab switcher — only when creating */}
                    {!isEdit ? (
                        <Tabs.List bg="#EDEDF0" borderRadius="10px" p="4px" gap="2px" w={{ base: "100%", md: "max-content" }}>
                            {(["individual", "corporate"] as const).map((v, i) => (
                                <Tabs.Trigger key={v} value={v}
                                    flex={{ base: 1, md: "initial" }} justifyContent="center" px="20px" py="8px" borderRadius="8px" fontSize="15px"
                                    fontWeight="medium" color="#64748B"
                                    _selected={{ bg: "white", color: "#0F172A", fontWeight: "bold", shadow: "sm" }}>
                                    {["Perorangan", "Perusahaan"][i]}
                                </Tabs.Trigger>
                            ))}
                        </Tabs.List>
                    ) : (
                        <Box px="12px" py="5px" borderRadius="8px" w="max-content"
                            fontSize="14px" fontWeight="semibold"
                            bg={activeTab === "individual" ? "#E5EFF5" : "#F3E8FF"}
                            color={activeTab === "individual" ? "#006397" : "#7E22CE"}>
                            {activeTab === "individual" ? "Nasabah Perorangan" : "Nasabah Perusahaan"}
                        </Box>
                    )}

                    {/* ── Individual ─────────────────────────────────────────── */}
                    <Tabs.Content value="individual">
                        <Flex w="100%" gap={{ base: "16px", md: "24px" }} flexDir={{ base: "column", md: "row" }} alignItems="flex-start">
                            {/* Left: form (tambah) atau kartu lihat (detail) */}
                            <Flex w={{ base: "100%", md: "70%" }} flexDir="column" gap="16px">
                                {isEdit ? (
                                    <>
                                        <ViewSection title={SECTION_TITLE.identitas} onEdit={() => openEdit("identitas")}>
                                            <ViewField label="NIK" value={ind.nik} />
                                            <ViewField label="NPWP" value={ind.npwp_personal} />
                                            <ViewField label="Nama Lengkap (sesuai KTP)" value={ind.display_name} />
                                            <ViewField label="Tanggal Lahir" value={dateView(ind.date_of_birth)} />
                                        </ViewSection>
                                        <ViewSection title={SECTION_TITLE.kontak} onEdit={() => openEdit("kontak")}>
                                            <ViewField label="Email" value={ind.personal_email} />
                                            <ViewField label="No. Telepon (HP)" value={phoneView(ind.personal_phone)} />
                                            <ViewField label="No. WhatsApp" value={phoneView(ind.personal_whatsapp)} />
                                            <ViewField label="Alamat Lengkap" value={ind.personal_address} span />
                                        </ViewSection>
                                        {renderStatusView()}
                                        {renderPreferensiView()}
                                    </>
                                ) : (
                                    <Card.Root w="100%" border="1px solid" borderColor="#F1F5F9" borderRadius="12px">
                                        <Card.Body gap="16px" p={{ base: "16px", md: "24px" }}>
                                            <Flex borderLeft="4px solid" borderColor="#0D1B3E" pl="12px">
                                                <Text color="#0D1B3E" fontSize="17px" fontWeight="semibold">Data Identitas</Text>
                                            </Flex>
                                            {renderIndIdentitas()}
                                            {renderIndKontak()}
                                            {renderStatus()}
                                        </Card.Body>
                                    </Card.Root>
                                )}
                            </Flex>

                            {/* Right sidebar */}
                            <Flex w={{ base: "100%", md: "30%" }} gap="24px" flexDir="column">
                                <Card.Root bgColor="#0D1B3E" color="white" borderRadius="12px">
                                    <Card.Body gap="16px">
                                        <Flex gap="8px" align="center" fontWeight="semibold" fontSize="15px">
                                            <FaInfoCircle color="#7DD3FC" /> Petunjuk Pengisian
                                        </Flex>
                                        <List.Root gap="12px" ps="4" listStyleType="disc">
                                            {[
                                                "Kolom bertanda * wajib diisi sebelum menyimpan.",
                                                "NIK harus 16 digit sesuai E-KTP.",
                                                "Nomor WhatsApp aktif diperlukan untuk pengiriman e-Polis otomatis.",
                                            ].map((t, i) => <List.Item key={i} fontSize="13px" color="white">{t}</List.Item>)}
                                        </List.Root>
                                    </Card.Body>
                                </Card.Root>

                                <Card.Root borderRadius="12px">
                                    <Card.Body p="16px">
                                        <Flex flexDir="column" align="center" gap="12px"
                                            border="2px dashed" borderColor="#CBD5E1" borderRadius="10px" p="16px">
                                            <Image src={verifiedImg.src} alt="" w="72px" />
                                            <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold" textAlign="center">Verifikasi Dokumen</Text>
                                            <Text color="#64748B" fontSize="13px" textAlign="center">
                                                {isEdit
                                                    ? "Unggah KTP untuk melengkapi dokumen KYC (APU-PPT)"
                                                    : "Pilih foto KTP, akan diunggah otomatis saat data nasabah disimpan"}
                                            </Text>
                                            {renderPdpStatus()}
                                            {!isEdit && renderPendingUpload("ktp", "Pilih Foto KTP")}
                                            {isEdit && (
                                                <Button w="100%" variant="outline" borderColor="#0D1B3E" color="#0D1B3E" gap="8px" fontSize="14px"
                                                    minH="44px" disabled={!pdpReady} onClick={() => setKycUpload("ktp")}>
                                                    <FaRegFileImage size={15} aria-hidden="true" /> Unggah Foto KTP
                                                </Button>
                                            )}
                                        </Flex>
                                    </Card.Body>
                                </Card.Root>

                                {!isEdit && renderActionRow()}
                            </Flex>
                        </Flex>
                    </Tabs.Content>

                    {/* ── Corporate ──────────────────────────────────────────── */}
                    <Tabs.Content value="corporate">
                        <Flex gap="16px" flexDir={{ base: "column", md: "row" }} alignItems="flex-start">
                        {/* Left column: company + PIC. Right column: verification + legal docs, starts at the top. */}
                        <Flex w={{ base: "100%", md: "70%" }} flexDir="column" gap="16px">
                            {isEdit ? (
                                <>
                                    <ViewSection title={SECTION_TITLE.perusahaan} onEdit={() => openEdit("perusahaan")}>
                                        <ViewField label="Nama Perusahaan" value={corp.display_name} />
                                        <ViewField label="Nama Legal" value={corp.company_legal_name} />
                                        <ViewField label="NPWP" value={corp.npwp_company} />
                                        <ViewField label="NIB" value={corp.nib} />
                                        <ViewField label="Tipe Bisnis" value={corp.business_type} />
                                    </ViewSection>
                                    <ViewSection title={SECTION_TITLE.kontak} onEdit={() => openEdit("kontak")}>
                                        <ViewField label="Email Kantor" value={corp.company_email} />
                                        <ViewField label="No. Telp Kantor" value={corp.company_phone} />
                                        <ViewField label="Alamat Operasional" value={corp.operational_address} span />
                                        <ViewField label="Alamat Legal (sesuai domisili/NPWP)" value={corp.legal_address} span />
                                    </ViewSection>
                                    <ViewSection title={SECTION_TITLE.pic} onEdit={() => openEdit("pic")}>
                                        <ViewField label="Nama PIC" value={corp.pic_name} />
                                        <ViewField label="Jabatan PIC" value={corp.pic_role} />
                                        <ViewField label="No. HP PIC" value={phoneView(corp.pic_phone)} />
                                        <ViewField label="No. WA PIC" value={phoneView(corp.pic_whatsapp)} />
                                    </ViewSection>
                                    {renderStatusView()}
                                    {renderPreferensiView()}
                                </>
                            ) : (
                                <>
                                    {/* Company info */}
                                    <Card.Root borderRadius="12px" border="1px solid" borderColor="#F1F5F9">
                                        <Card.Body gap="16px" p={{ base: "16px", md: "24px" }}>
                                            <Flex gap="12px" align="center">
                                                <Image src={companyImg.src} alt="" w="40px" h="40px" />
                                                <Flex flexDir="column">
                                                    <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Informasi Perusahaan</Text>
                                                    <Text color="#5D6D7E" fontSize="13px">Lengkapi detail legalitas dan operasional perusahaan nasabah</Text>
                                                </Flex>
                                            </Flex>
                                            {renderCorpPerusahaan()}
                                            {renderCorpKontak()}
                                            {renderStatus()}
                                        </Card.Body>
                                    </Card.Root>

                                    {/* PIC */}
                                    <Card.Root w="100%" borderRadius="12px" border="1px solid" borderColor="#F1F5F9">
                                        <Card.Body gap="16px" p={{ base: "16px", md: "24px" }}>
                                            <Flex gap="12px" align="center">
                                                <Box p="8px" bg="#EFF6FF" borderRadius="8px" color="#0D1B3E"><LuUser size={20} /></Box>
                                                <Flex flexDir="column">
                                                    <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Informasi PIC</Text>
                                                    <Text color="#5D6D7E" fontSize="13px">Detail orang yang bertanggung jawab (Person In Charge).</Text>
                                                </Flex>
                                            </Flex>
                                            {renderCorpPic()}
                                        </Card.Body>
                                    </Card.Root>
                                </>
                            )}
                        </Flex>

                        {/* Right sidebar */}
                        <Flex w={{ base: "100%", md: "30%" }} gap="16px" flexDir="column">
                                    <Card.Root bgColor="#0D1B3E" color="white" borderRadius="12px">
                                        <Card.Body gap="12px">
                                            <Text fontSize="15px" fontWeight="semibold">Verifikasi Data</Text>
                                            <Text fontSize="13px" color="#BFDBFE">
                                                Pastikan seluruh informasi perusahaan dan PIC sesuai dengan dokumen legal asli.
                                            </Text>
                                            <Flex flexDir="column" gap="8px" my="4px">
                                                {[
                                                    { label: "NPWP terisi", done: !!corp.npwp_company },
                                                    { label: "NIB telah diisi", done: !!corp.nib },
                                                    { label: "Alamat legal telah diisi", done: !!corp.legal_address },
                                                    { label: "PIC dan kontak lengkap", done: !!corp.pic_name && !!corp.pic_phone },
                                                ].map((item, i) => (
                                                    <Flex key={i} gap="8px" align="center">
                                                        <Box w="10px" h="10px" borderRadius="full" flexShrink={0}
                                                            bg={item.done ? "#4ADE80" : "transparent"}
                                                            border={item.done ? "none" : "2px solid #94A3B8"} />
                                                        <Text fontSize="13px" color={item.done ? "white" : "#94A3B8"}>{item.label}</Text>
                                                    </Flex>
                                                ))}
                                            </Flex>
                                            {!isEdit && renderActionRow(true)}
                                        </Card.Body>
                                    </Card.Root>

                                    <Flex flexDir="column" align="center" gap="8px" textAlign="center"
                                        border="2px dashed" borderColor="#CBD5E1" borderRadius="12px" p="20px">
                                        <Icon size="md" color="fg.muted"><LuUpload /></Icon>
                                        <Box fontWeight="bold" fontSize="15px" color="#1C2833">Dokumen Legal</Box>
                                        <Box color="#64748B" fontSize="13px">Akta Pendirian, NIB, NPWP, KTP Direktur — PDF, JPG, PNG (Maks. 10MB)</Box>
                                        {renderPdpStatus()}
                                        {isEdit ? (
                                            <Button size="sm" variant="outline" borderColor="#0D1B3E" color="#0D1B3E" gap="6px" fontSize="14px"
                                                minH="44px" disabled={!pdpReady} onClick={() => setKycUpload("akta_pendirian")}>
                                                <LuUpload size={13} /> Unggah Dokumen Legal
                                            </Button>
                                        ) : (
                                            renderPendingUpload("akta_pendirian", "Pilih Akta Pendirian")
                                        )}
                                    </Flex>
                                </Flex>
                        </Flex>
                    </Tabs.Content>
                </Tabs.Root>

                {isEdit && customerId && !fetchLoading && (
                    <Customer360Panel customerId={customerId} />
                )}

                {isEdit && customerId && !fetchLoading && (
                    <CompliancePanel customerId={customerId} isCompany={activeTab !== "individual"} />
                )}

                {isEdit && customerId && (
                    <CustomerPoliciesSection customerId={customerId} />
                )}

                {isEdit && customerId && !fetchLoading && docCustomer && (
                    <ClaimsPanel customer={{ id: docCustomer.id, name: docCustomer.name }} />
                )}

                {isEdit && customerId && !fetchLoading && docCustomer && (
                    <TasksPanel link={{ customer_id: docCustomer.id, label: docCustomer.name }} />
                )}

                {isEdit && customerId && !fetchLoading && docCustomer && (
                    <CustomerMessagesPanel customer={{ id: docCustomer.id, name: docCustomer.name }} />
                )}

                {isEdit && customerId && !fetchLoading && (
                    <DocumentsPanel customer={docCustomer!} refreshKey={docsRefresh} />
                )}
            </Flex>

            <input ref={pendingInputRef} type="file" accept={KYC_FILE_ACCEPT} hidden
                onChange={(e) => { pickPendingDoc(e.target.files?.[0]); e.target.value = "" }} />

            {isEdit && editing && (
                <FormDialog
                    title={`Ubah ${SECTION_TITLE[editing]}`}
                    size="560px"
                    saving={dialogSaving}
                    error={dialogError}
                    closed={dialogSaved}
                    onClose={closeEdit}
                    onSubmit={() => saveSection(editing)}
                >
                    {renderSectionBody(editing)}
                </FormDialog>
            )}

            {docCustomer && (
                <UploadDocumentDialog
                    open={kycUpload !== null}
                    onClose={() => setKycUpload(null)}
                    onUploaded={() => setDocsRefresh((k) => k + 1)}
                    customer={{ id: docCustomer.id, name: docCustomer.name }}
                    defaultType={kycUpload ?? undefined}
                />
            )}
        </Box>
    )
}

export default function CustomerDetailPage() {
    return (
        <Box bg="#F4F6F9">
            <Suspense fallback={
                <Box ml={{ base: 0, md: "250px" }} p={{ base: "16px", md: "32px" }}>
                    <Skeleton h="32px" w="200px" borderRadius="8px" mb="24px" />
                    <Skeleton h="400px" borderRadius="12px" />
                </Box>
            }>
                <CustomerDetailForm />
            </Suspense>
        </Box>
    )
}

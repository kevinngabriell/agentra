"use client"

import { useEffect, useRef, useState } from "react"
import { Box, Button, Dialog, Field, Flex, Input, Portal, Progress, Spinner, Text, Textarea } from "@chakra-ui/react"
import { LuFileText, LuImage, LuUpload, LuX } from "react-icons/lu"
import { SearchSelect } from "@/components/ui/search-select"
import { errorInfo } from "@/lib/api/client"
import type { FormError } from "@/components/ui/form-dialog"
import { ErrorAlert } from "@/components/ui/error-alert"
import { getCustomers, getCustomerDetail, getCustomerPolicies, updateCustomer, type ApiCustomer, type ApiCustomerPolicy } from "@/lib/api/customers"
import {
    DOCUMENT_ACCEPT, DOCUMENT_MAX_BYTES, DOCUMENT_TYPE_LABELS, KYC_DOCUMENT_TYPES, uploadDocument,
    type ApiDocument, type ApiDocumentType,
} from "@/lib/api/documents"
import { fmtFileSize, maskId, fmtMonthYearID } from "@/lib/format"
import { useOpenOnMount } from "@/components/ui/use-open-on-mount"
import { PdpConsentBox } from "./PdpConsentBox"

const LABEL = { fontSize: "13px", color: "#5D6D7E", fontWeight: "medium" } as const
const TYPE_OPTIONS = (Object.entries(DOCUMENT_TYPE_LABELS) as [ApiDocumentType, string][]).map(([value, label]) => ({ value, label }))

export interface UploadDocumentDialogProps {
    open: boolean
    onClose: () => void
    onUploaded: (doc: ApiDocument) => void
    /** Fixed customer — hides the customer picker. */
    customer?: { id: string; name: string }
    /** Fixed policy — hides the customer and policy pickers (the API takes the customer from the policy). */
    policy?: { id: string; number: string }
    /** Fixed claim — the API takes the policy and customer from it. `requirement` is the checklist item being filled. */
    claim?: { id: string; number: string; requirement?: { key: string; label: string } }
    /** Customer id when the picker is hidden (claim or policy context), so KYC consent can still be checked. */
    customerId?: string
    /** Called after the PDP consent was recorded from this dialog, so the caller can refresh its customer data. */
    onConsentRecorded?: () => void
    defaultType?: ApiDocumentType
}

export function UploadDocumentDialog(props: UploadDocumentDialogProps) {
    // Remount on every open so the form always starts clean.
    if (!props.open) return null
    return <UploadDocumentForm {...props} />
}

function UploadDocumentForm({ onClose, onUploaded, onConsentRecorded, customer, customerId, policy, claim, defaultType }: UploadDocumentDialogProps) {
    const [file, setFile]                 = useState<File | null>(null)
    const [dragging, setDragging]         = useState(false)
    const [documentType, setDocumentType] = useState<ApiDocumentType>(defaultType ?? (claim ? "claim" : policy ? "policy" : "other"))
    const [pickedCustomer, setPickedCustomer] = useState<{ id: string; name: string } | null>(customer ?? null)
    const [policyId, setPolicyId]         = useState("")
    const [title, setTitle]               = useState("")
    const [year, setYear]                 = useState("")
    const [notes, setNotes]               = useState("")
    const [saving, setSaving]             = useState(false)
    const [progress, setProgress]         = useState(0)
    const [error, setError]               = useState<FormError | null>(null)
    const [errors, setErrors]             = useState<Record<string, string | undefined>>({})
    const inputRef = useRef<HTMLInputElement>(null)

    // Persetujuan PDP: hanya relevan untuk dokumen KYC, dan dicek terhadap nasabah yang sudah diketahui.
    const consentCustomerId = customer?.id ?? pickedCustomer?.id ?? customerId ?? null
    const [consent, setConsent] = useState<{ customerId: string; recordedAt: string | null } | null>(null)
    const [consentChecked, setConsentChecked] = useState(false)
    useEffect(() => {
        if (!consentCustomerId) return
        let cancelled = false
        getCustomerDetail(consentCustomerId)
            .then((d) => { if (!cancelled) setConsent({ customerId: consentCustomerId, recordedAt: d.pdp_consent_at ?? null }) })
            .catch(() => { /* Tidak dicek di sini; API tetap menolak unggahan tanpa persetujuan. */ })
        return () => { cancelled = true }
    }, [consentCustomerId])
    const consentPending = !!consentCustomerId && consent?.customerId === consentCustomerId && !consent.recordedAt
    const needsConsent = consentPending && KYC_DOCUMENT_TYPES.includes(documentType)

    function pickFile(f: File | undefined) {
        if (!f) return
        if (f.size > DOCUMENT_MAX_BYTES) { setErrors((p) => ({ ...p, file: "File terlalu besar. Maksimal 10MB." })); return }
        setErrors((p) => ({ ...p, file: undefined }))
        setFile(f)
    }

    async function handleSubmit() {
        const next: Record<string, string | undefined> = {}
        if (!file) next.file = "Pilih file yang akan diunggah."
        if (!policy && !claim && !pickedCustomer) next.customer = "Pilih nasabah pemilik dokumen."
        const yearNum = year ? Number(year) : undefined
        if (yearNum !== undefined && (!Number.isInteger(yearNum) || yearNum < 1990 || yearNum > new Date().getFullYear() + 5)) {
            next.year = "Tahun tidak valid."
        }
        if (needsConsent && !consentChecked) next.pdp = "Centang persetujuan PDP nasabah sebelum mengunggah dokumen KYC."
        if (!file || Object.keys(next).length) { setErrors(next); return }
        setErrors({})
        setSaving(true)
        setProgress(0)
        setError(null)
        try {
            // Persetujuan dicatat dulu (sekali per nasabah), baru file diunggah; API menolak KYC tanpa persetujuan.
            if (needsConsent && consentCustomerId) {
                await updateCustomer(consentCustomerId, { pdp_consent: true })
                setConsent({ customerId: consentCustomerId, recordedAt: new Date().toISOString() })
                onConsentRecorded?.()
            }
            const doc = await uploadDocument({
                file,
                onProgress: setProgress,
                document_type: documentType,
                claim_id: claim?.id,
                claim_requirement: claim?.requirement?.key,
                policy_id: claim ? undefined : policy?.id ?? (policyId || undefined),
                customer_id: policy || claim ? undefined : pickedCustomer?.id,
                title: title.trim() || claim?.requirement?.label || undefined,
                notes: notes.trim() || undefined,
                document_year: yearNum,
            })
            onUploaded(doc)
            onClose()
        } catch (err) {
            setError(errorInfo(err, "Gagal mengunggah dokumen"))
        } finally {
            setSaving(false)
            setProgress(0)
        }
    }

    const { open: shown } = useOpenOnMount()

    return (
        <Dialog.Root open={shown} onOpenChange={(d) => { if (!d.open && !saving) onClose() }}>
            <Portal>
            <Dialog.Backdrop bg="rgba(0,0,0,0.25)" zIndex={1500} />
            <Dialog.Positioner zIndex={1501}>
                <Dialog.Content bg="white" borderRadius="12px" maxW="480px" w="92vw" shadow="xl">
                    <Dialog.Header px="24px" pt="24px" pb="0">
                        <Flex flexDir="column" gap="2px">
                            <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Unggah Dokumen</Dialog.Title>
                            {(policy || customer || claim) && (
                                <Text color="#64748B" fontSize="13px">
                                    {claim ? `Klaim ${claim.number}${claim.requirement ? ` · ${claim.requirement.label}` : ""}` : policy ? `Polis ${policy.number}` : customer?.name}
                                </Text>
                            )}
                        </Flex>
                    </Dialog.Header>
                    <Dialog.Body px="24px" py="16px">
                        <Flex flexDir="column" gap="14px">
                            {/* File */}
                            <input ref={inputRef} type="file" accept={DOCUMENT_ACCEPT} hidden
                                onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = "" }} />
                            <Field.Root invalid={!!errors.file} w="100%">
                            {file ? (
                                <Flex align="center" gap="10px" w="100%" px="12px" py="10px" border="1px solid" borderColor="#E2E8F0" borderRadius="8px">
                                    <Box color="#0D1B3E" flexShrink={0}>{file.type.startsWith("image/") ? <LuImage size={20} /> : <LuFileText size={20} />}</Box>
                                    <Flex flexDir="column" minW="0" flex="1">
                                        <Text color="#1C2833" fontSize="14px" fontWeight="medium" truncate>{file.name}</Text>
                                        <Text color="#64748B" fontSize="13px">{fmtFileSize(file.size)}</Text>
                                    </Flex>
                                    <Button size="xs" variant="ghost" color="#64748B" aria-label="Hapus file" disabled={saving} onClick={() => setFile(null)}>
                                        <LuX size={14} />
                                    </Button>
                                </Flex>
                            ) : (
                                <Flex
                                    as="button" flexDir="column" align="center" gap="6px" w="100%" py="22px" px="16px"
                                    border="2px dashed" borderColor={dragging ? "#3B82F6" : "#CBD5E1"} borderRadius="10px"
                                    bg={dragging ? "#EFF6FF" : "#F8FAFC"} cursor="pointer" textAlign="center"
                                    _hover={{ borderColor: "#3B82F6" }}
                                    onClick={() => inputRef.current?.click()}
                                    onDragOver={(e: React.DragEvent) => { e.preventDefault(); setDragging(true) }}
                                    onDragLeave={() => setDragging(false)}
                                    onDrop={(e: React.DragEvent) => { e.preventDefault(); setDragging(false); pickFile(e.dataTransfer.files?.[0]) }}
                                >
                                    <Box color="#0D1B3E"><LuUpload size={22} /></Box>
                                    <Text color="#1C2833" fontSize="14px" fontWeight="semibold">Klik atau seret file ke sini</Text>
                                    <Text color="#64748B" fontSize="13px">Semua jenis file · Maks. 10MB</Text>
                                </Flex>
                            )}
                            {errors.file && <Field.ErrorText fontSize="13px">{errors.file}</Field.ErrorText>}
                            </Field.Root>

                            <Flex flexDir="column" gap="4px">
                                <Text {...LABEL}>Jenis Dokumen <Text as="span" color="#DC2626">*</Text></Text>
                                <SearchSelect value={documentType} onChange={(v) => v && setDocumentType(v as ApiDocumentType)}
                                    options={TYPE_OPTIONS} ariaLabel="Jenis dokumen" />
                            </Flex>

                            {needsConsent && (
                                <Flex flexDir="column" gap="4px">
                                    <PdpConsentBox checked={consentChecked}
                                        onChange={(v) => { setConsentChecked(v); if (errors.pdp) setErrors((p) => ({ ...p, pdp: undefined })) }} />
                                    {errors.pdp && <Field.ErrorText fontSize="13px">{errors.pdp}</Field.ErrorText>}
                                </Flex>
                            )}

                            {!policy && !customer && !claim && (
                                <Field.Root required invalid={!!errors.customer} gap="4px">
                                    <Text {...LABEL}>Nasabah <Text as="span" color="#DC2626">*</Text></Text>
                                    <CustomerPicker value={pickedCustomer}
                                        onChange={(c) => { setPickedCustomer(c); setPolicyId(""); if (errors.customer) setErrors((p) => ({ ...p, customer: undefined })) }}
                                        disabled={saving} />
                                    {errors.customer && <Field.ErrorText fontSize="13px">{errors.customer}</Field.ErrorText>}
                                </Field.Root>
                            )}

                            {!policy && !claim && pickedCustomer && (
                                <Flex flexDir="column" gap="4px">
                                    <Text {...LABEL}>Polis (opsional)</Text>
                                    <PolicyPicker customerId={pickedCustomer.id} value={policyId} onChange={setPolicyId} disabled={saving} />
                                </Flex>
                            )}

                            <Flex gap="12px">
                                <Flex flexDir="column" gap="4px" flex="2">
                                    <Text {...LABEL}>Judul (opsional)</Text>
                                    <Input fontSize="14px" borderColor="#E2E8F0" borderRadius="8px" placeholder={claim?.requirement?.label ?? "Contoh: KTP Direktur"}
                                        maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
                                </Flex>
                                <Field.Root flex="1" invalid={!!errors.year} gap="4px">
                                    <Text {...LABEL}>Tahun</Text>
                                    <Input fontSize="14px" borderColor="#E2E8F0" borderRadius="8px" placeholder="Otomatis"
                                        inputMode="numeric" maxLength={4} value={year}
                                        onChange={(e) => { setYear(e.target.value.replace(/\D/g, "")); if (errors.year) setErrors((p) => ({ ...p, year: undefined })) }} />
                                    {errors.year && <Field.ErrorText fontSize="13px">{errors.year}</Field.ErrorText>}
                                </Field.Root>
                            </Flex>

                            <Flex flexDir="column" gap="4px">
                                <Text {...LABEL}>Catatan (opsional)</Text>
                                <Textarea fontSize="14px" borderColor="#E2E8F0" borderRadius="8px" rows={2}
                                    value={notes} onChange={(e) => setNotes(e.target.value)} />
                            </Flex>

                            {saving && (
                                <Progress.Root value={progress} max={100} size="sm" w="100%" aria-label="Progres unggah">
                                    <Flex justify="space-between" align="center" mb="6px">
                                        <Text color="#64748B" fontSize="13px">Mengunggah file</Text>
                                        <Text color="#1C2833" fontSize="13px" fontWeight="medium">{progress}%</Text>
                                    </Flex>
                                    <Progress.Track borderRadius="full" bg="#E2E8F0">
                                        <Progress.Range bg="#0D1B3E" />
                                    </Progress.Track>
                                </Progress.Root>
                            )}
                            {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
                        </Flex>
                    </Dialog.Body>
                    <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
                        <Button flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151" fontSize="15px" borderRadius="8px"
                            _hover={{ bg: "#F1F5F9" }} disabled={saving} onClick={onClose}>
                            Batal
                        </Button>
                        <Button flex="1" bg="#0D1B3E" color="white" fontSize="15px" borderRadius="8px" _hover={{ bg: "#1A2F5C" }}
                            loading={saving} loadingText="Mengunggah..." onClick={handleSubmit}>
                            Unggah
                        </Button>
                    </Dialog.Footer>
                </Dialog.Content>
            </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    )
}

// Server-side search: the customers endpoint pages at 15 rows, so the list can't be loaded up front.
export function CustomerPicker({ value, onChange, disabled }: {
    value: { id: string; name: string } | null
    onChange: (c: { id: string; name: string } | null) => void
    disabled?: boolean
}) {
    const [query, setQuery]     = useState("")
    const [results, setResults] = useState<{ q: string; customers: ApiCustomer[] } | null>(null)

    useEffect(() => {
        const q = query.trim()
        if (q.length < 2) return
        const controller = new AbortController()
        const t = setTimeout(() => {
            getCustomers({ params: q, limit: 10, signal: controller.signal })
                .then((res) => setResults({ q, customers: res.data ?? [] }))
                .catch(() => { if (!controller.signal.aborted) setResults({ q, customers: [] }) })
        }, 300)
        return () => { clearTimeout(t); controller.abort() }
    }, [query])

    if (value) {
        return (
            <Flex align="center" justify="space-between" px="12px" h="40px" border="1px solid" borderColor="#E2E8F0" borderRadius="8px">
                <Text color="#1C2833" fontSize="14px" truncate>{value.name}</Text>
                <Button size="xs" variant="ghost" color="#64748B" aria-label="Ganti nasabah" disabled={disabled} onClick={() => onChange(null)}>
                    <LuX size={14} />
                </Button>
            </Flex>
        )
    }

    const q = query.trim()
    const searching = q.length >= 2 && results?.q !== q
    const list = q.length >= 2 && results?.q === q ? results.customers : []

    return (
        <Box position="relative">
            <Input fontSize="14px" borderColor="#E2E8F0" borderRadius="8px" placeholder="Ketik nama, NIK, atau NPWP..."
                aria-label="Cari nasabah" value={query} disabled={disabled} onChange={(e) => setQuery(e.target.value)} />
            {q.length >= 2 && (
                <Box mt="4px" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" maxH="200px" overflowY="auto" bg="white">
                    {searching && <Flex justify="center" py="10px"><Spinner size="xs" color="#64748B" /></Flex>}
                    {!searching && list.length === 0 && <Text color="#64748B" fontSize="13px" px="12px" py="10px">Nasabah tidak ditemukan</Text>}
                    {list.map((c) => (
                        <Box key={c.customer_id} as="button" w="100%" textAlign="left" px="12px" py="8px" _hover={{ bg: "#F1F5F9" }}
                            onClick={() => onChange({ id: c.customer_id, name: c.display_name })}>
                            <Text color="#1C2833" fontSize="14px">{c.display_name}</Text>
                            <Text color="#64748B" fontSize="13px">
                                {c.customer_type === "company" ? "Perusahaan" : "Perorangan"}
                                {c.nik ? ` · ${maskId(c.nik)}` : c.npwp_company ? ` · ${maskId(c.npwp_company)}` : ""}
                            </Text>
                        </Box>
                    ))}
                </Box>
            )}
        </Box>
    )
}

function PolicyPicker({ customerId, value, onChange, disabled }: {
    customerId: string
    value: string
    onChange: (v: string) => void
    disabled?: boolean
}) {
    const [loaded, setLoaded] = useState<{ customerId: string; policies: ApiCustomerPolicy[] } | null>(null)

    useEffect(() => {
        let cancelled = false
        getCustomerPolicies(customerId, { limit: 15 })
            .then((res) => { if (!cancelled) setLoaded({ customerId, policies: res.data ?? [] }) })
            .catch(() => { if (!cancelled) setLoaded({ customerId, policies: [] }) })
        return () => { cancelled = true }
    }, [customerId])

    const loading = loaded?.customerId !== customerId
    const options = [
        { value: "", label: "Tanpa polis (dokumen nasabah)" },
        ...(loaded?.policies ?? []).map((p) => ({
            value: p.policy_id,
            label: `${p.policy_number}${p.insurer_short_name ? ` · ${p.insurer_short_name}` : ""} · s/d ${fmtMonthYearID(p.coverage_end)}`,
        })),
    ]

    return <SearchSelect value={value} onChange={onChange} options={options} loading={loading} disabled={disabled} ariaLabel="Polis" />
}

"use client"

import { useEffect, useState } from "react"
import { Button, Dialog, Field, Flex, Input, Portal, Text, Textarea } from "@chakra-ui/react"
import { SearchSelect } from "@/components/ui/search-select"
import { CustomerPicker } from "@/components/policy-change/CustomerPicker"
import { errorInfo } from "@/lib/api/client"
import type { FormError } from "@/components/ui/form-dialog"
import { ErrorAlert } from "@/components/ui/error-alert"
import { CAUSE_SUGGESTIONS_BY_GROUP, claimProductGroup, createClaim, getDeductiblePreview, type ApiClaim, type DeductiblePreview } from "@/lib/api/claims"
import { getCustomerPolicies, type ApiCustomerPolicy } from "@/lib/api/customers"
import { COVERAGE_TYPE_LABELS, getCoverages, getPolicyDetail, type ApiCoverageItem, type ApiCoverageType } from "@/lib/api/policies"
import { useProductCatalog } from "@/lib/hooks/useProductCatalog"
import { fmtIDR, localISODate, fmtMonthYearID } from "@/lib/format"
import { CLAIM_INPUT, CLAIM_LABEL, MoneyInput, Required } from "./fields"
import { useOpenOnMount } from "@/components/ui/use-open-on-mount"

const OTHER_CAUSE = "__other__"

export interface RegisterClaimDialogProps {
    open: boolean
    onClose: () => void
    onRegistered: (claim: ApiClaim) => void
    /** Fixed policy — hides the customer and policy pickers. */
    policy?: { id: string; number: string; coverage_start: string; coverage_end: string }
    /** Fixed customer — hides the customer picker. */
    customer?: { id: string; name: string }
}

export function RegisterClaimDialog(props: RegisterClaimDialogProps) {
    // Remount on every open so the form always starts clean.
    if (!props.open) return null
    return <RegisterClaimForm {...props} />
}

function RegisterClaimForm({ onClose, onRegistered, policy, customer }: RegisterClaimDialogProps) {
    const today = localISODate()
    const [pickedCustomer, setPickedCustomer] = useState<{ id: string; name: string } | null>(customer ?? null)
    const [policyId, setPolicyId]   = useState("")
    const [policies, setPolicies]   = useState<{ customerId: string; list: ApiCustomerPolicy[] } | null>(null)
    const [dateOfLoss, setDateOfLoss] = useState("")
    const [reportedDate, setReportedDate] = useState(today)
    const [cause, setCause]         = useState("")
    // "Lainnya" shows a text box for a cause that is not in the list.
    const [otherCause, setOtherCause] = useState(false)
    const [location, setLocation]   = useState("")
    const [description, setDescription] = useState("")
    const [estimated, setEstimated] = useState("")
    const [deductible, setDeductible] = useState("")
    const [insurerRef, setInsurerRef] = useState("")
    // [v2.1.0] Affected item, total loss, value at risk; deductible left blank comes from the policy terms.
    const [coverageId, setCoverageId] = useState("")
    const [claimType, setClaimType] = useState<"partial" | "total_loss">("partial")
    const [valueAtRisk, setValueAtRisk] = useState("")
    const [polInfo, setPolInfo] = useState<{ id: string; product_type: string; items: ApiCoverageItem[] } | null>(null)
    const [dedPreview, setDedPreview] = useState<DeductiblePreview | null>(null)
    const { typeInfoOf } = useProductCatalog()
    const [saving, setSaving]       = useState(false)
    const [error, setError]         = useState<FormError | null>(null)
    const [errors, setErrors]       = useState<Record<string, string | undefined>>({})

    const customerId = pickedCustomer?.id
    useEffect(() => {
        if (policy || !customerId) return
        let cancelled = false
        getCustomerPolicies(customerId, { limit: 50 })
            .then((res) => { if (!cancelled) setPolicies({ customerId, list: res.data ?? [] }) })
            .catch(() => { if (!cancelled) setPolicies({ customerId, list: [] }) })
        return () => { cancelled = true }
    }, [policy, customerId])

    const policiesLoading = !policy && !!customerId && policies?.customerId !== customerId
    const chosen = policy
        ? { policy_id: policy.id, coverage_start: policy.coverage_start, coverage_end: policy.coverage_end }
        : policies?.customerId === customerId ? policies?.list.find((p) => p.policy_id === policyId) : undefined
    const maxLoss = chosen && chosen.coverage_end < today ? chosen.coverage_end : today
    const chosenId = chosen?.policy_id ?? ""

    useEffect(() => {
        if (!chosenId) return
        let cancelled = false
        Promise.all([getPolicyDetail(chosenId), getCoverages(chosenId).catch(() => ({ items: [] as ApiCoverageItem[] }))])
            .then(([p, c]) => { if (!cancelled) { setPolInfo({ id: chosenId, product_type: p.product_type, items: c.items ?? [] }); setCoverageId("") } })
            .catch(() => {})
        return () => { cancelled = true }
    }, [chosenId])

    useEffect(() => {
        if (!chosenId) return
        const t = setTimeout(() => {
            getDeductiblePreview(chosenId, coverageId || null, Number(estimated || 0)).then(setDedPreview).catch(() => setDedPreview(null))
        }, 300)
        return () => clearTimeout(t)
    }, [chosenId, coverageId, estimated])

    const info = polInfo?.id === chosenId ? polInfo : null
    const group = info ? ((typeInfoOf(info.product_type)?.risk_group ?? claimProductGroup(info.product_type)) as keyof typeof CAUSE_SUGGESTIONS_BY_GROUP) : "default"
    const causeSuggestions = CAUSE_SUGGESTIONS_BY_GROUP[group] ?? CAUSE_SUGGESTIONS_BY_GROUP.default

    const policyOptions = (policies?.customerId === customerId ? policies?.list ?? [] : []).map((p) => ({
        value: p.policy_id,
        disabled: p.renewal_status === "cancelled",
        label: `${p.policy_number}${p.insurer_short_name ? ` · ${p.insurer_short_name}` : ""} · ${fmtMonthYearID(p.coverage_start)} – ${fmtMonthYearID(p.coverage_end)}${p.renewal_status === "cancelled" ? " (dibatalkan)" : ""}`,
    }))

    const clearErr = (key: string) => setErrors((p) => (p[key] ? { ...p, [key]: undefined } : p))

    async function handleSubmit() {
        const next: Record<string, string | undefined> = {}
        if (!chosen) next.policy = "Pilih polis yang diklaim."
        if (!dateOfLoss) next.date = "Tanggal kejadian wajib diisi."
        else if (chosen && (dateOfLoss < chosen.coverage_start || dateOfLoss > chosen.coverage_end)) {
            next.date = `Tanggal kejadian harus dalam masa pertanggungan (${chosen.coverage_start} s/d ${chosen.coverage_end}).`
        } else if (dateOfLoss > today) next.date = "Tanggal kejadian tidak boleh di masa depan."
        if (!cause.trim()) next.cause = "Penyebab kerugian wajib diisi."
        if (dateOfLoss && reportedDate < dateOfLoss) next.reported = "Tanggal lapor tidak boleh sebelum tanggal kejadian."
        if (Object.keys(next).length || !chosen) { setErrors(next); return }
        setErrors({})
        setSaving(true)
        setError(null)
        try {
            const claim = await createClaim({
                policy_id: chosen.policy_id,
                date_of_loss: dateOfLoss,
                reported_date: reportedDate,
                cause: cause.trim(),
                loss_location: location.trim() || undefined,
                description: description.trim() || undefined,
                estimated_loss: estimated ? Number(estimated) : 0,
                // Blank = take it from the policy's deductible terms (worked out by the API for this loss).
                ...(deductible ? { deductible: Number(deductible) } : {}),
                insurer_claim_number: insurerRef.trim() || undefined,
                ...(coverageId ? { coverage_id: coverageId } : {}),
                claim_type: claimType,
                ...(valueAtRisk ? { value_at_risk: Number(valueAtRisk) } : {}),
            })
            onRegistered(claim)
            onClose()
        } catch (err) {
            setError(errorInfo(err, "Gagal mendaftarkan klaim"))
        } finally {
            setSaving(false)
        }
    }

    const { open: shown } = useOpenOnMount()

    return (
        <Dialog.Root open={shown} scrollBehavior="inside" onOpenChange={(d) => { if (!d.open && !saving) onClose() }}>
            <Portal>
            <Dialog.Backdrop bg="rgba(0,0,0,0.25)" zIndex={1500} />
            <Dialog.Positioner zIndex={1501}>
                <Dialog.Content bg="white" borderRadius="12px" maxW="520px" w="92vw" shadow="xl">
                    <Dialog.Header px="24px" pt="24px" pb="0">
                        <Flex flexDir="column" gap="2px">
                            <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Daftarkan Klaim</Dialog.Title>
                            {(policy || customer) && (
                                <Text color="#64748B" fontSize="13px">{policy ? `Polis ${policy.number}` : customer?.name}</Text>
                            )}
                        </Flex>
                    </Dialog.Header>
                    <Dialog.Body px="24px" py="16px">
                        <Flex flexDir="column" gap="14px">
                            {!policy && !customer && (
                                <Field.Root required invalid={!!errors.policy && !pickedCustomer} w="100%" gap="4px">
                                    <Text {...CLAIM_LABEL}>Nasabah <Required /></Text>
                                    <CustomerPicker value={pickedCustomer?.id ?? ""} selectedName={pickedCustomer?.name ?? ""} hasPolicy
                                        onChange={(c) => { setPickedCustomer({ id: c.customer_id, name: c.display_name }); setPolicyId(""); clearErr("policy") }} />
                                    {errors.policy && !pickedCustomer && <Field.ErrorText fontSize="13px">{errors.policy}</Field.ErrorText>}
                                </Field.Root>
                            )}

                            {!policy && pickedCustomer && (
                                <Field.Root required invalid={!!errors.policy} w="100%" gap="4px">
                                    <Text {...CLAIM_LABEL}>Polis <Required /></Text>
                                    <SearchSelect value={policyId} onChange={(v) => { setPolicyId(v); clearErr("policy") }} options={policyOptions} loading={policiesLoading}
                                        disabled={saving} placeholder="Pilih polis" ariaLabel="Polis" />
                                    {errors.policy
                                        ? <Field.ErrorText fontSize="13px">{errors.policy}</Field.ErrorText>
                                        : !policiesLoading && policyOptions.length === 0 && (
                                            <Text color="#64748B" fontSize="13px">Nasabah ini belum memiliki polis.</Text>
                                        )}
                                </Field.Root>
                            )}

                            <Flex gap="12px" flexWrap="wrap">
                                <Field.Root required invalid={!!errors.date} flex="1" minW="160px" gap="4px">
                                    <Text {...CLAIM_LABEL}>Tanggal Kejadian <Required /></Text>
                                    <Input {...CLAIM_INPUT} type="date" aria-label="Tanggal kejadian" value={dateOfLoss}
                                        min={chosen?.coverage_start} max={maxLoss} onChange={(e) => { setDateOfLoss(e.target.value); clearErr("date") }} />
                                    {errors.date && <Field.ErrorText fontSize="13px">{errors.date}</Field.ErrorText>}
                                </Field.Root>
                                <Field.Root invalid={!!errors.reported} flex="1" minW="160px" gap="4px">
                                    <Text {...CLAIM_LABEL}>Tanggal Lapor</Text>
                                    <Input {...CLAIM_INPUT} type="date" aria-label="Tanggal lapor" value={reportedDate}
                                        min={dateOfLoss || undefined} max={today} onChange={(e) => { setReportedDate(e.target.value); clearErr("reported") }} />
                                    {errors.reported && <Field.ErrorText fontSize="13px">{errors.reported}</Field.ErrorText>}
                                </Field.Root>
                            </Flex>
                            {chosen && (
                                <Text color="#64748B" fontSize="13px" mt="-8px">
                                    Masa pertanggungan: {chosen.coverage_start} s/d {chosen.coverage_end}
                                </Text>
                            )}

                            <Field.Root required invalid={!!errors.cause} gap="4px">
                                <Text {...CLAIM_LABEL}>Penyebab Kerugian <Required /></Text>
                                <SearchSelect
                                    value={otherCause ? OTHER_CAUSE : causeSuggestions.includes(cause) ? cause : ""}
                                    onChange={(v) => {
                                        clearErr("cause")
                                        if (v === OTHER_CAUSE) { setOtherCause(true); setCause("") }
                                        else { setOtherCause(false); setCause(v) }
                                    }}
                                    placeholder="Pilih penyebab"
                                    options={[...causeSuggestions.map((c) => ({ value: c, label: c })), { value: OTHER_CAUSE, label: "Lainnya (tulis sendiri)" }]}
                                />
                                {otherCause && (
                                    <Input {...CLAIM_INPUT} placeholder="Tulis penyebab kerugian" maxLength={200} aria-label="Penyebab kerugian"
                                        value={cause} onChange={(e) => { setCause(e.target.value); clearErr("cause") }} />
                                )}
                                {errors.cause && <Field.ErrorText fontSize="13px">{errors.cause}</Field.ErrorText>}
                            </Field.Root>

                            {info && info.items.length > 1 && (
                                <Flex flexDir="column" gap="4px">
                                    <Text {...CLAIM_LABEL}>Item / kendaraan / lokasi yang terdampak</Text>
                                    <SearchSelect value={coverageId} onChange={setCoverageId} clearable placeholder="Seluruh polis"
                                        options={info.items.map((c) => ({ value: c.coverage_id, label: `${COVERAGE_TYPE_LABELS[c.coverage_type as ApiCoverageType] ?? c.coverage_type}${c.coverage_label ? ` · ${c.coverage_label}` : ""} · ${fmtIDR(c.sum_insured)}` }))} />
                                </Flex>
                            )}

                            {group === "motor" && (
                                <Flex flexDir="column" gap="4px">
                                    <Text {...CLAIM_LABEL}>Jenis kerugian</Text>
                                    <SearchSelect value={claimType} onChange={(v) => setClaimType(v as "partial" | "total_loss")}
                                        options={[{ value: "partial", label: "Kerusakan sebagian (perbaikan bengkel)" }, { value: "total_loss", label: "Total loss / hilang" }]} />
                                </Flex>
                            )}

                            <Flex flexDir="column" gap="4px">
                                <Text {...CLAIM_LABEL}>Lokasi Kejadian</Text>
                                <Textarea {...CLAIM_INPUT} h="auto" minH="88px" rows={3} maxLength={300} placeholder="Contoh: Jl. Sudirman No. 12, Jakarta Selatan" value={location} onChange={(e) => setLocation(e.target.value)} />
                            </Flex>

                            <Flex flexDir="column" gap="4px">
                                <Text {...CLAIM_LABEL}>Kronologi Kejadian</Text>
                                <Textarea {...CLAIM_INPUT} h="auto" minH="140px" rows={6} maxLength={5000} placeholder="Ceritakan apa yang terjadi, kapan, dan bagaimana kerugian timbul" value={description} onChange={(e) => setDescription(e.target.value)} />
                            </Flex>

                            <Flex gap="12px" flexWrap="wrap">
                                <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                                    <Flex minH="40px" align="flex-end"><Text {...CLAIM_LABEL}>Estimasi Kerugian (Rp)</Text></Flex>
                                    <MoneyInput value={estimated} onChange={setEstimated} aria-label="Estimasi kerugian" />
                                </Flex>
                                <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                                    <Flex minH="40px" align="flex-end"><Text {...CLAIM_LABEL}>Risiko Sendiri / Deductible (Rp)</Text></Flex>
                                    <MoneyInput value={deductible} onChange={setDeductible} aria-label="Risiko sendiri" placeholder="Otomatis dari polis" />
                                    {!deductible && dedPreview && (
                                        <Text color="#64748B" fontSize="13px">
                                            {dedPreview.deductible > 0 ? `Dari ketentuan polis: ${fmtIDR(dedPreview.deductible)}` : "Polis tidak mencatat risiko sendiri"}
                                        </Text>
                                    )}
                                </Flex>
                            </Flex>

                            {group === "fire" && (
                                <Flex flexDir="column" gap="4px">
                                    <Text {...CLAIM_LABEL}>Nilai sebenarnya objek saat kejadian (Rp)</Text>
                                    <MoneyInput value={valueAtRisk} onChange={setValueAtRisk} aria-label="Nilai sebenarnya" />
                                    <Text color="#64748B" fontSize="13px">
                                        Bila lebih besar dari nilai pertanggungan{dedPreview ? ` (${fmtIDR(dedPreview.sum_insured)})` : ""}, ganti rugi dipotong proporsional (klausula average).
                                    </Text>
                                </Flex>
                            )}

                            <Flex flexDir="column" gap="4px">
                                <Text {...CLAIM_LABEL}>No. Klaim dari Asuransi (jika sudah ada)</Text>
                                <Input {...CLAIM_INPUT} maxLength={100} value={insurerRef} onChange={(e) => setInsurerRef(e.target.value)} />
                            </Flex>

                            {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
                        </Flex>
                    </Dialog.Body>
                    <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
                        <Button flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151" fontSize="15px" borderRadius="8px"
                            _hover={{ bg: "#F1F5F9" }} disabled={saving} onClick={onClose}>
                            Batal
                        </Button>
                        <Button flex="1" bg="#0D1B3E" color="white" fontSize="15px" borderRadius="8px" _hover={{ bg: "#1A2F5C" }}
                            loading={saving} loadingText="Menyimpan..." onClick={handleSubmit}>
                            Daftarkan
                        </Button>
                    </Dialog.Footer>
                </Dialog.Content>
            </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    )
}


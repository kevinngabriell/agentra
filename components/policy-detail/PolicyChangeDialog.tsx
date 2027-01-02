"use client"

import { useState, type ChangeEvent } from "react"
import { Box, Button, Dialog, Flex, Input, Portal, Text } from "@chakra-ui/react"
import { CustomerPicker } from "@/components/policy-change/CustomerPicker"
import { SearchSelect } from "@/components/ui/search-select"
import { useOpenOnMount } from "@/components/ui/use-open-on-mount"
import { errorInfo, errorStatus } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import { directUpdatePolicy, updatePolicy, type ApiCoverageItem, type ApiPolicyDetail } from "@/lib/api/policies"
import { CALC_METHOD_LABELS, changeFields, newChange, validateChange, type ChangeKind, type EndorsementCalcMethod } from "@/lib/api/policy-change"
import { groupDigits } from "@/lib/format"
import { CoverageDraftEditor } from "./CoverageDraftEditor"
import { draftOps, draftTotals, toDraft, type DraftItem } from "./draft"
import { INPUT, Labeled, SectionTitle, errBorder } from "./fields"
import { RiskLocationCascadeFields } from "./RiskLocationCascadeFields"

// Rate stored as a fraction (0.025) → percent string for the form ("2.5"), without float noise.
function pctString(fraction: number | null | undefined): string {
    return String(Math.round((fraction ?? 0) * 100 * 1e6) / 1e6)
}

// An emptied money field means 0 (e.g. removing a discount). `Number(x) || undefined` would keep the old value.
function moneyField(raw: string): number {
    return Number(raw) || 0
}

function initialForm(p: ApiPolicyDetail) {
    return {
        policy_number: p.policy_number,
        sum_insured: String(p.sum_insured),
        premium_amount: String(p.premium_amount),
        materai_amount: String(p.materai_amount ?? 0),
        biaya_polis: String(p.biaya_polis ?? 0),
        diskon: String(p.diskon ?? 0),
        commission_rate: String(p.commission_rate),
        commission_tax_rate: pctString(p.commission_tax_rate),
        coverage_end: p.coverage_end,
        object_insured: p.object_insured ?? "",
        insured_name: p.insured_name ?? "",
        coverage_notes: p.coverage_notes ?? "",
        notes: "",
        construction_class: p.construction_class ?? "",
        risk_address: p.risk_address ?? "",
        risk_village: p.risk_village ?? "",
        risk_district: p.risk_district ?? "",
        risk_city: p.risk_city ?? "",
        risk_province: p.risk_province ?? "",
        risk_postal_code: p.risk_postal_code ?? "",
        risk_latitude: p.risk_latitude != null ? String(p.risk_latitude) : "",
        risk_longitude: p.risk_longitude != null ? String(p.risk_longitude) : "",
    }
}

type Form = ReturnType<typeof initialForm>

/**
 * "Endosemen Data Polis" (the insurer changed the contract) and "Koreksi Data Polis" (the agent fixes an
 * input mistake). Fields and item changes are saved in one request, so "Batal" discards all of them.
 * Render conditionally; it initialises from the policy when mounted.
 */
export function PolicyChangeDialog({ kind, policy, coverages, coverageLoading, isFire, constructionClassOptions, onClose, onSaved }: {
    kind: ChangeKind
    policy: ApiPolicyDetail
    coverages: ApiCoverageItem[]
    coverageLoading: boolean
    /** Construction class and risk location apply to this product. */
    isFire: boolean
    constructionClassOptions: { value: string; label: string }[]
    onClose: () => void
    onSaved: () => Promise<void> | void
}) {
    const correction = kind === "correction"
    const { open, close } = useOpenOnMount()
    const [form, setForm] = useState<Form>(() => initialForm(policy))
    const [change, setChange] = useState(() => ({ ...newChange(kind), calc_method: "pro_rata" as EndorsementCalcMethod }))
    const [customer, setCustomer] = useState<{ customer_id: string; display_name: string } | null>(null)
    // Untouched until the first item edit, so items that finish loading after the dialog opened still show.
    const [draft, setDraft] = useState<DraftItem[] | null>(null)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<FormError | null>(null)
    // Client-side validation messages, shown under their fields (not in the error box).
    const [fieldErr, setFieldErr] = useState<Partial<Record<"policy_number" | "risk_postal_code" | "risk_latitude" | "risk_longitude" | "reason", string>>>({})

    const items = draft ?? coverages.map(toDraft)
    const ops = draftOps(items)
    // With coverage items, Uang Pertanggungan and Premi are derived from them.
    const derived = coverages.length > 0 || items.length > 0
    const totals = derived ? draftTotals(items) : null

    const set = (patch: Partial<Form>) => {
        setForm((f) => ({ ...f, ...patch }))
        setFieldErr((e) => ({ ...e, ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])) }))
    }
    const text = (key: keyof Form) => ({ value: form[key], onChange: (e: ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value }) })
    const money = (key: keyof Form) => ({
        inputMode: "numeric" as const,
        value: groupDigits(form[key]),
        onChange: (e: ChangeEvent<HTMLInputElement>) => set({ [key]: e.target.value.replace(/\D/g, "") }),
    })

    const dismiss = () => { if (!saving) close() }

    async function submit() {
        const policyNumber = form.policy_number.trim()
        const errs: typeof fieldErr = {}
        if (correction && !policyNumber) errs.policy_number = "Nomor polis tidak boleh kosong"
        if (form.risk_postal_code && !/^\d{5}$/.test(form.risk_postal_code)) errs.risk_postal_code = "Kode pos lokasi risiko harus 5 digit angka"
        if (Boolean(form.risk_latitude) !== Boolean(form.risk_longitude)) {
            errs.risk_latitude = "Latitude dan longitude lokasi risiko harus diisi bersamaan"
            errs.risk_longitude = errs.risk_latitude
        }
        const changeProblem = validateChange(change)
        if (changeProblem) errs.reason = changeProblem
        if (Object.keys(errs).length > 0) { setFieldErr(errs); return }
        setFieldErr({})

        const data = {
            // Only sent when it changed: the backend never re-derives commission_rate from a new prefix.
            ...(correction && policyNumber !== policy.policy_number ? { policy_number: policyNumber } : {}),
            ...(correction && customer && customer.customer_id !== policy.customer_id ? { customer_id: customer.customer_id } : {}),
            ...(derived ? {} : { sum_insured: Number(form.sum_insured), premium_amount: Number(form.premium_amount) }),
            materai_amount: moneyField(form.materai_amount),
            biaya_polis: moneyField(form.biaya_polis),
            diskon: moneyField(form.diskon),
            commission_rate: Number(form.commission_rate),
            // Always sent: 0% (e.g. an SKB exemption) must overwrite the old rate (FF-04).
            commission_tax_rate: (parseFloat(form.commission_tax_rate) || 0) / 100,
            construction_class: isFire ? (form.construction_class as "I" | "II" | "III" | null) || null : null,
            coverage_end: form.coverage_end,
            object_insured: form.object_insured || undefined,
            insured_name: form.insured_name || null,
            coverage_notes: form.coverage_notes || undefined,
            risk_address: form.risk_address || null,
            risk_village: form.risk_village || null,
            risk_district: form.risk_district || null,
            risk_city: form.risk_city || null,
            risk_province: form.risk_province || null,
            risk_postal_code: form.risk_postal_code || null,
            risk_latitude: form.risk_latitude ? Number(form.risk_latitude) : null,
            risk_longitude: form.risk_longitude ? Number(form.risk_longitude) : null,
            notes: form.notes || undefined,
            ...(ops.length > 0 ? { coverage_ops: ops } : {}),
        }

        setSaving(true)
        setError(null)
        try {
            await (correction ? directUpdatePolicy : updatePolicy)(policy.policy_id, data, changeFields(change))
            await onSaved()
            close()
        } catch (err: unknown) {
            setError(
                correction && errorStatus(err) === 409
                    ? { ...errorInfo(err, ""), message: "Nomor polis sudah digunakan polis lain di perusahaan ini" }
                    : errorInfo(err, correction ? "Gagal menyimpan koreksi" : "Gagal menyimpan endosemen"),
            )
        } finally {
            setSaving(false)
        }
    }

    return (
        <Dialog.Root open={open} lazyMount unmountOnExit onOpenChange={(d) => { if (!d.open) dismiss() }} onExitComplete={onClose}>
            <Portal>
            <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
            <Dialog.Positioner>
                <Dialog.Content bg="white" borderRadius="12px" maxW={correction ? "680px" : "800px"} w="95vw" shadow="xl">
                    <Dialog.Header px="24px" pt="24px" pb="0" borderBottom="1px solid" borderColor="#E2E8F0">
                        <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold" pb="16px">
                            {correction ? "Koreksi Data Polis" : "Endosemen Data Polis"}
                        </Dialog.Title>
                    </Dialog.Header>

                    <Dialog.Body px="24px" py="20px" maxH="68vh" overflowY="auto">
                        <Flex flexDir="column" gap="20px">
                            {correction && (
                                <>
                                    <Box bg="#EFF6FF" border="1px solid" borderColor="#BFDBFE" borderRadius="8px" px="14px" py="10px">
                                        <Text fontSize="13px" color="#1D4ED8" fontWeight="semibold" mb="2px">Koreksi tanpa endosemen</Text>
                                        <Text fontSize="13px" color="#1D4ED8" lineHeight="1.6">
                                            Perubahan ini dicatat sebagai <Text as="span" fontWeight="bold">koreksi</Text> beserta alasannya, bukan endosemen.
                                            Gunakan hanya untuk memperbaiki kesalahan input. Uang pertanggungan dan premi mengikuti item pertanggungan.
                                            Nasabah dan nilai uang tidak bisa dikoreksi setelah premi dibayar, ada klaim, atau polis diperpanjang. Gunakan endosemen.
                                        </Text>
                                    </Box>
                                    <Box>
                                        <SectionTitle>Nomor Polis</SectionTitle>
                                        <Input {...INPUT} {...errBorder(fieldErr.policy_number)} aria-label="Nomor Polis" {...text("policy_number")} />
                                        {fieldErr.policy_number && <Text fontSize="13px" color="#DC2626" mt="6px">{fieldErr.policy_number}</Text>}
                                        <Text fontSize="13px" color="#64748B" mt="6px" lineHeight="1.5">
                                            Harus unik per perusahaan. Mengubah nomor polis tidak menghitung ulang rate komisi
                                            — ubah rate di bawah bila prefiks baru memerlukannya.
                                        </Text>
                                    </Box>
                                    <Box>
                                        <SectionTitle>Nasabah</SectionTitle>
                                        <CustomerPicker
                                            value={customer?.customer_id ?? policy.customer_id}
                                            selectedName={customer?.display_name ?? policy.customer?.display_name ?? policy.customer_name}
                                            onChange={setCustomer}
                                        />
                                        <Text fontSize="13px" color="#64748B" mt="6px" lineHeight="1.5">
                                            Ganti hanya bila salah memilih nasabah saat membuat polis. Dokumen polis ikut dipindahkan ke nasabah baru.
                                        </Text>
                                    </Box>
                                </>
                            )}

                            <CoverageDraftEditor items={items} loading={coverageLoading} onChange={setDraft} />

                            <Box h="1px" bg="#E2E8F0" />

                            <Box>
                                <SectionTitle>Nilai & Periode</SectionTitle>
                                <Flex flexDir="column" gap="10px">
                                    <Flex gap="12px">
                                        <Labeled label="Uang Pertanggungan (IDR)" flex="1">
                                            <Input {...INPUT} aria-label="Uang Pertanggungan" {...money("sum_insured")} disabled={derived}
                                                {...(totals ? { value: groupDigits(String(totals.sum_insured)) } : {})} />
                                        </Labeled>
                                        <Labeled label="Premi (IDR)" flex="1">
                                            <Input {...INPUT} aria-label="Premi" {...money("premium_amount")} disabled={derived}
                                                {...(totals ? { value: groupDigits(String(totals.premium)) } : {})} />
                                        </Labeled>
                                    </Flex>
                                    <Flex gap="12px">
                                        <Labeled label="Materai (IDR)" flex="1">
                                            <Input {...INPUT} aria-label="Materai" {...money("materai_amount")} />
                                        </Labeled>
                                        <Labeled label="Akhir Perlindungan" flex="1">
                                            <Input {...INPUT} aria-label="Akhir Perlindungan" type="date" {...text("coverage_end")} />
                                        </Labeled>
                                    </Flex>
                                    <Flex gap="12px">
                                        <Labeled label="Biaya Polis (IDR)" flex="1">
                                            <Input {...INPUT} aria-label="Biaya Polis" {...money("biaya_polis")} />
                                        </Labeled>
                                        <Labeled label="Diskon (IDR)" flex="1">
                                            <Input {...INPUT} aria-label="Diskon" {...money("diskon")} />
                                        </Labeled>
                                    </Flex>
                                    <Flex gap="12px">
                                        <Labeled label="Komisi (%)" flex="1">
                                            <Input {...INPUT} aria-label="Komisi persen" type="number" min={0} max={100} step="0.1" {...text("commission_rate")} />
                                        </Labeled>
                                        <Labeled label="PPh / Pajak (%)" flex="1">
                                            <Input {...INPUT} aria-label="Pajak persen" type="number" min={0} max={100} step="0.01" {...text("commission_tax_rate")} />
                                        </Labeled>
                                    </Flex>
                                </Flex>
                            </Box>

                            <Box h="1px" bg="#E2E8F0" />

                            <Box>
                                <SectionTitle>Detail Objek & Keterangan</SectionTitle>
                                <Flex flexDir="column" gap="10px">
                                    {isFire && (
                                        <Labeled label="Kelas Konstruksi Bangunan">
                                            <SearchSelect value={form.construction_class} onChange={(v) => set({ construction_class: v })} options={constructionClassOptions} />
                                        </Labeled>
                                    )}
                                    <Labeled label="Objek Pertanggungan">
                                        <Input {...INPUT} aria-label="Objek Pertanggungan" placeholder="Contoh: Stok sparepart motor (ban), Bangunan gudang..." {...text("object_insured")} />
                                    </Labeled>
                                    <Labeled label="Nama Tertanggung (opsional)">
                                        <Input {...INPUT} aria-label="Nama Tertanggung"
                                            placeholder={policy.customer?.display_name ?? policy.customer_name ?? "Kosongkan untuk memakai nama nasabah"}
                                            {...text("insured_name")} />
                                    </Labeled>
                                    <Labeled label="Catatan Coverage">
                                        <Input {...INPUT} aria-label="Catatan Coverage" {...text("coverage_notes")} />
                                    </Labeled>

                                    {isFire && (
                                        <Flex flexDir="column" gap="10px" pt="6px" borderTop="1px solid" borderColor="#F1F5F9">
                                            <Text fontSize="13px" fontWeight="semibold" color="#1C2833">Lokasi Risiko</Text>
                                            <Labeled label="Alamat Lokasi Risiko">
                                                <Input {...INPUT} aria-label="Alamat Lokasi Risiko" placeholder="Contoh: Jl. Industri No. 5, RT 003/RW 002" {...text("risk_address")} />
                                            </Labeled>
                                            <RiskLocationCascadeFields value={form} onChange={set} />
                                            <Flex gap="10px">
                                                <Labeled label="Kode Pos" w="110px" error={fieldErr.risk_postal_code}>
                                                    <Input {...INPUT} {...errBorder(fieldErr.risk_postal_code)} aria-label="Kode Pos" inputMode="numeric" maxLength={5} placeholder="17530" value={form.risk_postal_code}
                                                        onChange={(e) => set({ risk_postal_code: e.target.value.replace(/\D/g, "").slice(0, 5) })} />
                                                </Labeled>
                                                <Labeled label="Latitude" flex="1" error={fieldErr.risk_latitude}>
                                                    <Input {...INPUT} {...errBorder(fieldErr.risk_latitude)} aria-label="Latitude" type="number" step="any" placeholder="-6.481" value={form.risk_latitude}
                                                        onChange={(e) => { setFieldErr((f) => ({ ...f, risk_latitude: undefined, risk_longitude: undefined })); set({ risk_latitude: e.target.value }) }} />
                                                </Labeled>
                                                <Labeled label="Longitude" flex="1" error={fieldErr.risk_longitude}>
                                                    <Input {...INPUT} {...errBorder(fieldErr.risk_longitude)} aria-label="Longitude" type="number" step="any" placeholder="106.854" value={form.risk_longitude}
                                                        onChange={(e) => { setFieldErr((f) => ({ ...f, risk_latitude: undefined, risk_longitude: undefined })); set({ risk_longitude: e.target.value }) }} />
                                                </Labeled>
                                            </Flex>
                                        </Flex>
                                    )}

                                    {correction ? (
                                        <Labeled label="Alasan Koreksi" required error={fieldErr.reason}>
                                            <Input {...INPUT} {...errBorder(fieldErr.reason)} aria-label="Alasan Koreksi" maxLength={500} placeholder="Contoh: Salah pilih nasabah, typo nomor polis..."
                                                value={change.reason} onChange={(e) => { setFieldErr((f) => ({ ...f, reason: undefined })); setChange((c) => ({ ...c, reason: e.target.value })) }} />
                                        </Labeled>
                                    ) : (
                                        <>
                                            <Labeled label="Nomor Endosemen dari Penanggung">
                                                <Input {...INPUT} aria-label="Nomor Endosemen" maxLength={60} value={change.endorsement_number}
                                                    onChange={(e) => setChange((c) => ({ ...c, endorsement_number: e.target.value }))} />
                                            </Labeled>
                                            <Labeled label="Tanggal Efektif Endosemen">
                                                <Input {...INPUT} aria-label="Tanggal Efektif Endosemen" type="date" value={change.effective_date}
                                                    onChange={(e) => setChange((c) => ({ ...c, effective_date: e.target.value }))} />
                                            </Labeled>
                                            <Labeled label="Perhitungan Premi Endosemen">
                                                <SearchSelect value={change.calc_method} onChange={(v) => setChange((c) => ({ ...c, calc_method: v as EndorsementCalcMethod }))}
                                                    options={(Object.entries(CALC_METHOD_LABELS) as [EndorsementCalcMethod, string][]).filter(([k]) => k !== "manual").map(([value, label]) => ({ value, label }))} />
                                                <Text fontSize="13px" color="#64748B">Selisih premi tahunan ditagih / dikembalikan lewat nota endosemen sendiri dari tanggal efektif. Nota polis awal tidak berubah.</Text>
                                            </Labeled>
                                            <Flex gap="12px" flexDir={{ base: "column", sm: "row" }}>
                                                <Labeled label="Materai Nota (Rp)" flex="1">
                                                    <Input {...INPUT} aria-label="Materai Nota" inputMode="numeric" value={groupDigits(change.endorsement_materai ?? "")}
                                                        onChange={(e) => setChange((c) => ({ ...c, endorsement_materai: e.target.value.replace(/\D/g, "") }))} />
                                                </Labeled>
                                                <Labeled label="Biaya Endosemen (Rp)" flex="1">
                                                    <Input {...INPUT} aria-label="Biaya Endosemen" inputMode="numeric" value={groupDigits(change.endorsement_biaya_polis ?? "")}
                                                        onChange={(e) => setChange((c) => ({ ...c, endorsement_biaya_polis: e.target.value.replace(/\D/g, "") }))} />
                                                </Labeled>
                                            </Flex>
                                            <Labeled label="Keterangan Endosemen">
                                                <Input {...INPUT} aria-label="Keterangan Endosemen" placeholder="Contoh: Penambahan jaminan bangunan, perubahan objek stok oli → ban..." {...text("notes")} />
                                            </Labeled>
                                        </>
                                    )}
                                </Flex>
                            </Box>

                            {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
                        </Flex>
                    </Dialog.Body>

                    <Dialog.Footer px="24px" pb="24px" pt="12px" gap="8px" borderTop="1px solid" borderColor="#E2E8F0">
                        <Button flex={{ base: "0 1 auto", sm: 1 }} variant="outline" bg="white" borderColor="#E2E8F0" color="#374151" fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                            disabled={saving} onClick={dismiss}>
                            Batal
                        </Button>
                        <Button flex="1" bg={correction ? "#1D4ED8" : "#D97706"} _hover={{ bg: correction ? "#1E40AF" : "#B45309" }} color="white" fontSize="15px" borderRadius="8px"
                            loading={saving} loadingText="Menyimpan..." onClick={submit}>
                            {correction ? "Simpan Koreksi" : "Simpan Endosemen"}
                        </Button>
                    </Dialog.Footer>
                </Dialog.Content>
            </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    )
}

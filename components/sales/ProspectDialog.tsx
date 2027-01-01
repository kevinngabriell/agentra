"use client"

import { useEffect, useState } from "react"
import { Checkbox, Field, Input, Textarea } from "@chakra-ui/react"
import { errorInfo } from "@/lib/api/client"
import {
    PROSPECT_SOURCE_LABELS, PROSPECT_TYPE_LABELS, createProspect, updateProspect,
    type ApiProspect, type ProspectPayload, type ProspectSource, type ProspectType,
} from "@/lib/api/prospects"
import { getActiveSubAgents, type ApiSubAgent } from "@/lib/api/sub-agents"
import { SearchSelect } from "@/components/ui/search-select"
import { FormDialog, FormField, FormRow, type FormError } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { CLAIM_INPUT, MoneyInput } from "@/components/claims/fields"
import { PhoneCountryInput } from "@/components/ui/phone-country-input"
import { PHONE_NATIONAL_MAX, joinCountryPhone, splitCountryPhone } from "@/lib/phone-country"
import { useProductOptions } from "@/lib/hooks/useProductOptions"

// Nilai telepon disimpan dalam bentuk API (kode negara + digit, mis. "628114411307"), sama dengan komponen telepon lain.
// Nomor lama "08…" dibaca sebagai Indonesia dan dinormalisasi.
const toValue = (raw?: string | null) => { const { dial, national } = splitCountryPhone(raw); return joinCountryPhone(dial, national) }

// Aturan format telepon: diperiksa saat mengetik dan saat simpan. Kosong tidak dianggap salah (wajib dicek terpisah).
const PHONE_MIN_DIGITS = 8
const phoneError = (label: string, v: string) => {
    const n = splitCountryPhone(v).national.length
    if (n === 0) return undefined
    if (n < PHONE_MIN_DIGITS) return `${label} minimal ${PHONE_MIN_DIGITS} digit`
    if (n > PHONE_NATIONAL_MAX) return `${label} maksimal ${PHONE_NATIONAL_MAX} digit`
    return undefined
}

interface Form {
    type: ProspectType; name: string; contact_name: string; phone: string; whatsapp: string; email: string
    source: ProspectSource; agent: string; product: string; expected: string; follow_up: string
    c_insurer: string; c_number: string; c_expiry: string; c_premium: string; notes: string
    /** WhatsApp mengikuti nomor telepon (tidak diisi dua kali). */
    sameWa: boolean
}

function initial(type: ProspectType, p: ApiProspect | null): Form {
    return {
        type: p?.prospect_type ?? type, name: p?.name ?? "", contact_name: p?.contact_name ?? "", phone: toValue(p?.phone),
        whatsapp: toValue(p?.whatsapp), email: p?.email ?? "", source: p?.source ?? "direct", agent: p?.referred_by_agent_id ?? "",
        product: p?.product_interest ?? "", expected: p ? String(p.expected_premium) : "", follow_up: p?.follow_up_date ?? "",
        c_insurer: p?.competitor_insurer ?? "", c_number: p?.competitor_policy_number ?? "", c_expiry: p?.competitor_expiry ?? "",
        c_premium: p?.competitor_premium != null ? String(p.competitor_premium) : "", notes: p?.notes ?? "", sameWa: !!p?.whatsapp && toValue(p.whatsapp) === toValue(p.phone),
    }
}

/** Add or edit a lead / competitor-held policy. */
export function ProspectDialog({ type, editing, onClose, onSaved }: {
    type: ProspectType
    editing: ApiProspect | null
    onClose: () => void
    onSaved: (p: ApiProspect) => void
}) {
    const productCatalog = useProductOptions()
    const [form, setForm] = useState<Form>(() => initial(type, editing))
    const [agents, setAgents] = useState<ApiSubAgent[]>([])
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<FormError | null>(null)
    const [errors, setErrors] = useState<Record<string, string | undefined>>({})
    const set = (p: Partial<Form>) => setForm(f => ({ ...f, ...p }))
    const isCompetitor = form.type === "competitor_policy"

    useEffect(() => {
        getActiveSubAgents().then(setAgents).catch(() => setAgents([]))
    }, [])

    async function submit() {
        const fieldErrors: Record<string, string | undefined> = {}
        if (!form.name.trim()) fieldErrors.name = "Nama wajib diisi"
        if (isCompetitor && !form.c_expiry) fieldErrors.c_expiry = "Tanggal berakhir polis wajib diisi"
        fieldErrors.phone = phoneError("No. telepon", form.phone)
        fieldErrors.whatsapp = phoneError("No. WhatsApp", form.whatsapp)
        if (Object.values(fieldErrors).some(Boolean)) { setErrors(fieldErrors); return }
        setErrors({})
        const text = (v: string) => v.trim() || null
        const body: ProspectPayload = {
            name: form.name.trim(), contact_name: text(form.contact_name), phone: text(form.phone), whatsapp: text(form.whatsapp),
            email: text(form.email), source: form.source, referred_by_agent_id: form.agent || null,
            product_interest: form.product || null, expected_premium: Number(form.expected || 0), follow_up_date: form.follow_up || null,
            competitor_insurer: isCompetitor ? text(form.c_insurer) : null,
            competitor_policy_number: isCompetitor ? text(form.c_number) : null,
            competitor_expiry: isCompetitor ? form.c_expiry : null,
            competitor_premium: isCompetitor && form.c_premium ? Number(form.c_premium) : null,
            notes: text(form.notes),
        }
        setSaving(true); setError(null)
        try {
            const saved = editing
                ? await updateProspect(editing.prospect_id, body)
                : await createProspect({ ...body, prospect_type: form.type })
            onSaved(saved)
        } catch (err) {
            setError(errorInfo(err, "Gagal menyimpan"))
            setSaving(false)
        }
    }

    return (
        <FormDialog title={`${editing ? "Ubah" : "Tambah"} ${PROSPECT_TYPE_LABELS[form.type]}`} size="560px" saving={saving} error={error} onClose={onClose} onSubmit={submit}>
            <Field.Root required invalid={!!errors.name}>
                <Field.Label {...FIELD_LABEL}>Nama prospek / perusahaan <Field.RequiredIndicator /></Field.Label>
                <Input {...CLAIM_INPUT} placeholder="mis. PT Contoh Jaya atau Budi Santoso" maxLength={150} value={form.name}
                    onChange={(e) => { set({ name: e.target.value }); if (errors.name) setErrors((p) => ({ ...p, name: undefined })) }} />
                {errors.name && <Field.ErrorText fontSize="14px">{errors.name}</Field.ErrorText>}
            </Field.Root>
            <FormField label="Nama kontak (opsional)"><Input {...CLAIM_INPUT} placeholder="mis. Budi Santoso" maxLength={150} value={form.contact_name} onChange={(e) => set({ contact_name: e.target.value })} /></FormField>
            <Field.Root invalid={!!errors.phone}>
                <Field.Label {...FIELD_LABEL}>No. telepon</Field.Label>
                <PhoneCountryInput value={form.phone} ariaLabel="No. telepon" invalid={!!errors.phone}
                    onChange={(v) => {
                        set({ phone: v, ...(form.sameWa ? { whatsapp: v } : {}) })
                        if (errors.phone) setErrors((p) => ({ ...p, phone: phoneError("No. telepon", v), ...(form.sameWa ? { whatsapp: phoneError("No. WhatsApp", v) } : {}) }))
                    }}
                    onBlur={() => setErrors((p) => ({ ...p, phone: phoneError("No. telepon", form.phone) }))} />
                {errors.phone && <Field.ErrorText fontSize="14px">{errors.phone}</Field.ErrorText>}
            </Field.Root>
            <Field.Root invalid={!!errors.whatsapp}>
                <Field.Label {...FIELD_LABEL}>No. WhatsApp</Field.Label>
                <PhoneCountryInput value={form.whatsapp} ariaLabel="No. WhatsApp" disabled={form.sameWa} invalid={!!errors.whatsapp}
                    onChange={(v) => { set({ whatsapp: v }); if (errors.whatsapp) setErrors((p) => ({ ...p, whatsapp: phoneError("No. WhatsApp", v) })) }}
                    onBlur={() => setErrors((p) => ({ ...p, whatsapp: phoneError("No. WhatsApp", form.whatsapp) }))} />
                <Checkbox.Root size="sm" mt="8px" checked={form.sameWa} colorPalette="green"
                    onCheckedChange={(e) => {
                        const same = !!e.checked
                        set({ sameWa: same, ...(same ? { whatsapp: form.phone } : {}) })
                        if (errors.whatsapp) setErrors((p) => ({ ...p, whatsapp: undefined }))
                    }}>
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                    <Checkbox.Label fontSize="13px">Sama dengan No. telepon</Checkbox.Label>
                </Checkbox.Root>
                {errors.whatsapp && <Field.ErrorText fontSize="14px">{errors.whatsapp}</Field.ErrorText>}
            </Field.Root>
            <FormField label="Email"><Input {...CLAIM_INPUT} type="email" placeholder="mis. nama@email.com" maxLength={150} value={form.email} onChange={(e) => set({ email: e.target.value })} /></FormField>
            <FormRow>
                <FormField label="Sumber">
                    <SearchSelect value={form.source} onChange={(v) => set({ source: v as ProspectSource })}
                        options={(Object.entries(PROSPECT_SOURCE_LABELS) as [ProspectSource, string][]).map(([value, label]) => ({ value, label }))} />
                </FormField>
                <FormField label="Dirujuk sub-agen">
                    <SearchSelect value={form.agent} onChange={(v) => set({ agent: v })} placeholder="Tidak ada"
                        options={[{ value: "", label: "Tidak ada" }, ...agents.map(a => ({ value: a.sub_agent_id, label: a.full_name }))]} />
                </FormField>
            </FormRow>
            <FormRow>
                <FormField label="Minat produk">
                    <SearchSelect value={form.product} onChange={(v) => set({ product: v })} placeholder="Pilih produk"
                        options={[{ value: "", label: "Belum ditentukan" }, ...productCatalog.options]} />
                </FormField>
                <FormField label="Perkiraan premi (Rp)"><MoneyInput value={form.expected} onChange={(v) => set({ expected: v })} /></FormField>
            </FormRow>
            {isCompetitor && (
                <>
                    <FormRow>
                        <FormField label="Asuransi saat ini"><Input {...CLAIM_INPUT} placeholder="mis. PT Asuransi Contoh" maxLength={150} value={form.c_insurer} onChange={(e) => set({ c_insurer: e.target.value })} /></FormField>
                        <FormField label="No. polis saat ini"><Input {...CLAIM_INPUT} placeholder="mis. 01/001/2025/00001" maxLength={100} value={form.c_number} onChange={(e) => set({ c_number: e.target.value })} /></FormField>
                    </FormRow>
                    <FormRow>
                        <Field.Root required invalid={!!errors.c_expiry}>
                            <Field.Label {...FIELD_LABEL}>Polis berakhir <Field.RequiredIndicator /></Field.Label>
                            <Input {...CLAIM_INPUT} type="date" value={form.c_expiry}
                                onChange={(e) => { set({ c_expiry: e.target.value }); if (errors.c_expiry) setErrors((p) => ({ ...p, c_expiry: undefined })) }} />
                            {errors.c_expiry && <Field.ErrorText fontSize="14px">{errors.c_expiry}</Field.ErrorText>}
                        </Field.Root>
                        <FormField label="Premi saat ini (Rp)"><MoneyInput value={form.c_premium} onChange={(v) => set({ c_premium: v })} /></FormField>
                    </FormRow>
                </>
            )}
            <FormField label="Tindak lanjut berikutnya"><Input {...CLAIM_INPUT} type="date" value={form.follow_up} onChange={(e) => set({ follow_up: e.target.value })} /></FormField>
            <FormField label="Catatan"><Textarea {...CLAIM_INPUT} placeholder="Tulis catatan" rows={3} maxLength={5000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></FormField>
        </FormDialog>
    )
}

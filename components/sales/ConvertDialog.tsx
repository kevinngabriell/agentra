"use client"

import { useRef, useState } from "react"
import { Field, Input, Text } from "@chakra-ui/react"
import { errorInfo } from "@/lib/api/client"
import { createCustomer } from "@/lib/api/customers"
import { convertProspect, type ApiProspect } from "@/lib/api/prospects"
import { CustomerPicker } from "@/components/policy-change/CustomerPicker"
import { FormDialog, FormRow, type FormError } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { CLAIM_INPUT } from "@/components/claims/fields"
import { PhoneInput } from "@/components/ui/phone-input"
import { formatLocalPhone, toApiPhone } from "@/lib/format"

type Mode = "existing" | "individual" | "company"

// A prospect named like a business starts on the company tab; the agent can still switch.
const COMPANY_NAME = /^\s*(PT|CV|UD|PD|PO|Yayasan|Koperasi|Firma)\b/i

/** Turns a prospect into a customer: pick an existing one or create it from the prospect's data. */
export function ConvertDialog({ prospect, onClose, onConverted }: {
    prospect: ApiProspect
    onClose: () => void
    onConverted: (prospect: ApiProspect) => void
}) {
    const [mode, setMode] = useState<Mode>(COMPANY_NAME.test(prospect.name) ? "company" : "individual")
    const [existing, setExisting] = useState<{ customer_id: string; display_name: string } | null>(null)
    // Set once the new customer exists, so pressing the button again after a failed link does not create a second one.
    const createdId = useRef<string | null>(null)
    const [nik, setNik] = useState("")
    const [npwp, setNpwp] = useState("")
    const [picName, setPicName] = useState(prospect.contact_name ?? "")
    // A company needs the PIC's phone and WhatsApp. Start from the prospect's numbers; either one may be missing there.
    const [picPhone, setPicPhone] = useState(formatLocalPhone(prospect.phone ?? prospect.whatsapp))
    const [picWhatsapp, setPicWhatsapp] = useState(formatLocalPhone(prospect.whatsapp ?? prospect.phone))
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<FormError | null>(null)
    const [errors, setErrors] = useState<Record<string, string | undefined>>({})

    async function submit() {
        const phone = prospect.phone ?? prospect.whatsapp ?? ""
        const whatsapp = prospect.whatsapp ?? prospect.phone ?? ""
        let customerId = existing?.customer_id ?? ""

        const fe: Record<string, string | undefined> = {}
        if (mode === "existing") {
            if (!customerId) fe.customer = "Pilih nasabah"
        } else if (mode === "individual") {
            if (!/^\d{16}$/.test(nik)) fe.nik = "NIK harus 16 digit"
        } else {
            if (!picName.trim()) fe.pic_name = "Nama PIC wajib diisi"
            if (!toApiPhone(picPhone)) fe.pic_phone = "Telepon PIC wajib diisi"
            if (!toApiPhone(picWhatsapp)) fe.pic_whatsapp = "WhatsApp PIC wajib diisi"
        }
        if (Object.keys(fe).length > 0) { setErrors(fe); return }
        setErrors({})

        setSaving(true); setError(null)
        try {
            if (mode !== "existing" && createdId.current) {
                customerId = createdId.current
            } else if (mode !== "existing") {
                const base = {
                    customer_type: mode, display_name: prospect.name, source: prospect.source === "referral" ? "referral" : "direct",
                    referred_by_agent_id: prospect.referred_by_agent_id ?? undefined, notes: prospect.notes ?? undefined,
                }
                const created = await createCustomer(mode === "individual"
                    ? { ...base, nik, personal_phone: phone || undefined, personal_whatsapp: whatsapp || undefined, personal_email: prospect.email ?? undefined }
                    : { ...base, company_legal_name: prospect.name, npwp_company: npwp.trim() || undefined, pic_name: picName.trim(), pic_phone: toApiPhone(picPhone), pic_whatsapp: toApiPhone(picWhatsapp),
                        company_email: prospect.email ?? undefined })
                customerId = created.customer_id
                createdId.current = customerId
            }
            onConverted(await convertProspect(prospect.prospect_id, customerId))
        } catch (err) {
            setError(errorInfo(err, "Gagal mengonversi prospek"))
            setSaving(false)
        }
    }

    const tab = (m: Mode, label: string) => (
        <button type="button" key={m} onClick={() => { setMode(m); setError(null); setErrors({}); createdId.current = null }}
            style={{ flex: 1, padding: "8px 10px", fontSize: 12, fontWeight: 600, borderRadius: 8, border: "1px solid #E2E8F0",
                background: mode === m ? "#0D1B3E" : "white", color: mode === m ? "white" : "#475569", cursor: "pointer" }}>
            {label}
        </button>
    )

    return (
        <FormDialog title="Jadikan Nasabah" saving={saving} error={error} submitLabel="Jadikan Nasabah" onClose={onClose} onSubmit={submit}>
            <Text fontSize="14px" color="#64748B">Hubungkan {prospect.name} dengan data nasabah agar polis bisa diterbitkan.</Text>
            <div style={{ display: "flex", gap: 6 }}>
                {tab("individual", "Nasabah baru (perorangan)")}
                {tab("company", "Nasabah baru (perusahaan)")}
                {tab("existing", "Nasabah yang sudah ada")}
            </div>
            {mode === "existing" && (
                <Field.Root required invalid={!!errors.customer}>
                    <Field.Label {...FIELD_LABEL}>Cari nasabah <Field.RequiredIndicator /></Field.Label>
                    <CustomerPicker value={existing?.customer_id ?? ""} selectedName={existing?.display_name ?? ""}
                        onChange={(v) => { setExisting(v); if (errors.customer) setErrors((p) => ({ ...p, customer: undefined })) }} />
                    {errors.customer
                        ? <Field.ErrorText fontSize="14px">{errors.customer}</Field.ErrorText>
                        : <Field.HelperText fontSize="14px" color="#475569">Ketik minimal 2 huruf dari nama, NIK, atau NPWP, lalu pilih dari hasil.</Field.HelperText>}
                </Field.Root>
            )}
            {mode === "individual" && (
                <Field.Root required invalid={!!errors.nik}>
                    <Field.Label {...FIELD_LABEL}>NIK (16 digit) <Field.RequiredIndicator /></Field.Label>
                    <Input {...CLAIM_INPUT} placeholder="mis. 3271012345678901" inputMode="numeric" maxLength={16} value={nik}
                        onChange={(e) => { setNik(e.target.value.replace(/\D/g, "")); if (errors.nik) setErrors((p) => ({ ...p, nik: undefined })) }} />
                    {errors.nik
                        ? <Field.ErrorText fontSize="14px">{errors.nik}</Field.ErrorText>
                        : <Field.HelperText fontSize="14px" color="#475569">Nama, telepon, dan email diambil dari data prospek.</Field.HelperText>}
                </Field.Root>
            )}
            {mode === "company" && (
                <>
                    <FormRow>
                        <Field.Root invalid={!!errors.npwp}>
                            <Field.Label {...FIELD_LABEL}>NPWP perusahaan (opsional)</Field.Label>
                            <Input {...CLAIM_INPUT} placeholder="mis. 01.234.567.8-901.000" maxLength={30} value={npwp} onChange={(e) => { setNpwp(e.target.value); if (errors.npwp) setErrors((p) => ({ ...p, npwp: undefined })) }} />
                            {errors.npwp && <Field.ErrorText fontSize="14px">{errors.npwp}</Field.ErrorText>}
                        </Field.Root>
                        <Field.Root required invalid={!!errors.pic_name}>
                            <Field.Label {...FIELD_LABEL}>Nama PIC <Field.RequiredIndicator /></Field.Label>
                            <Input {...CLAIM_INPUT} placeholder="mis. Budi Santoso" maxLength={150} value={picName} onChange={(e) => { setPicName(e.target.value); if (errors.pic_name) setErrors((p) => ({ ...p, pic_name: undefined })) }} />
                            {errors.pic_name && <Field.ErrorText fontSize="14px">{errors.pic_name}</Field.ErrorText>}
                        </Field.Root>
                    </FormRow>
                    <FormRow>
                        <Field.Root required invalid={!!errors.pic_phone}>
                            <Field.Label {...FIELD_LABEL}>Telepon PIC <Field.RequiredIndicator /></Field.Label>
                            <PhoneInput {...CLAIM_INPUT} value={picPhone} onChange={(v) => { setPicPhone(v); if (errors.pic_phone) setErrors((p) => ({ ...p, pic_phone: undefined })) }} />
                            {errors.pic_phone && <Field.ErrorText fontSize="14px">{errors.pic_phone}</Field.ErrorText>}
                        </Field.Root>
                        <Field.Root required invalid={!!errors.pic_whatsapp}>
                            <Field.Label {...FIELD_LABEL}>WhatsApp PIC <Field.RequiredIndicator /></Field.Label>
                            <PhoneInput {...CLAIM_INPUT} value={picWhatsapp} onChange={(v) => { setPicWhatsapp(v); if (errors.pic_whatsapp) setErrors((p) => ({ ...p, pic_whatsapp: undefined })) }} />
                            {errors.pic_whatsapp && <Field.ErrorText fontSize="14px">{errors.pic_whatsapp}</Field.ErrorText>}
                        </Field.Root>
                    </FormRow>
                </>
            )}
        </FormDialog>
    )
}

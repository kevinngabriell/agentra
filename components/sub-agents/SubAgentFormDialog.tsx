"use client"

import { useEffect, useState } from "react"
import { Button, Checkbox, Field, Flex, IconButton, Input, Text, Textarea } from "@chakra-ui/react"
import { LuPlus, LuTrash2 } from "react-icons/lu"
import { SearchSelect } from "@/components/ui/search-select"
import { FormDialog, FormField, FormRow, type FormError } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { PhoneCountryInput } from "@/components/ui/phone-country-input"
import { errorInfo } from "@/lib/api/client"
import { getInsurers, type ApiInsurer } from "@/lib/api/insurers"
import { createSubAgent, updateSubAgent, type ApiSubAgentDetail, type SubAgentStatus } from "@/lib/api/sub-agents"
import { CLAIM_INPUT } from "@/components/claims/fields"
import { phoneFieldError, toPhoneValue } from "@/lib/phone-country"

interface RateRow { insurer_id: string; split_rate: string }

export interface SubAgentFormDialogProps {
    open: boolean
    onClose: () => void
    onSaved: (agent: ApiSubAgentDetail) => void
    /** Present = edit this sub-agent; absent = register a new one. */
    agent?: ApiSubAgentDetail
}

export function SubAgentFormDialog(props: SubAgentFormDialogProps) {
    // Remount on every open so the form always starts from the current record.
    if (!props.open) return null
    return <SubAgentForm {...props} />
}

const STATUS_OPTIONS = [{ value: "active", label: "Aktif" }, { value: "inactive", label: "Nonaktif" }]
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Percent input: digits with one optional decimal separator, kept as text while typing. */
function cleanRate(raw: string): string {
    const v = raw.replace(",", ".").replace(/[^\d.]/g, "")
    const [int, ...rest] = v.split(".")
    return rest.length ? `${int}.${rest.join("").slice(0, 2)}` : int.slice(0, 3)
}

function validRate(s: string): boolean {
    if (s === "" || s === ".") return false
    const n = Number(s)
    return Number.isFinite(n) && n >= 0 && n <= 100
}

type FieldErrors = Record<string, string | undefined>

function SubAgentForm({ onClose, onSaved, agent }: SubAgentFormDialogProps) {
    const [fullName, setFullName] = useState(agent?.full_name ?? "")
    const [code, setCode]         = useState(agent?.agent_code ?? "")
    const [phone, setPhone]       = useState(toPhoneValue(agent?.phone_number))
    const [whatsapp, setWhatsapp] = useState(toPhoneValue(agent?.whatsapp_number))
    /** WhatsApp mengikuti nomor telepon (tidak diisi dua kali). */
    const [sameWa, setSameWa]     = useState(!!agent?.whatsapp_number && toPhoneValue(agent.whatsapp_number) === toPhoneValue(agent.phone_number))
    const [email, setEmail]       = useState(agent?.email ?? "")
    const [joined, setJoined]     = useState(agent?.joined_date ?? "")
    const [status, setStatus]     = useState<SubAgentStatus>(agent?.status ?? "active")
    const [split, setSplit]       = useState(agent ? String(agent.default_split_rate) : "")
    const [notes, setNotes]       = useState(agent?.notes ?? "")
    const [waDigest, setWaDigest] = useState(agent?.wa_digest_enabled ?? true)
    const [rates, setRates]       = useState<RateRow[]>(
        (agent?.insurer_rates ?? []).map((r) => ({ insurer_id: r.insurer_id, split_rate: String(r.split_rate) })),
    )
    const [insurers, setInsurers] = useState<ApiInsurer[]>([])
    const [saving, setSaving]     = useState(false)
    const [error, setError]       = useState<FormError | null>(null)
    const [errors, setErrors]     = useState<FieldErrors>({})

    useEffect(() => {
        let cancelled = false
        getInsurers().then((l) => { if (!cancelled) setInsurers(l) }).catch(() => {})
        return () => { cancelled = true }
    }, [])

    const usedInsurers = new Set(rates.map((r) => r.insurer_id))
    const insurerOptions = (current: string) => insurers
        .filter((i) => i.insurer_id === current || !usedInsurers.has(i.insurer_id))
        .map((i) => ({ value: i.insurer_id, label: i.short_name || i.name }))
    const canAddRate = insurers.some((i) => !usedInsurers.has(i.insurer_id))

    const setRate = (idx: number, patch: Partial<RateRow>) => setRates((rs) => rs.map((r, i) => (i === idx ? { ...r, ...patch } : r)))
    const clearError = (key: string) => setErrors((p) => (p[key] ? { ...p, [key]: undefined } : p))

    // Saat mengetik, pesan error hanya diperbarui jika field itu sudah pernah ditandai salah.
    const onPhone = (v: string) => {
        setPhone(v)
        if (sameWa) setWhatsapp(v)
        setErrors((p) => ({
            ...p,
            phone: p.phone ? phoneFieldError("No. telepon", v) : undefined,
            whatsapp: sameWa && p.whatsapp ? phoneFieldError("No. WhatsApp", v) : p.whatsapp,
        }))
    }
    const onWhatsapp = (v: string) => {
        setWhatsapp(v)
        setErrors((p) => ({ ...p, whatsapp: p.whatsapp ? phoneFieldError("No. WhatsApp", v) : undefined }))
    }

    function validate(): FieldErrors {
        const fe: FieldErrors = {}
        if (!fullName.trim()) fe.full_name = "Nama lengkap wajib diisi"
        if (!code.trim()) fe.agent_code = "Kode agen wajib diisi"
        fe.phone = phoneFieldError("No. telepon", phone)
        fe.whatsapp = phoneFieldError("No. WhatsApp", whatsapp)
        if (email.trim() && !EMAIL_RE.test(email.trim())) fe.email = "Format email tidak valid"
        if (split !== "" && !validRate(split)) fe.split = "Bagi hasil harus antara 0 dan 100"
        rates.forEach((r, idx) => {
            if (!r.insurer_id || !validRate(r.split_rate)) fe[`rate_${idx}`] = "Pilih asuransi dan isi persentase 0–100"
        })
        return fe
    }

    async function submit() {
        const fe = validate()
        if (Object.values(fe).some(Boolean)) { setErrors(fe); return }
        setErrors({})

        setSaving(true); setError(null)
        try {
            const payload = {
                full_name: fullName.trim(),
                agent_code: code.trim(),
                phone_number: phone,
                whatsapp_number: whatsapp,
                email: email.trim(),
                joined_date: joined,
                status,
                default_split_rate: split === "" ? 0 : Number(split),
                wa_digest_enabled: waDigest,
                notes: notes.trim(),
                insurer_rates: rates.map((r) => ({ insurer_id: r.insurer_id, split_rate: Number(r.split_rate) })),
            }
            const saved = agent ? await updateSubAgent(agent.sub_agent_id, payload) : await createSubAgent(payload)
            onSaved(saved)
        } catch (err) {
            setError(errorInfo(err, "Gagal menyimpan sub-agen"))
            setSaving(false)
        }
    }

    return (
        <FormDialog title={agent ? "Ubah Sub-Agen" : "Tambah Sub-Agen"} size="560px" saving={saving} error={error} onClose={onClose} onSubmit={submit}>
            <FormRow>
                <Field.Root required invalid={!!errors.full_name}>
                    <Field.Label {...FIELD_LABEL}>Nama lengkap <Field.RequiredIndicator /></Field.Label>
                    <Input {...CLAIM_INPUT} placeholder="mis. Budi Santoso" maxLength={200} value={fullName}
                        onChange={(e) => { setFullName(e.target.value); clearError("full_name") }} />
                    {errors.full_name && <Field.ErrorText fontSize="14px">{errors.full_name}</Field.ErrorText>}
                </Field.Root>
                <Field.Root required invalid={!!errors.agent_code}>
                    <Field.Label {...FIELD_LABEL}>Kode agen <Field.RequiredIndicator /></Field.Label>
                    <Input {...CLAIM_INPUT} placeholder="mis. AG-001" maxLength={50} value={code}
                        onChange={(e) => { setCode(e.target.value); clearError("agent_code") }} />
                    {errors.agent_code && <Field.ErrorText fontSize="14px">{errors.agent_code}</Field.ErrorText>}
                </Field.Root>
            </FormRow>

            <Field.Root invalid={!!errors.phone}>
                <Field.Label {...FIELD_LABEL}>No. telepon</Field.Label>
                <PhoneCountryInput value={phone} ariaLabel="No. telepon" invalid={!!errors.phone} onChange={onPhone}
                    onBlur={() => setErrors((p) => ({
                        ...p,
                        phone: phoneFieldError("No. telepon", phone),
                        whatsapp: sameWa ? phoneFieldError("No. WhatsApp", phone) : p.whatsapp,
                    }))} />
                {errors.phone && <Field.ErrorText fontSize="14px">{errors.phone}</Field.ErrorText>}
            </Field.Root>

            <Field.Root invalid={!!errors.whatsapp}>
                <Field.Label {...FIELD_LABEL}>WhatsApp</Field.Label>
                <PhoneCountryInput value={whatsapp} ariaLabel="No. WhatsApp" disabled={sameWa} invalid={!!errors.whatsapp} onChange={onWhatsapp}
                    onBlur={() => setErrors((p) => ({ ...p, whatsapp: phoneFieldError("No. WhatsApp", whatsapp) }))} />
                <Checkbox.Root size="sm" mt="8px" checked={sameWa} colorPalette="green"
                    onCheckedChange={(e) => {
                        const same = !!e.checked
                        setSameWa(same)
                        if (same) setWhatsapp(phone)
                        setErrors((p) => ({ ...p, whatsapp: same ? phoneFieldError("No. WhatsApp", phone) : undefined }))
                    }}>
                    <Checkbox.HiddenInput />
                    <Checkbox.Control />
                    <Checkbox.Label fontSize="13px">Sama dengan No. telepon</Checkbox.Label>
                </Checkbox.Root>
                {errors.whatsapp && <Field.ErrorText fontSize="14px">{errors.whatsapp}</Field.ErrorText>}
            </Field.Root>

            <FormRow>
                <Field.Root invalid={!!errors.email}>
                    <Field.Label {...FIELD_LABEL}>Email</Field.Label>
                    <Input {...CLAIM_INPUT} type="email" placeholder="mis. nama@email.com" maxLength={200} value={email}
                        onChange={(e) => { setEmail(e.target.value); clearError("email") }} />
                    {errors.email && <Field.ErrorText fontSize="14px">{errors.email}</Field.ErrorText>}
                </Field.Root>
                <FormField label="Tanggal bergabung">
                    <Input {...CLAIM_INPUT} type="date" value={joined} onChange={(e) => setJoined(e.target.value)} />
                </FormField>
            </FormRow>

            <FormRow>
                <FormField label="Status">
                    <SearchSelect value={status} onChange={(v) => setStatus(v as SubAgentStatus)} options={STATUS_OPTIONS} ariaLabel="Status sub-agen" />
                </FormField>
                <Field.Root invalid={!!errors.split}>
                    <Field.Label {...FIELD_LABEL}>Bagi hasil komisi default (%)</Field.Label>
                    <Input {...CLAIM_INPUT} inputMode="decimal" placeholder="0" value={split}
                        onChange={(e) => { setSplit(cleanRate(e.target.value)); clearError("split") }} />
                    <Field.HelperText fontSize="15px" color="#475569">
                        Bagian dari komisi kotor yang diteruskan ke sub-agen. Berlaku untuk polis baru; komisi yang sudah tercatat tidak berubah.
                    </Field.HelperText>
                    {errors.split && <Field.ErrorText fontSize="14px">{errors.split}</Field.ErrorText>}
                </Field.Root>
            </FormRow>

            <Flex flexDir="column" gap="8px">
                <Flex justify="space-between" align="center" gap="8px">
                    <Text {...FIELD_LABEL}>Bagi hasil khusus per asuransi</Text>
                    <Button variant="outline" h="44px" px="16px" fontSize="14px" color="#111827" borderColor="#94A3B8" gap="6px"
                        disabled={!canAddRate} onClick={() => setRates((rs) => [...rs, { insurer_id: "", split_rate: "" }])}>
                        <LuPlus size={14} /> Tambah
                    </Button>
                </Flex>
                {rates.length === 0 && <Text color="#475569" fontSize="15px">Tidak ada. Semua asuransi memakai bagi hasil default.</Text>}
                {rates.map((r, idx) => (
                    <Field.Root key={idx} invalid={!!errors[`rate_${idx}`]}>
                        <Flex gap="8px" align="center" w="100%">
                            <Flex flex="1" minW="0">
                                <SearchSelect value={r.insurer_id} invalid={!!errors[`rate_${idx}`]}
                                    onChange={(v) => { setRate(idx, { insurer_id: v }); clearError(`rate_${idx}`) }}
                                    options={insurerOptions(r.insurer_id)} placeholder="Pilih asuransi" ariaLabel="Asuransi" />
                            </Flex>
                            <Input {...CLAIM_INPUT} w="96px" flexShrink={0} inputMode="decimal" placeholder="%" aria-label="Persentase bagi hasil"
                                value={r.split_rate} onChange={(e) => { setRate(idx, { split_rate: cleanRate(e.target.value) }); clearError(`rate_${idx}`) }} />
                            <IconButton h="44px" w="44px" minW="44px" variant="ghost" color="#DC2626" aria-label="Hapus bagi hasil khusus"
                                onClick={() => {
                                    setRates((rs) => rs.filter((_, i) => i !== idx))
                                    // Indeks baris berubah setelah dihapus, jadi error baris dibersihkan semua.
                                    setErrors((p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith("rate_"))))
                                }}>
                                <LuTrash2 size={16} />
                            </IconButton>
                        </Flex>
                        {errors[`rate_${idx}`] && <Field.ErrorText fontSize="14px">{errors[`rate_${idx}`]}</Field.ErrorText>}
                    </Field.Root>
                ))}
            </Flex>

            <Checkbox.Root size="sm" checked={waDigest} colorPalette="green" onCheckedChange={(e) => setWaDigest(!!e.checked)}>
                <Checkbox.HiddenInput />
                <Checkbox.Control />
                <Checkbox.Label fontSize="13px">Kirim pengingat perpanjangan polis ke WhatsApp sub-agen</Checkbox.Label>
            </Checkbox.Root>

            <FormField label="Catatan">
                <Textarea {...CLAIM_INPUT} placeholder="Tulis catatan (opsional)" rows={3} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>
        </FormDialog>
    )
}

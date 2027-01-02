"use client"

import { useState } from "react"
import { Badge, Box, Button, Flex, Grid, Input, Text } from "@chakra-ui/react"
import { LuGlobe, LuPencil } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import { fmtIDR, localISODate, fmtNumberID, fmtDateID } from "@/lib/format"
import { CURRENCIES, fmtMoneyFC, updatePolicyAdmin, type Currency } from "@/lib/api/schedules"
import type { ApiPolicyDetail } from "@/lib/api/policies"
import { FormDialog, FormField, FormRow, type FormError } from "@/components/ui/form-dialog"
import { CheckedField, errBorder } from "@/components/policy-detail/fields"
import { SearchSelect } from "@/components/ui/search-select"
import { CLAIM_INPUT } from "@/components/claims/fields"

const num = (v: unknown) => (v === null || v === undefined || v === "" ? null : Number(v))

/** "Mata Uang, Covernote & Pengingat": fields of a policy that change no premium. */
export function PolicyAdminPanel({ policy, onChanged }: { policy: ApiPolicyDetail; onChanged: () => void }) {
    const [open, setOpen] = useState(false)
    const currency = (policy.currency ?? "IDR") as Currency
    const rate = num(policy.exchange_rate) ?? 1
    const siFc = num(policy.sum_insured_fc)
    const premFc = num(policy.premium_fc)
    const today = localISODate()
    const covernoteOpen = !!policy.covernote_expiry && !policy.policy_doc_received_date
    const covernoteLate = covernoteOpen && (policy.covernote_expiry ?? "") < today

    return (
        <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p={{ base: "16px", md: "24px" }}>
            <Flex align="center" justify="space-between" mb="16px">
                <Flex align="center" gap="8px">
                    <LuGlobe size={16} color="#0D1B3E" />
                    <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Mata Uang, Covernote & Pengingat</Text>
                </Flex>
                <Button size="xs" variant="outline" fontSize="13px" onClick={() => setOpen(true)}><LuPencil size={12} /> Ubah</Button>
            </Flex>
            <Grid templateColumns={{ base: "1fr", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(3, minmax(0, 1fr))" }} gap="14px" fontSize="14px">
                <Box>
                    <Text fontSize="13px" color="#64748B">MATA UANG POLIS</Text>
                    <Text fontWeight="semibold" color="#1C2833">{currency}{currency !== "IDR" && ` · kurs ${fmtNumberID(rate)}`}</Text>
                    {currency !== "IDR" && (
                        <Text color="#64748B" fontSize="13px">
                            {siFc !== null && `TSI ${fmtMoneyFC(siFc, currency)} `}{premFc !== null && `· premi ${fmtMoneyFC(premFc, currency)}`}
                            <br />Nilai rupiah di aplikasi memakai kurs ini.
                        </Text>
                    )}
                </Box>
                <Box>
                    <Text fontSize="13px" color="#64748B">COVERNOTE</Text>
                    {policy.covernote_number || policy.covernote_expiry ? (
                        <>
                            <Text fontWeight="semibold" color="#1C2833">{policy.covernote_number ?? "—"}</Text>
                            <Text color="#64748B" fontSize="13px">Berlaku s/d {fmtDateID(policy.covernote_expiry)}</Text>
                            {covernoteOpen && <Badge mt="4px" fontSize="13px" bg={covernoteLate ? "#FEE2E2" : "#FEF3C7"} color={covernoteLate ? "#B91C1C" : "#B45309"}>
                                {covernoteLate ? "Covernote habis, polis belum diterima" : "Polis belum diterima"}</Badge>}
                        </>
                    ) : <Text color="#64748B">Tidak ada</Text>}
                    {policy.policy_doc_received_date && <Text color="#16A34A" fontSize="13px">Polis diterima {fmtDateID(policy.policy_doc_received_date)}</Text>}
                </Box>
                <Box>
                    <Text fontSize="13px" color="#64748B">PENGINGAT PERPANJANGAN</Text>
                    <Text fontWeight="semibold" color="#1C2833">{policy.renewal_lead_days ? `${policy.renewal_lead_days} hari sebelum berakhir` : "Ikuti pengaturan umum"}</Text>
                    <Text color="#64748B" fontSize="13px">Risiko besar perlu minta terms 60–90 hari sebelumnya (survei, reasuransi).</Text>
                </Box>
            </Grid>
            {open && <AdminDialog policy={policy} onClose={() => setOpen(false)} onSaved={() => { setOpen(false); onChanged() }} />}
        </Box>
    )
}

function AdminDialog({ policy, onClose, onSaved }: { policy: ApiPolicyDetail; onClose: () => void; onSaved: () => void }) {
    const s = (v: unknown) => (v === null || v === undefined ? "" : String(v))
    const [f, setF] = useState({
        currency: (policy.currency ?? "IDR") as Currency, rate: s(policy.exchange_rate === "1.000000" ? "" : policy.exchange_rate),
        siFc: s(policy.sum_insured_fc), premFc: s(policy.premium_fc),
        cnNumber: s(policy.covernote_number), cnDate: s(policy.covernote_date), cnExpiry: s(policy.covernote_expiry),
        received: s(policy.policy_doc_received_date), lead: s(policy.renewal_lead_days),
    })
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<FormError | null>(null)
    const [fieldErr, setFieldErr] = useState<{ rate?: string; siFc?: string; premFc?: string }>({})
    const set = (p: Partial<typeof f>) => {
        setF(x => ({ ...x, ...p }))
        setFieldErr(e => ({ ...e, ...Object.fromEntries(Object.keys(p).map(k => [k, undefined])) }))
    }
    const foreign = f.currency !== "IDR"
    const rateN = Number(f.rate.replace(",", "."))

    async function submit() {
        if (foreign) {
            const found: typeof fieldErr = {}
            if (!(rateN > 0)) found.rate = "Isi kurs ke rupiah"
            if (!f.siFc) found.siFc = `TSI (${f.currency}) wajib diisi`
            if (!f.premFc) found.premFc = `Premi (${f.currency}) wajib diisi`
            if (Object.keys(found).length > 0) { setFieldErr(found); return }
        }
        setFieldErr({})
        setSaving(true); setError(null)
        try {
            await updatePolicyAdmin(policy.policy_id, {
                currency: f.currency, ...(foreign ? { exchange_rate: rateN, sum_insured_fc: f.siFc ? Number(f.siFc) : null, premium_fc: f.premFc ? Number(f.premFc) : null } : {}),
                covernote_number: f.cnNumber.trim() || null, covernote_date: f.cnDate || null, covernote_expiry: f.cnExpiry || null,
                policy_doc_received_date: f.received || null, renewal_lead_days: f.lead ? Number(f.lead) : null,
            })
            onSaved()
        } catch (err) { setError(errorInfo(err, "Gagal menyimpan")); setSaving(false) }
    }

    return (
        <FormDialog title="Mata uang, covernote & pengingat" size="560px" saving={saving} error={error} onClose={onClose} onSubmit={submit}>
            <FormRow>
                <Box gridColumn={foreign ? undefined : "1 / -1"}>
                    <FormField label="Mata uang polis">
                        <SearchSelect value={f.currency} onChange={(v) => set({ currency: v as Currency })} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
                    </FormField>
                </Box>
                {foreign && <CheckedField label={`Kurs 1 ${f.currency} (Rp)`} required error={fieldErr.rate}><Input {...CLAIM_INPUT} {...errBorder(fieldErr.rate)} placeholder="mis. 16500" inputMode="decimal" value={f.rate} onChange={(e) => set({ rate: e.target.value.replace(/[^\d.,]/g, "") })} /></CheckedField>}
            </FormRow>
            {foreign && (
                <FormRow>
                    <CheckedField label={`TSI (${f.currency})`} required error={fieldErr.siFc} hint={rateN > 0 && f.siFc ? `≈ ${fmtIDR(Number(f.siFc) * rateN)}` : undefined}>
                        <Input {...CLAIM_INPUT} {...errBorder(fieldErr.siFc)} placeholder="0" inputMode="decimal" value={f.siFc} onChange={(e) => set({ siFc: e.target.value.replace(/[^\d.]/g, "") })} />
                    </CheckedField>
                    <CheckedField label={`Premi (${f.currency})`} required error={fieldErr.premFc} hint={rateN > 0 && f.premFc ? `≈ ${fmtIDR(Number(f.premFc) * rateN)}` : undefined}>
                        <Input {...CLAIM_INPUT} {...errBorder(fieldErr.premFc)} placeholder="0" inputMode="decimal" value={f.premFc} onChange={(e) => set({ premFc: e.target.value.replace(/[^\d.]/g, "") })} />
                    </CheckedField>
                </FormRow>
            )}
            <FormRow>
                <FormField label="No. covernote"><Input {...CLAIM_INPUT} placeholder="mis. CN-2026-0001" maxLength={60} value={f.cnNumber} onChange={(e) => set({ cnNumber: e.target.value })} /></FormField>
                <FormField label="Tanggal covernote"><Input {...CLAIM_INPUT} type="date" value={f.cnDate} onChange={(e) => set({ cnDate: e.target.value })} /></FormField>
            </FormRow>
            <FormRow>
                <FormField label="Covernote berlaku s/d"><Input {...CLAIM_INPUT} type="date" value={f.cnExpiry} onChange={(e) => set({ cnExpiry: e.target.value })} /></FormField>
                <FormField label="Polis asli diterima" hint="Isi agar pengingat covernote berhenti"><Input {...CLAIM_INPUT} type="date" value={f.received} onChange={(e) => set({ received: e.target.value })} /></FormField>
            </FormRow>
            <FormField label="Pengingat perpanjangan (hari sebelum berakhir)" hint="Kosongkan untuk mengikuti pengaturan umum">
                <Input {...CLAIM_INPUT} inputMode="numeric" maxLength={3} placeholder="mis. 90" value={f.lead} onChange={(e) => set({ lead: e.target.value.replace(/\D/g, "") })} />
            </FormField>
        </FormDialog>
    )
}

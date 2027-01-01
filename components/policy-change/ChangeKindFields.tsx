"use client"

import { Box, Field, Flex, Input, Text, Textarea } from "@chakra-ui/react"
import { CALC_METHOD_LABELS, type ChangeInfo, type ChangeKind, type EndorsementCalcMethod } from "@/lib/api/policy-change"
import { FormField, FormRow } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { CLAIM_INPUT, MoneyInput } from "@/components/claims/fields"
import { SearchSelect } from "@/components/ui/search-select"

const KINDS: { kind: ChangeKind; title: string; hint: string }[] = [
    { kind: "correction",  title: "Koreksi kesalahan input", hint: "Agen salah mengisi. Tanpa nomor endosemen, tidak perlu persetujuan nasabah." },
    { kind: "endorsement", title: "Endosemen dari penanggung", hint: "Penanggung mengubah kontrak. Catat nomor endosemen dan tanggal efektifnya." },
]

/**
 * "Kenapa diubah?" — picks correction or endorsement and collects what each one needs.
 * `billing`: the change moves premium, so an endorsement also asks how the difference is billed
 * (its own debit / credit note, helpers/endorsements.php). A correction folds into the original note.
 */
export function ChangeKindFields({ value, onChange, billing = false, reasonError = null }: { value: ChangeInfo; onChange: (v: ChangeInfo) => void; billing?: boolean; reasonError?: string | null }) {
    const set = (p: Partial<ChangeInfo>) => onChange({ ...value, ...p })
    return (
        <Flex flexDir="column" gap="10px" p="12px" bg="#F8FAFC" border="1px solid" borderColor="#E2E8F0" borderRadius="8px">
            <Text fontSize="13px" fontWeight="semibold" color="#1C2833">Kenapa diubah?</Text>
            <Flex gap="8px" flexDir={{ base: "column", sm: "row" }}>
                {KINDS.map(k => {
                    const active = value.change_kind === k.kind
                    return (
                        <Box key={k.kind} as="button" flex="1" textAlign="left" p="10px" borderRadius="8px"
                            border="1px solid" borderColor={active ? "#0D1B3E" : "#E2E8F0"} bg={active ? "#EFF6FF" : "white"}
                            aria-pressed={active} onClick={() => set({ change_kind: k.kind })}>
                            <Text fontSize="13px" fontWeight="semibold" color={active ? "#0D1B3E" : "#1C2833"}>{k.title}</Text>
                            <Text fontSize="13px" color="#64748B">{k.hint}</Text>
                        </Box>
                    )
                })}
            </Flex>
            {value.change_kind === "correction" ? (
                <Field.Root required invalid={!!reasonError}>
                    <Field.Label {...FIELD_LABEL}>Alasan koreksi <Field.RequiredIndicator /></Field.Label>
                    <Textarea {...CLAIM_INPUT} rows={2} placeholder="Tulis alasan koreksi" maxLength={500} value={value.reason} onChange={(e) => set({ reason: e.target.value })} />
                    {reasonError
                        ? <Field.ErrorText fontSize="14px">{reasonError}</Field.ErrorText>
                        : <Field.HelperText fontSize="14px" color="#475569">Contoh: salah pilih nasabah, salah ketik uang pertanggungan.</Field.HelperText>}
                </Field.Root>
            ) : (
                <>
                <FormRow>
                    <Field.Root required>
                        <Field.Label {...FIELD_LABEL}>Nomor endosemen <Field.RequiredIndicator /></Field.Label>
                        <Input {...CLAIM_INPUT} placeholder="mis. END-2026-001" maxLength={60} value={value.endorsement_number} onChange={(e) => set({ endorsement_number: e.target.value })} />
                    </Field.Root>
                    <Field.Root required>
                        <Field.Label {...FIELD_LABEL}>Tanggal efektif <Field.RequiredIndicator /></Field.Label>
                        <Input {...CLAIM_INPUT} type="date" value={value.effective_date} onChange={(e) => set({ effective_date: e.target.value })} />
                    </Field.Root>
                </FormRow>
                {billing && (
                    <>
                        <FormField label="Perhitungan premi endosemen"
                            hint="Selisih premi ditagih / dikembalikan lewat nota debit / kredit sendiri. Nota polis awal tidak berubah.">
                            <SearchSelect value={value.calc_method ?? "pro_rata"} onChange={(v) => set({ calc_method: v as EndorsementCalcMethod })}
                                options={(Object.entries(CALC_METHOD_LABELS) as [EndorsementCalcMethod, string][])
                                    .filter(([k]) => k !== "manual").map(([v, label]) => ({ value: v, label }))} />
                        </FormField>
                        <FormRow>
                            <FormField label="Materai nota (Rp)">
                                <MoneyInput value={value.endorsement_materai ?? ""} onChange={(v) => set({ endorsement_materai: v })} />
                            </FormField>
                            <FormField label="Biaya endosemen (Rp)">
                                <MoneyInput value={value.endorsement_biaya_polis ?? ""} onChange={(v) => set({ endorsement_biaya_polis: v })} />
                            </FormField>
                        </FormRow>
                    </>
                )}
                </>
            )}
        </Flex>
    )
}

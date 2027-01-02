"use client"

import { useState } from "react"
import { Field, Input, Text } from "@chakra-ui/react"
import { errorInfo } from "@/lib/api/client"
import { LOST_REASON_LABELS, changeProspectStage, type ApiProspect, type LostReason } from "@/lib/api/prospects"
import { SearchSelect } from "@/components/ui/search-select"
import { FormDialog, FormField, type FormError } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { CLAIM_INPUT } from "@/components/claims/fields"

/** Marks a prospect as lost and records why (price, competitor, no longer needed...). */
export function LostDialog({ prospect, onClose, onSaved }: { prospect: ApiProspect; onClose: () => void; onSaved: (p: ApiProspect) => void }) {
    const [reason, setReason] = useState<LostReason | "">("")
    const [note, setNote] = useState("")
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<FormError | null>(null)
    const [errors, setErrors] = useState<Record<string, string | undefined>>({})

    async function submit() {
        if (!reason) { setErrors({ reason: "Pilih alasan" }); return }
        setErrors({})
        setSaving(true); setError(null)
        try {
            onSaved(await changeProspectStage(prospect.prospect_id, { stage: "lost", lost_reason: reason, lost_note: note.trim() || null }))
        } catch (err) {
            setError(errorInfo(err, "Gagal menyimpan"))
            setSaving(false)
        }
    }

    return (
        <FormDialog title="Tandai Batal" saving={saving} error={error} submitLabel="Tandai Batal" onClose={onClose} onSubmit={submit}>
            <Text fontSize="14px" color="#64748B">Mengapa {prospect.name} tidak jadi? Alasan ini dipakai untuk melihat pola kehilangan prospek.</Text>
            <Field.Root required invalid={!!errors.reason}>
                <Field.Label {...FIELD_LABEL}>Alasan <Field.RequiredIndicator /></Field.Label>
                <SearchSelect value={reason} onChange={(v) => { setReason(v as LostReason); if (errors.reason) setErrors((p) => ({ ...p, reason: undefined })) }} placeholder="Pilih alasan"
                    options={(Object.entries(LOST_REASON_LABELS) as [LostReason, string][]).map(([value, label]) => ({ value, label }))} />
                {errors.reason && <Field.ErrorText fontSize="14px">{errors.reason}</Field.ErrorText>}
            </Field.Root>
            <FormField label="Catatan (opsional)"><Input {...CLAIM_INPUT} placeholder="Tulis catatan (opsional)" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></FormField>
        </FormDialog>
    )
}

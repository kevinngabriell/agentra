"use client"

import { useState } from "react"
import { Field, Input, Textarea } from "@chakra-ui/react"
import { createTask, updateTask, type ApiTask, type TaskInput } from "@/lib/api/tasks"
import { errorInfo } from "@/lib/api/client"
import { localISODate } from "@/lib/format"
import { FormDialog, FormField, type FormError } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { CLAIM_INPUT } from "@/components/claims/fields"

export interface TaskLink {
    customer_id?: string
    policy_id?: string
    claim_id?: string
    /** Shown under the title so the agent can see what the task is attached to. */
    label?: string
}

/** Create (task omitted) or edit a task. `link` fixes the customer / policy / claim for a new one. */
export function TaskDialog({ task, link, onClose, onSaved }: {
    task?: ApiTask
    link?: TaskLink
    onClose: () => void
    onSaved: () => void
}) {
    const [title, setTitle] = useState(task?.title ?? "")
    const [due, setDue]     = useState(task?.due_date ?? localISODate())
    const [notes, setNotes] = useState(task?.notes ?? "")
    const [saving, setSaving] = useState(false)
    const [error, setError]   = useState<FormError | null>(null)
    const [errors, setErrors] = useState<Record<string, string | undefined>>({})

    async function submit() {
        const next: Record<string, string | undefined> = {}
        if (!title.trim()) next.title = "Judul tugas wajib diisi"
        if (!due) next.due = "Tanggal jatuh tempo wajib diisi"
        if (Object.keys(next).length) { setErrors(next); return }
        setErrors({})
        const data: TaskInput = {
            title: title.trim(), due_date: due, notes: notes.trim(),
            customer_id: task?.customer_id ?? link?.customer_id ?? null,
            policy_id:   task?.policy_id   ?? link?.policy_id   ?? null,
            claim_id:    task?.claim_id    ?? link?.claim_id    ?? null,
        }
        setSaving(true)
        setError(null)
        try {
            if (task) await updateTask(task.task_id, data)
            else await createTask(data)
            onSaved()
        } catch (err: unknown) {
            setError(errorInfo(err, "Gagal menyimpan tugas"))
            setSaving(false)
        }
    }

    return (
        <FormDialog title={task ? "Ubah Tugas" : "Tugas Baru"} saving={saving} error={error} onClose={onClose} onSubmit={submit}>
            <Field.Root required invalid={!!errors.title}>
                <Field.Label {...FIELD_LABEL}>Judul <Field.RequiredIndicator /></Field.Label>
                <Input {...CLAIM_INPUT} value={title} maxLength={200} placeholder="mis. Telepon nasabah untuk survei"
                    onChange={(e) => { setTitle(e.target.value); if (errors.title) setErrors((p) => ({ ...p, title: undefined })) }} />
                {errors.title
                    ? <Field.ErrorText fontSize="14px">{errors.title}</Field.ErrorText>
                    : link?.label && <Field.HelperText fontSize="14px" color="#475569">{`Terkait: ${link.label}`}</Field.HelperText>}
            </Field.Root>
            <Field.Root required invalid={!!errors.due}>
                <Field.Label {...FIELD_LABEL}>Jatuh tempo <Field.RequiredIndicator /></Field.Label>
                <Input {...CLAIM_INPUT} type="date" value={due}
                    onChange={(e) => { setDue(e.target.value); if (errors.due) setErrors((p) => ({ ...p, due: undefined })) }} />
                {errors.due && <Field.ErrorText fontSize="14px">{errors.due}</Field.ErrorText>}
            </Field.Root>
            <FormField label="Catatan (opsional)">
                <Textarea {...CLAIM_INPUT} placeholder="Tulis catatan (opsional)" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </FormField>
        </FormDialog>
    )
}

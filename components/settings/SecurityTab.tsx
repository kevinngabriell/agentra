"use client"

import { Field, Flex, Input } from "@chakra-ui/react"
import { useState } from "react"
import { errorInfo } from "@/lib/api/client"
import { changePassword } from "@/lib/api/user"
import { FormDialog } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { InfoList, SettingsCard, Toast } from "./ui"

export function SecurityTab() {
  const [editing, setEditing] = useState(false)
  const [notice, setNotice]   = useState<{ type: "success" | "error"; msg: string } | null>(null)

  return (
    <Flex flexDir="column" gap="16px">
      {notice && <Toast type={notice.type} message={notice.msg} />}

      <SettingsCard
        title="Kata Sandi"
        description="Dipakai untuk masuk ke Agentra. Pakai minimal 8 karakter, berisi huruf dan angka."
        actionLabel="Ganti kata sandi"
        onAction={() => { setNotice(null); setEditing(true) }}
      >
        <InfoList items={[{ label: "Kata sandi", value: "••••••••" }]} />
      </SettingsCard>

      {editing && (
        <PasswordDialog
          onClose={() => setEditing(false)}
          onSaved={() => setNotice({ type: "success", msg: "Kata sandi berhasil diganti." })}
        />
      )}
    </Flex>
  )
}

function PasswordDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [currentPwd, setCurrentPwd] = useState("")
  const [newPwd, setNewPwd]         = useState("")
  const [confirmPwd, setConfirmPwd] = useState("")
  const [saving, setSaving]         = useState(false)
  const [error, setError]           = useState<{ message: string; requestId?: string } | null>(null)
  const [closed, setClosed]         = useState(false)

  async function handleChange() {
    if (!currentPwd) return setError({ message: "Kata sandi saat ini belum diisi" })
    if (!newPwd || newPwd.length < 8) return setError({ message: "Kata sandi baru minimal 8 karakter" })
    // Same rule as registration and password reset.
    if (!/[A-Za-z]/.test(newPwd) || !/[0-9]/.test(newPwd)) return setError({ message: "Kata sandi baru harus berisi huruf dan angka" })
    if (newPwd !== confirmPwd) return setError({ message: "Kata sandi baru dan ketikan ulangnya tidak sama" })

    setSaving(true)
    setError(null)
    try {
      await changePassword(currentPwd, newPwd)
      onSaved()
      setClosed(true)
    } catch (err: unknown) {
      setError(errorInfo(err, "Kata sandi belum bisa diganti"))
      setSaving(false)
    }
  }

  return (
    <FormDialog title="Ganti Kata Sandi" submitLabel="Ganti Kata Sandi" saving={saving} error={error} closed={closed} onClose={onClose} onSubmit={handleChange}>
      <Field.Root>
        <Field.Label {...FIELD_LABEL}>Kata sandi saat ini</Field.Label>
        <Input type="password" autoComplete="current-password" value={currentPwd} placeholder="••••••••" fontSize="15px" h="44px"
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCurrentPwd(e.target.value)} />
      </Field.Root>
      <Field.Root>
        <Field.Label {...FIELD_LABEL}>Kata sandi baru</Field.Label>
        <Input type="password" autoComplete="new-password" value={newPwd} placeholder="Minimal 8 karakter, berisi huruf dan angka" fontSize="15px" h="44px"
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPwd(e.target.value)} />
      </Field.Root>
      <Field.Root>
        <Field.Label {...FIELD_LABEL}>Ketik ulang kata sandi baru</Field.Label>
        <Input type="password" autoComplete="new-password" value={confirmPwd} placeholder="Ketik ulang kata sandi baru" fontSize="15px" h="44px"
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setConfirmPwd(e.target.value)} />
      </Field.Root>
    </FormDialog>
  )
}

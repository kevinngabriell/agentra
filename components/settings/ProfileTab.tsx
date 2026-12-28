"use client"

import { Field, Flex, Input, InputGroup } from "@chakra-ui/react"
import { useState } from "react"
import { errorInfo } from "@/lib/api/client"
import { formatLocalPhone, localPhoneDigits, toApiPhone } from "@/lib/format"
import { updateProfile, type UserProfile } from "@/lib/api/user"
import { FormDialog } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { EMPTY_VALUE, InfoList, SettingsCard, Toast } from "./ui"

export function ProfileTab({ user, onUpdate }: { user: UserProfile; onUpdate: (u: UserProfile) => void }) {
  const [editing, setEditing] = useState(false)
  const [notice, setNotice]   = useState<{ type: "success" | "error"; msg: string } | null>(null)

  return (
    <Flex flexDir="column" gap="16px">
      {notice && <Toast type={notice.type} message={notice.msg} />}

      <SettingsCard
        title="Data Diri"
        description="Nama ini tampil di halaman Beranda. Nomor telepon dipakai untuk WhatsApp."
        actionLabel="Ubah data diri"
        onAction={() => { setNotice(null); setEditing(true) }}
      >
        <InfoList items={[
          { label: "Nama lengkap", value: user.first_name || EMPTY_VALUE },
          { label: "Nomor telepon", value: user.phone_number ? `+62 ${formatLocalPhone(user.phone_number)}` : EMPTY_VALUE },
        ]} />
      </SettingsCard>

      <SettingsCard title="Akun Masuk" description="Email dan nama pengguna dipakai untuk masuk. Keduanya tidak bisa diubah dari sini.">
        <InfoList items={[
          { label: "Alamat email", value: user.email },
          { label: "Nama pengguna", value: user.username },
        ]} />
      </SettingsCard>

      {editing && (
        <ProfileDialog
          user={user}
          onClose={() => setEditing(false)}
          onSaved={(updated) => { onUpdate(updated); setNotice({ type: "success", msg: "Data diri berhasil diperbarui." }) }}
        />
      )}
    </Flex>
  )
}

function ProfileDialog({ user, onClose, onSaved }: { user: UserProfile; onClose: () => void; onSaved: (u: UserProfile) => void }) {
  const [firstName, setFirstName]   = useState(user.first_name ?? "")
  // Shown without the country code ("811-4411-307"); the API gets "628114411307".
  const [phone, setPhone]           = useState(formatLocalPhone(user.phone_number))
  const [currentPassword, setCurrentPassword] = useState("")
  const [errors, setErrors]         = useState<{ name?: string; phone?: string; password?: string }>({})
  const [saving, setSaving]         = useState(false)
  const [error, setError]           = useState<{ message: string; requestId?: string } | null>(null)
  const [closed, setClosed]         = useState(false)
  // Changing the phone number (the reset-password channel) requires the current password (AC-09).
  const phoneChanged = localPhoneDigits(phone) !== localPhoneDigits(formatLocalPhone(user.phone_number))

  function validate() {
    const errs: { name?: string; phone?: string; password?: string } = {}
    if (!firstName.trim()) errs.name = "Nama lengkap wajib diisi"
    const digits = localPhoneDigits(phone)
    if (!digits) errs.phone = "Nomor telepon wajib diisi"
    else if (!/^8\d{8,11}$/.test(digits)) errs.phone = "Nomor telepon tidak valid. Contoh: 811-4411-307"
    if (phoneChanged && !errs.phone && !currentPassword) errs.password = "Masukkan password saat ini untuk mengganti nomor telepon"
    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  async function handleSave() {
    setError(null)
    if (!validate()) return
    setSaving(true)
    const name = firstName.trim()
    const apiPhone = toApiPhone(phone)
    try {
      const updated = await updateProfile({
        first_name: name,
        phone_number: apiPhone,
        language: user.language ?? "id", // kept as-is; the language selector is hidden (FF-29)
        ...(phoneChanged ? { current_password: currentPassword } : {}),
      })
      // Some deployments answer the PUT without echoing the profile; never replace the user with undefined.
      onSaved(updated ?? { ...user, first_name: name, phone_number: apiPhone })
      setClosed(true)
    } catch (err: unknown) {
      setError(errorInfo(err, "Profil belum bisa disimpan"))
      setSaving(false)
    }
  }

  return (
    <FormDialog title="Ubah Data Diri" saving={saving} error={error} closed={closed} onClose={onClose} onSubmit={handleSave}>
      <Field.Root required invalid={!!errors.name}>
        <Field.Label {...FIELD_LABEL}>Nama lengkap <Field.RequiredIndicator /></Field.Label>
        <Input value={firstName} placeholder="Contoh: Budi Santoso" fontSize="15px" h="44px"
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setFirstName(e.target.value); if (errors.name) setErrors((p) => ({ ...p, name: undefined })) }} />
        {errors.name && <Field.ErrorText fontSize="14px">{errors.name}</Field.ErrorText>}
      </Field.Root>

      <Field.Root required invalid={!!errors.phone}>
        <Field.Label {...FIELD_LABEL}>Nomor telepon <Field.RequiredIndicator /></Field.Label>
        <InputGroup width="100%" startAddon="+62">
          <Input type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} placeholder="811-4411-307" fontSize="15px" h="44px"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setPhone(formatLocalPhone(e.target.value)); if (errors.phone) setErrors((p) => ({ ...p, phone: undefined })) }} />
        </InputGroup>
        {errors.phone
          ? <Field.ErrorText fontSize="14px">{errors.phone}</Field.ErrorText>
          : <Field.HelperText fontSize="14px" color="#475569">Tanpa angka 0 di depan. Nomor ini dipakai untuk WhatsApp.</Field.HelperText>}
      </Field.Root>

      {phoneChanged && (
        <Field.Root required invalid={!!errors.password}>
          <Field.Label {...FIELD_LABEL}>Password saat ini <Field.RequiredIndicator /></Field.Label>
          <Input type="password" autoComplete="current-password" value={currentPassword} fontSize="15px" h="44px"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setCurrentPassword(e.target.value); if (errors.password) setErrors((p) => ({ ...p, password: undefined })) }} />
          {errors.password
            ? <Field.ErrorText fontSize="14px">{errors.password}</Field.ErrorText>
            : <Field.HelperText fontSize="14px" color="#475569">Diperlukan karena nomor ini dipakai untuk reset password.</Field.HelperText>}
        </Field.Root>
      )}
    </FormDialog>
  )
}

"use client"

import { Box, Button, Field, Flex, Grid, Input, InputGroup, Text } from "@chakra-ui/react"
import { useState } from "react"
import { errorMessage } from "@/lib/api/client"
import { formatLocalPhone, localPhoneDigits, toApiPhone } from "@/lib/format"
import { updateProfile, type UserProfile } from "@/lib/api/user"
import { lbl, TWO_COL, Toast } from "./ui"

export function ProfileTab({ user, onUpdate }: { user: UserProfile; onUpdate: (u: UserProfile) => void }) {
  const [firstName, setFirstName]   = useState(user.first_name ?? "")
  // Shown without the country code ("811-4411-307"); the API gets "628114411307".
  const [phone, setPhone]           = useState(formatLocalPhone(user.phone_number))
  const [errors, setErrors]         = useState<{ name?: string; phone?: string; password?: string }>({})
  // Changing the phone number (the reset-password channel) requires the current password (AC-09).
  const [currentPassword, setCurrentPassword] = useState("")
  const phoneChanged = localPhoneDigits(phone) !== localPhoneDigits(formatLocalPhone(user.phone_number))
  const language = user.language ?? "id" // kept as-is on save; the selector is hidden (FF-29)
  const [saving, setSaving]         = useState(false)
  const [feedback, setFeedback]     = useState<{ type: "success" | "error"; msg: string } | null>(null)
  // The form is initialised from `user` once; after a save the API's response is what the
  // user just typed, so there is nothing to re-sync (the old effect only caused a re-render).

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
    setFeedback(null)
    if (!validate()) return

    setSaving(true)
    const name = firstName.trim()
    const apiPhone = toApiPhone(phone)
    try {
      const updated = await updateProfile({
        first_name: name,
        phone_number: apiPhone,
        language,
        ...(phoneChanged ? { current_password: currentPassword } : {}),
      })
      setCurrentPassword("")
      // Some deployments answer the PUT without echoing the profile; never replace the user with undefined.
      onUpdate(updated ?? { ...user, first_name: name, phone_number: apiPhone, language })
      setFeedback({ type: "success", msg: "Profil berhasil diperbarui." })
    } catch (err: unknown) {
      setFeedback({ type: "error", msg: errorMessage(err, "Profil belum bisa disimpan") })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Grid templateColumns={TWO_COL} gap="16px" alignItems="start">
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
        <Flex borderLeft="4px solid" borderColor="#0D1B3E" pl="12px" mb="24px">
          <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">Data Diri Anda</Text>
        </Flex>

        <Flex flexDir="column" gap="16px">
          <Field.Root required invalid={!!errors.name}>
            <Field.Label {...lbl}>Nama lengkap <Field.RequiredIndicator /></Field.Label>
            <Input
              value={firstName} placeholder="Contoh: Budi Santoso"
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                setFirstName(e.target.value)
                if (errors.name) setErrors((p) => ({ ...p, name: undefined }))
              }}
              fontSize="15px"
            />
            {errors.name && <Field.ErrorText fontSize="14px">{errors.name}</Field.ErrorText>}
          </Field.Root>

          <Field.Root required invalid={!!errors.phone}>
            <Field.Label {...lbl}>Nomor telepon <Field.RequiredIndicator /></Field.Label>
            <InputGroup width="100%" startAddon="+62">
              <Input
                type="tel" inputMode="numeric" autoComplete="tel-national"
                value={phone} placeholder="811-4411-307"
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  setPhone(formatLocalPhone(e.target.value))
                  if (errors.phone) setErrors((p) => ({ ...p, phone: undefined }))
                }}
                fontSize="15px"
              />
            </InputGroup>
            {errors.phone
              ? <Field.ErrorText fontSize="14px">{errors.phone}</Field.ErrorText>
              : <Field.HelperText fontSize="14px" color="#475569">Tanpa angka 0 di depan. Nomor ini dipakai untuk WhatsApp.</Field.HelperText>}
          </Field.Root>

          {phoneChanged && (
            <Field.Root required invalid={!!errors.password}>
              <Field.Label {...lbl}>Password saat ini <Field.RequiredIndicator /></Field.Label>
              <Input
                type="password" autoComplete="current-password" value={currentPassword}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  setCurrentPassword(e.target.value)
                  if (errors.password) setErrors((p) => ({ ...p, password: undefined }))
                }}
                fontSize="15px"
              />
              {errors.password
                ? <Field.ErrorText fontSize="14px">{errors.password}</Field.ErrorText>
                : <Field.HelperText fontSize="14px" color="#475569">Diperlukan karena nomor ini dipakai untuk reset password.</Field.HelperText>}
            </Field.Root>
          )}

          {/* The display-language selector is hidden until the UI is actually translated: it was saved to the profile but never read (FF-29). */}

          {feedback && <Toast type={feedback.type} message={feedback.msg} />}

          <Button
            bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" borderRadius="10px" h="44px"
            px="28px" w="max-content"
            loading={saving}
            onClick={handleSave}
          >
            Simpan Perubahan
          </Button>
        </Flex>
      </Box>

      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
        <Flex borderLeft="4px solid" borderColor="#64748B" pl="12px" mb="24px">
          <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">Akun Masuk</Text>
        </Flex>

        <Flex flexDir="column" gap="16px">
          <Field.Root>
            <Field.Label {...lbl}>Alamat email</Field.Label>
            <Input value={user.email} disabled bg="#F8FAFC" fontSize="15px" h="44px" />
            <Field.HelperText fontSize="15px" color="#475569">Alamat email tidak bisa diubah di sini</Field.HelperText>
          </Field.Root>

          <Field.Root>
            <Field.Label {...lbl}>Nama pengguna</Field.Label>
            <Input value={user.username} disabled bg="#F8FAFC" fontSize="15px" h="44px" />
          </Field.Root>
        </Flex>
      </Box>
    </Grid>
  )
}

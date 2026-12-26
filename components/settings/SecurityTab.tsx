"use client"

import { Box, Button, Field, Flex, Grid, Input, Text } from "@chakra-ui/react"
import { useState } from "react"
import { LuCheck } from "react-icons/lu"
import { errorMessage } from "@/lib/api/client"
import { changePassword } from "@/lib/api/user"
import { lbl, TWO_COL, Toast } from "./ui"

export function SecurityTab() {
  const [currentPwd, setCurrentPwd] = useState("")
  const [newPwd, setNewPwd]         = useState("")
  const [confirmPwd, setConfirmPwd] = useState("")
  const [saving, setSaving]         = useState(false)
  const [feedback, setFeedback]     = useState<{ type: "success" | "error"; msg: string } | null>(null)

  async function handleChange() {
    if (!currentPwd) {
      setFeedback({ type: "error", msg: "Kata sandi saat ini belum diisi" })
      return
    }
    if (!newPwd || newPwd.length < 8) {
      setFeedback({ type: "error", msg: "Kata sandi baru minimal 8 karakter" })
      return
    }
    // Same rule as registration and password reset.
    if (!/[A-Za-z]/.test(newPwd) || !/[0-9]/.test(newPwd)) {
      setFeedback({ type: "error", msg: "Kata sandi baru harus berisi huruf dan angka" })
      return
    }
    if (newPwd !== confirmPwd) {
      setFeedback({ type: "error", msg: "Kata sandi baru dan ketikan ulangnya tidak sama" })
      return
    }


    setSaving(true)
    setFeedback(null)
    try {
      await changePassword(currentPwd, newPwd)
      setFeedback({ type: "success", msg: "Kata sandi berhasil diganti." })
      setCurrentPwd(""); setNewPwd(""); setConfirmPwd("")
    } catch (err: unknown) {
      setFeedback({ type: "error", msg: errorMessage(err, "Kata sandi belum bisa diganti") })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Grid templateColumns={TWO_COL} gap="16px" alignItems="start">
    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
      <Flex borderLeft="4px solid" borderColor="#0D1B3E" pl="12px" mb="24px">
        <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">Ganti Kata Sandi</Text>
      </Flex>

      <Flex flexDir="column" gap="16px">
        <Field.Root>
          <Field.Label {...lbl}>Kata sandi saat ini</Field.Label>
          <Input type="password" autoComplete="current-password" value={currentPwd} placeholder="••••••••"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCurrentPwd(e.target.value)}
            fontSize="15px" h="44px" />
        </Field.Root>

        <Field.Root>
          <Field.Label {...lbl}>Kata sandi baru</Field.Label>
          <Input type="password" autoComplete="new-password" value={newPwd} placeholder="Minimal 8 karakter, berisi huruf dan angka"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setNewPwd(e.target.value)}
            fontSize="15px" h="44px" />
        </Field.Root>

        <Field.Root>
          <Field.Label {...lbl}>Ketik ulang kata sandi baru</Field.Label>
          <Input type="password" autoComplete="new-password" value={confirmPwd} placeholder="Ketik ulang kata sandi baru"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setConfirmPwd(e.target.value)}
            fontSize="15px" h="44px" />
        </Field.Root>

        {feedback && <Toast type={feedback.type} message={feedback.msg} />}

        <Button
          bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" borderRadius="8px"
          px="24px" w="max-content"
          loading={saving}
          onClick={handleChange}
        >
          Ubah Password
        </Button>
      </Flex>
    </Box>

    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
      <Flex borderLeft="4px solid" borderColor="#16A34A" pl="12px" mb="20px">
        <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">Tips Kata Sandi yang Aman</Text>
      </Flex>
      <Flex flexDir="column" gap="12px">
        {[
          "Minimal 8 karakter.",
          "Berisi huruf dan angka.",
          "Jangan memakai tanggal lahir atau nomor telepon.",
          "Jangan berikan kata sandi kepada siapa pun, termasuk orang yang mengaku dari Agentra.",
        ].map((t) => (
          <Flex key={t} gap="10px" align="flex-start">
            <Box mt="3px" flexShrink={0}><LuCheck size={16} color="#16A34A" /></Box>
            <Text fontSize="15px" color="#334155" lineHeight="1.5">{t}</Text>
          </Flex>
        ))}
      </Flex>
    </Box>
    </Grid>
  )
}

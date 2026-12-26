"use client"

import { useEffect, useState } from "react"
import { Box, Button, Field, Flex, Grid, Input, Skeleton, Text } from "@chakra-ui/react"
import { errorMessage } from "@/lib/api/client"
import { getAgencyProfile, updateAgencyProfile, type AgencyProfile } from "@/lib/api/user"
import { Toast, TWO_COL, lbl } from "./ui"

type Form = Record<keyof AgencyProfile, string>

const SECTIONS: { title: string; fields: { key: keyof AgencyProfile; label: string; max: number; placeholder: string }[] }[] = [
  {
    title: "Identitas Agensi",
    fields: [
      { key: "agency_name", label: "Nama agensi", max: 150, placeholder: "Contoh: Agensi Sejahtera" },
      { key: "address", label: "Alamat", max: 300, placeholder: "Alamat kantor" },
      { key: "phone", label: "Telepon", max: 30, placeholder: "021-555-0100" },
      { key: "email", label: "Email", max: 150, placeholder: "admin@agensi.co.id" },
    ],
  },
  {
    title: "Rekening untuk Pembayaran Premi",
    fields: [
      { key: "bank_name", label: "Nama bank", max: 100, placeholder: "Contoh: BCA" },
      { key: "bank_account_number", label: "Nomor rekening", max: 40, placeholder: "1234567890" },
      { key: "bank_account_name", label: "Atas nama", max: 150, placeholder: "Nama pemilik rekening" },
    ],
  },
]

function toForm(p: AgencyProfile): Form {
  return Object.fromEntries(SECTIONS.flatMap((s) => s.fields).map(({ key }) => [key, p[key] ?? ""])) as Form
}

export function AgencyTab() {
  const [form, setForm] = useState<Form | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null)

  useEffect(() => {
    getAgencyProfile()
      .then((p) => setForm(toForm(p)))
      .catch((err: unknown) => setLoadError(errorMessage(err, "Data agensi belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")))
  }, [])

  async function save() {
    if (!form) return
    setSaving(true)
    setFeedback(null)
    try {
      setForm(toForm(await updateAgencyProfile(form)))
      setFeedback({ type: "success", msg: "Profil agensi disimpan." })
    } catch (err: unknown) {
      setFeedback({ type: "error", msg: errorMessage(err, "Profil agensi belum bisa disimpan") })
    } finally {
      setSaving(false)
    }
  }

  if (loadError) return <Text color="#DC2626" fontSize="15px">{loadError}</Text>
  if (!form) return <Skeleton h="320px" borderRadius="12px" />

  return (
    <Flex flexDir="column" gap="16px">
      <Grid templateColumns={TWO_COL} gap="16px" alignItems="start">
        {SECTIONS.map((s) => (
          <Box key={s.title} bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
            <Flex borderLeft="4px solid" borderColor="#0D1B3E" pl="12px" mb="24px">
              <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">{s.title}</Text>
            </Flex>
            <Flex flexDir="column" gap="16px">
              {s.fields.map((f) => (
                <Field.Root key={f.key}>
                  <Field.Label {...lbl}>{f.label}</Field.Label>
                  <Input value={form[f.key]} maxLength={f.max} placeholder={f.placeholder} fontSize="15px" h="44px"
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [f.key]: e.target.value })} />
                </Field.Root>
              ))}
            </Flex>
          </Box>
        ))}
      </Grid>
      {feedback && <Toast type={feedback.type} message={feedback.msg} />}
      <Button bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" borderRadius="8px" px="24px" h="44px" w="max-content" loading={saving} onClick={save}>
        Simpan
      </Button>
    </Flex>
  )
}

"use client"

import { useEffect, useState } from "react"
import { Field, Flex, Input, Skeleton } from "@chakra-ui/react"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import { getAgencyProfile, updateAgencyProfile, type AgencyProfile } from "@/lib/api/user"
import { FormDialog } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { EMPTY_VALUE, InfoList, SettingsCard, Toast } from "./ui"

type FieldDef = { key: keyof AgencyProfile; label: string; max: number; placeholder: string }

const SECTIONS: { id: "identity" | "bank"; title: string; description: string; fields: FieldDef[] }[] = [
  {
    id: "identity",
    title: "Identitas Agensi",
    description: "Nama dan alamat agensi yang tercantum di invoice untuk nasabah.",
    fields: [
      { key: "agency_name", label: "Nama agensi", max: 150, placeholder: "Contoh: Agensi Sejahtera" },
      { key: "address", label: "Alamat", max: 300, placeholder: "Alamat kantor" },
      { key: "phone", label: "Telepon", max: 30, placeholder: "021-555-0100" },
      { key: "email", label: "Email", max: 150, placeholder: "admin@agensi.co.id" },
    ],
  },
  {
    id: "bank",
    title: "Rekening untuk Pembayaran Premi",
    description: "Nasabah transfer premi ke rekening ini. Nomornya tercetak di invoice.",
    fields: [
      { key: "bank_name", label: "Nama bank", max: 100, placeholder: "Contoh: BCA" },
      { key: "bank_account_number", label: "Nomor rekening", max: 40, placeholder: "1234567890" },
      { key: "bank_account_name", label: "Atas nama", max: 150, placeholder: "Nama pemilik rekening" },
    ],
  },
]

export function AgencyTab() {
  const [profile, setProfile] = useState<AgencyProfile | null>(null)
  const [loadError, setLoadError] = useState<{ message: string; requestId?: string } | null>(null)
  const [editing, setEditing] = useState<(typeof SECTIONS)[number]["id"] | null>(null)
  const [notice, setNotice]   = useState<{ type: "success" | "error"; msg: string } | null>(null)

  useEffect(() => {
    getAgencyProfile()
      .then(setProfile)
      .catch((err: unknown) => setLoadError(errorInfo(err, "Data agensi belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")))
  }, [])

  if (loadError) return <ErrorAlert status="error" message={loadError.message} requestId={loadError.requestId} />
  if (!profile) return <Skeleton h="320px" borderRadius="12px" />

  const active = SECTIONS.find((s) => s.id === editing)

  return (
    <Flex flexDir="column" gap="16px">
      {notice && <Toast type={notice.type} message={notice.msg} />}

      {SECTIONS.map((s) => (
        <SettingsCard
          key={s.id}
          title={s.title}
          description={s.description}
          actionLabel="Ubah"
          onAction={() => { setNotice(null); setEditing(s.id) }}
        >
          <InfoList items={s.fields.map((f) => ({
            label: f.label,
            value: profile[f.key] || EMPTY_VALUE,
          }))} />
        </SettingsCard>
      ))}

      {active && (
        <AgencyDialog
          title={active.title}
          fields={active.fields}
          profile={profile}
          onClose={() => setEditing(null)}
          onSaved={(p) => { setProfile(p); setNotice({ type: "success", msg: `${active.title} disimpan.` }) }}
        />
      )}
    </Flex>
  )
}

function AgencyDialog({ title, fields, profile, onClose, onSaved }: {
  title: string
  fields: FieldDef[]
  profile: AgencyProfile
  onClose: () => void
  onSaved: (p: AgencyProfile) => void
}) {
  // Only this section's fields are edited; the rest of the saved profile is sent back unchanged.
  const [form, setForm] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, profile[f.key] ?? ""])))
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState<{ message: string; requestId?: string } | null>(null)
  const [closed, setClosed] = useState(false)

  async function save() {
    setSaving(true)
    setError(null)
    try {
      const updated = await updateAgencyProfile({ ...profile, ...form })
      onSaved(updated)
      setClosed(true)
    } catch (err: unknown) {
      setError(errorInfo(err, "Profil agensi belum bisa disimpan"))
      setSaving(false)
    }
  }

  return (
    <FormDialog title={`Ubah ${title}`} saving={saving} error={error} closed={closed} onClose={onClose} onSubmit={save}>
      {fields.map((f) => (
        <Field.Root key={f.key}>
          <Field.Label {...FIELD_LABEL}>{f.label}</Field.Label>
          <Input value={form[f.key] ?? ""} maxLength={f.max} placeholder={f.placeholder} fontSize="15px" h="44px"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [f.key]: e.target.value })} />
        </Field.Root>
      ))}
    </FormDialog>
  )
}

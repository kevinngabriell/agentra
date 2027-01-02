"use client"

import { useEffect, useState } from "react"
import { Field, Flex, Input, Skeleton, Textarea } from "@chakra-ui/react"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import { getAgencyProfile, updateAgencyProfile, type AgencyProfile } from "@/lib/api/user"
import { FormDialog } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { EMPTY_VALUE, InfoList, SettingsCard, Toast } from "./ui"

// required mengikuti halaman registrasi: nama bisnis, telepon, dan email wajib; alamat tidak diisi saat registrasi.
type FieldDef = { key: keyof AgencyProfile; label: string; max: number; placeholder: string; required?: boolean; multiline?: boolean }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// allOrNone: kalau salah satu field diisi, semua harus diisi; kalau semua kosong, boleh disimpan.
const SECTIONS: { id: "identity" | "bank"; title: string; description: string; fields: FieldDef[]; allOrNone?: boolean }[] = [
  {
    id: "identity",
    title: "Identitas Agensi",
    description: "Nama dan alamat agensi yang tercantum di invoice untuk nasabah.",
    fields: [
      { key: "agency_name", label: "Nama agensi", max: 150, placeholder: "Contoh: Agensi Sejahtera", required: true },
      { key: "address", label: "Alamat", max: 300, placeholder: "Alamat kantor", multiline: true },
      { key: "phone", label: "Telepon", max: 30, placeholder: "021-555-0100", required: true },
      { key: "email", label: "Email", max: 150, placeholder: "admin@agensi.co.id", required: true },
    ],
  },
  {
    id: "bank",
    title: "Rekening untuk Pembayaran Premi",
    description: "Nasabah transfer premi ke rekening ini. Nomornya tercetak di invoice.",
    allOrNone: true,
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
          allOrNone={!!active.allOrNone}
          profile={profile}
          onClose={() => setEditing(null)}
          onSaved={(p) => { setProfile(p); setNotice({ type: "success", msg: `${active.title} disimpan.` }) }}
        />
      )}
    </Flex>
  )
}

function AgencyDialog({ title, fields, allOrNone, profile, onClose, onSaved }: {
  title: string
  fields: FieldDef[]
  allOrNone: boolean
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
  // Error per field: ditampilkan di bawah masing-masing field dengan border merah.
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function setValue(key: string, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }))
    setFieldErrors((prev) => { if (!prev[key]) return prev; const next = { ...prev }; delete next[key]; return next })
  }

  function validate(): Record<string, string> {
    const errs: Record<string, string> = {}
    const isEmpty = (f: FieldDef) => !(form[f.key] ?? "").trim()
    for (const f of fields) {
      if (f.required && isEmpty(f)) errs[f.key] = "Wajib diisi"
    }
    if (allOrNone) {
      const anyFilled = fields.some((f) => !isEmpty(f))
      if (anyFilled) for (const f of fields) if (isEmpty(f)) errs[f.key] = "Wajib diisi jika rekening diisi"
    }
    const email = (form.email ?? "").trim()
    if (email && !EMAIL_RE.test(email)) errs.email = "Format email tidak valid"
    return errs
  }

  async function save() {
    const errs = validate()
    setFieldErrors(errs)
    if (Object.keys(errs).length > 0) return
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
        <Field.Root key={f.key} required={f.required} invalid={!!fieldErrors[f.key]}>
          <Field.Label {...FIELD_LABEL}>
            {f.label}{f.required && <Field.RequiredIndicator />}
          </Field.Label>
          {f.multiline ? (
            // Tinggi tumbuh mengikuti isi, berhenti di 3 baris (lineHeight 20px + padding 8px atas-bawah).
            <Textarea value={form[f.key] ?? ""} maxLength={f.max} placeholder={f.placeholder} fontSize="15px"
              lineHeight="20px" py="8px" minH="56px" maxH="76px" resize="none" overflowY="auto"
              css={{ fieldSizing: "content" }}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setValue(f.key, e.target.value)} />
          ) : (
            <Input value={form[f.key] ?? ""} maxLength={f.max} placeholder={f.placeholder} fontSize="15px" h="44px"
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setValue(f.key, e.target.value)} />
          )}
          {fieldErrors[f.key] && <Field.ErrorText fontSize="12px">{fieldErrors[f.key]}</Field.ErrorText>}
        </Field.Root>
      ))}
    </FormDialog>
  )
}

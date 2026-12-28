"use client"

import { Box, Button, Dialog, Field, Flex, Input, Skeleton, Switch, Table, Text } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { LuPercent, LuPencil, LuTrash2, LuPlus } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import { formatLocalPhone, toApiPhone } from "@/lib/format"
import { PhoneInput } from "@/components/ui/phone-input"
import { FormDialog } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import {
  getInsurers,
  createInsurer,
  updateInsurer,
  deleteInsurer,
  getInsurerProducts,
  upsertInsurerProduct,
  type ApiInsurer,
  type ApiInsurerProduct,
} from "@/lib/api/insurers"
import { TH, TD, BTN_OUT, BTN_DEL, DataTable, Toast } from "./ui"

type Notice = { type: "success" | "error"; msg: string; requestId?: string } | null

const INSURER_COLORS = ["#0369A1", "#047857", "#1D4ED8", "#7C3AED", "#B45309", "#BE123C"]
// Light background tint of a brand colour; works for any CSS colour, unlike appending a hex alpha.
function tint(color: string) {
  return `color-mix(in srgb, ${color} 10%, white)`
}
function insurerColor(name: string) {
  const hash = name.split("").reduce((a, c) => a + c.charCodeAt(0), 0)
  return INSURER_COLORS[hash % INSURER_COLORS.length]
}

export function InsurersTab() {
  const [insurers, setInsurers]   = useState<ApiInsurer[]>([])
  const [loading, setLoading]     = useState(true)
  const [notice, setNotice]       = useState<Notice>(null)
  // "new" = add dialog; an insurer = edit dialog; null = closed.
  const [formFor, setFormFor]     = useState<ApiInsurer | "new" | null>(null)
  const [commissionFor, setCommissionFor] = useState<ApiInsurer | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  // Shown inside the confirm dialog: a failure in the tab behind the overlay went unseen (FF-07).
  const [deleteError, setDeleteError] = useState<{ message: string; requestId?: string } | null>(null)

  useEffect(() => {
    getInsurers()
      .then(setInsurers)
      .catch((err: unknown) => { const e = errorInfo(err, "Daftar perusahaan asuransi belum bisa dibuka. Periksa sinyal internet, lalu coba lagi."); setNotice({ type: "error", msg: e.message, requestId: e.requestId }) })
      .finally(() => setLoading(false))
  }, [])

  async function toggleActive(ins: ApiInsurer) {
    const next = !ins.is_active
    setTogglingId(ins.insurer_id)
    try {
      await updateInsurer(ins.insurer_id, { is_active: next })
      setInsurers((prev) => prev.map((i) => i.insurer_id === ins.insurer_id ? { ...i, is_active: next } : i))
    } catch (err: unknown) {
      const e = errorInfo(err, "Status belum bisa diubah"); setNotice({ type: "error", msg: e.message, requestId: e.requestId })
    } finally {
      setTogglingId(null)
    }
  }

  async function handleDelete(insurerId: string) {
    setDeletingId(insurerId)
    setDeleteError(null)
    try {
      await deleteInsurer(insurerId)
      setInsurers((prev) => prev.filter((i) => i.insurer_id !== insurerId))
      setConfirmDeleteId(null)
    } catch (err: unknown) {
      setDeleteError(errorInfo(err, "Belum bisa dihapus"))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Flex flexDir="column" gap="16px">
      {/* Header */}
      <Flex justify="space-between" align="center" gap="16px" flexWrap="wrap">
        <Flex flexDir="column" gap="2px">
          <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Perusahaan Asuransi Saya</Text>
          <Text color="#475569" fontSize="15px">Perusahaan asuransi tempat Anda menjual polis. Cukup ditambahkan satu kali, lalu tinggal dipilih saat mencatat polis baru.</Text>
        </Flex>
        <Button bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" gap="6px" _hover={{ bg: "#1A2F5C" }}
          onClick={() => { setNotice(null); setFormFor("new") }}>
          <LuPlus size={16} /> Tambah Perusahaan Asuransi
        </Button>
      </Flex>

          {notice && <Toast type={notice.type} message={notice.msg} requestId={notice.requestId} />}

          {loading ? (
            <Skeleton h="240px" borderRadius="12px" />
          ) : insurers.length === 0 ? (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="40px" textAlign="center">
              <Text color="#374151" fontSize="15px">Belum ada perusahaan asuransi. Tekan &quot;Tambah Perusahaan Asuransi&quot; di atas untuk memulai.</Text>
            </Box>
          ) : (
        <DataTable minW="760px">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeader {...TH}>Perusahaan Asuransi</Table.ColumnHeader>
              <Table.ColumnHeader {...TH}>Kode Agen Anda</Table.ColumnHeader>
              <Table.ColumnHeader {...TH}>Nomor Darurat 24 Jam</Table.ColumnHeader>
              <Table.ColumnHeader {...TH}>Status</Table.ColumnHeader>
              <Table.ColumnHeader {...TH} textAlign="end">Tindakan</Table.ColumnHeader>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {insurers.map((ins) => {
              const color = insurerColor(ins.name)
              return (
                <Table.Row key={ins.insurer_id}>
                  <Table.Cell {...TD}>
                    <Flex align="center" gap="10px">
                      <Flex w="36px" h="36px" borderRadius="8px" align="center" justify="center" flexShrink={0} bg={tint(color)} color={color} aria-hidden>
                        <Text fontWeight="bold" fontSize="13px">{ins.short_name.slice(0, 2).toUpperCase()}</Text>
                      </Flex>
                      <Box>
                        <Text fontWeight="semibold">{ins.name} <Text as="span" fontWeight="normal" color="#475569">({ins.short_name})</Text></Text>
                        {ins.is_primary && <Text fontSize="13px" color="#92400E" fontWeight="semibold">Perusahaan utama</Text>}
                      </Box>
                    </Flex>
                  </Table.Cell>
                  <Table.Cell {...TD}>{ins.agent_code || "—"}</Table.Cell>
                  <Table.Cell {...TD}>{ins.assistance_phone ? `+62 ${formatLocalPhone(ins.assistance_phone)}` : "—"}</Table.Cell>
                  <Table.Cell {...TD}>
                    <Flex align="center" gap="8px">
                      <Switch.Root checked={ins.is_active} disabled={togglingId === ins.insurer_id} onCheckedChange={() => toggleActive(ins)} colorPalette="blue">
                        <Switch.HiddenInput aria-label={`${ins.name} dipakai`} /><Switch.Control />
                      </Switch.Root>
                      <Text fontSize="14px" fontWeight="semibold" color={ins.is_active ? "#166534" : "#475569"}>{ins.is_active ? "Dipakai" : "Tidak dipakai"}</Text>
                    </Flex>
                  </Table.Cell>
                  <Table.Cell {...TD}>
                    <Flex gap="8px" justify="flex-end" flexWrap="wrap">
                      <Button {...BTN_OUT} onClick={() => { setNotice(null); setFormFor(ins) }}><LuPencil size={16} /> Ubah</Button>
                      <Button {...BTN_OUT} onClick={() => { setNotice(null); setCommissionFor(ins) }}><LuPercent size={16} /> Komisi</Button>
                      <Button {...BTN_DEL} loading={deletingId === ins.insurer_id} onClick={() => setConfirmDeleteId(ins.insurer_id)}><LuTrash2 size={16} /> Hapus</Button>
                    </Flex>
                  </Table.Cell>
                </Table.Row>
              )
            })}
          </Table.Body>
        </DataTable>
          )}

      {formFor && (
        <InsurerDialog
          insurer={formFor === "new" ? null : formFor}
          onClose={() => setFormFor(null)}
          onSaved={(saved, isNew) => {
            setInsurers((prev) => {
              // Only one insurer is primary: making this one primary clears the flag on the others (FF-32).
              const cleared = saved.is_primary ? prev.map((i) => ({ ...i, is_primary: false })) : prev
              return isNew ? [saved, ...cleared] : cleared.map((i) => i.insurer_id === saved.insurer_id ? saved : i)
            })
            setNotice({ type: "success", msg: isNew ? `${saved.name} berhasil ditambahkan.` : `${saved.name} berhasil diperbarui.` })
          }}
        />
      )}

      {commissionFor && (
        <CommissionDialog
          insurer={commissionFor}
          onClose={() => setCommissionFor(null)}
          onSaved={() => setNotice({ type: "success", msg: `Komisi ${commissionFor.name} disimpan.` })}
        />
      )}

      <Dialog.Root open={confirmDeleteId !== null} onOpenChange={({ open }) => { if (!open) { setConfirmDeleteId(null); setDeleteError(null) } }}>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content borderRadius="16px" maxW="400px" mx="16px">
            <Dialog.Header borderBottom="1px solid" borderColor="#CBD5E1" pb="16px">
              <Dialog.Title fontSize="18px" fontWeight="bold" color="#0D1B3E">Hapus Perusahaan Asuransi?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body py="20px">
              <Text fontSize="15px" color="#1F2937">
                Data yang dihapus tidak bisa dikembalikan. Apakah Anda yakin ingin menghapus <b>{insurers.find((i) => i.insurer_id === confirmDeleteId)?.name ?? "perusahaan asuransi ini"}</b>?
              </Text>
              {deleteError && <Box mt="12px"><ErrorAlert status="error" message={deleteError.message} requestId={deleteError.requestId} /></Box>}
            </Dialog.Body>
            <Dialog.Footer borderTop="1px solid" borderColor="#CBD5E1" pt="16px" gap="8px">
              <Button variant="outline" h="44px" px="24px" fontSize="15px" color="#111827" borderColor="#94A3B8" onClick={() => { setConfirmDeleteId(null); setDeleteError(null) }}>Batal</Button>
              <Button h="44px" px="28px" fontSize="15px" fontWeight="semibold" bg="#B91C1C" color="white" _hover={{ bg: "#991B1B" }} loading={deletingId === confirmDeleteId}
                onClick={() => { if (confirmDeleteId) handleDelete(confirmDeleteId) }}>
                Hapus
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>
    </Flex>
  )
}

function InsurerDialog({ insurer, onClose, onSaved }: {
  insurer: ApiInsurer | null
  onClose: () => void
  onSaved: (saved: ApiInsurer, isNew: boolean) => void
}) {
  const [name, setName]         = useState(insurer?.name ?? "")
  const [shortName, setShortName] = useState(insurer?.short_name ?? "")
  const [agentCode, setAgentCode] = useState(insurer?.agent_code ?? "")
  const [phone, setPhone]       = useState(formatLocalPhone(insurer?.assistance_phone))
  const [isPrimary, setIsPrimary] = useState(insurer?.is_primary ?? false)
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState<{ message: string; requestId?: string } | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; shortName?: string }>({})
  const [closed, setClosed]     = useState(false)

  async function save() {
    const nextErrors = {
      name: name.trim() ? undefined : "Nama lengkap wajib diisi",
      shortName: shortName.trim() ? undefined : "Singkatan wajib diisi",
    }
    setFieldErrors(nextErrors)
    if (nextErrors.name || nextErrors.shortName) return
    setSaving(true)
    setError(null)
    const fields = {
      name: name.trim(),
      short_name: shortName.trim(),
      agent_code: agentCode.trim() || undefined,
      is_primary: isPrimary,
    }
    try {
      if (insurer) {
        await updateInsurer(insurer.insurer_id, { ...fields, assistance_phone: toApiPhone(phone) || null })
        onSaved({ ...insurer, ...fields, agent_code: fields.agent_code ?? null, assistance_phone: toApiPhone(phone) || null }, false)
      } else {
        const { insurer_id } = await createInsurer({ ...fields, assistance_phone: toApiPhone(phone) || undefined } as Parameters<typeof createInsurer>[0])
        onSaved({ insurer_id, name: fields.name, short_name: fields.short_name, agent_code: fields.agent_code ?? null, is_primary: isPrimary, is_active: true, assistance_phone: toApiPhone(phone) || null }, true)
      }
      setClosed(true)
    } catch (err: unknown) {
      setError(errorInfo(err, "Perusahaan asuransi belum bisa disimpan"))
      setSaving(false)
    }
  }

  return (
    <FormDialog title={insurer ? `Ubah ${insurer.name}` : "Tambah Perusahaan Asuransi"} size="560px" saving={saving} error={error} closed={closed}
      onClose={onClose} onSubmit={save}>
      <Field.Root required invalid={!!fieldErrors.name}>
        <Field.Label {...FIELD_LABEL}>Nama lengkap perusahaan <Field.RequiredIndicator /></Field.Label>
        <Input value={name} placeholder="PT Asuransi XYZ" fontSize="15px" h="44px"
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setName(e.target.value); if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined })) }} />
        {fieldErrors.name && <Field.ErrorText fontSize="14px">{fieldErrors.name}</Field.ErrorText>}
      </Field.Root>
      <Flex gap="12px" flexDir={{ base: "column", sm: "row" }}>
        <Field.Root required flex="1" invalid={!!fieldErrors.shortName}>
          <Field.Label {...FIELD_LABEL}>Singkatan <Field.RequiredIndicator /></Field.Label>
          <Input value={shortName} placeholder="XYZ" fontSize="15px" h="44px"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setShortName(e.target.value); if (fieldErrors.shortName) setFieldErrors((p) => ({ ...p, shortName: undefined })) }} />
          {fieldErrors.shortName && <Field.ErrorText fontSize="14px">{fieldErrors.shortName}</Field.ErrorText>}
        </Field.Root>
        <Field.Root flex="1">
          <Field.Label {...FIELD_LABEL}>Kode agen Anda</Field.Label>
          <Input value={agentCode} placeholder="AG-001" fontSize="15px" h="44px" onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAgentCode(e.target.value)} />
        </Field.Root>
      </Flex>
      <Field.Root>
        <Field.Label {...FIELD_LABEL}>Nomor darurat 24 jam</Field.Label>
        <PhoneInput value={phone} onChange={setPhone} fontSize="15px" h="44px" aria-label="Nomor darurat" />
        <Field.HelperText fontSize="14px" color="#475569">Opsional. Tanpa angka 0 di depan.</Field.HelperText>
      </Field.Root>
      <Flex align="center" gap="10px">
        <Switch.Root checked={isPrimary} onCheckedChange={(e) => setIsPrimary(e.checked)} colorPalette="blue">
          <Switch.HiddenInput aria-label="Perusahaan asuransi utama" /><Switch.Control />
        </Switch.Root>
        <Text fontSize="15px" color="#374151">Perusahaan asuransi utama saya</Text>
      </Flex>
    </FormDialog>
  )
}

type ProductDraft = { insurer_product_id?: string | null; product_type: string; label: string; commission_rate: string; is_active: boolean }

// One row per product line (GET /insurers/{id}/products answers every line of /master-products/types).
// A row with the switch on is used for new policies of that line at this insurer, ahead of the master product's rate.
function CommissionDialog({ insurer, onClose, onSaved }: { insurer: ApiInsurer; onClose: () => void; onSaved: () => void }) {
  const [drafts, setDrafts]   = useState<ProductDraft[]>([])
  // Saving defaults after a failed load would reset every product of this insurer to 0% / inactive, so it is blocked.
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading")
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState<{ message: string; requestId?: string } | null>(null)
  // Per-row validation (keyed by product_type), shown on the rate input instead of the error box.
  const [rateErrors, setRateErrors] = useState<Record<string, string | undefined>>({})
  const [closed, setClosed]   = useState(false)

  useEffect(() => {
    let cancelled = false
    getInsurerProducts(insurer.insurer_id)
      .then((products: ApiInsurerProduct[]) => {
        if (cancelled) return
        setDrafts(products.map((p) => ({
          insurer_product_id: p.insurer_product_id, product_type: p.product_type, label: p.label ?? p.product_type,
          commission_rate: String(p.commission_rate ?? "0"), is_active: p.is_active,
        })))
        setLoadState("ready")
      })
      .catch(() => {
        if (cancelled) return
        setLoadState("error")
        setError({ message: "Daftar komisi belum bisa dibuka. Tutup dialog ini, lalu buka lagi." })
      })
    return () => { cancelled = true }
  }, [insurer.insurer_id])

  function setDraft(pt: string, field: "commission_rate" | "is_active", value: string | boolean) {
    setDrafts((prev) => prev.map((d) => d.product_type === pt ? { ...d, [field]: value } : d))
    if (field === "commission_rate") setRateErrors((p) => ({ ...p, [pt]: undefined }))
  }

  async function save() {
    if (loadState !== "ready") return
    const nextErrors: Record<string, string | undefined> = {}
    for (const d of drafts) {
      const r = parseFloat(d.commission_rate)
      if (d.commission_rate !== "" && (Number.isNaN(r) || r < 0 || r > 100)) {
        nextErrors[d.product_type] = `Komisi ${d.label} harus antara 0 dan 100%`
      }
    }
    setRateErrors(nextErrors)
    if (Object.values(nextErrors).some(Boolean)) return
    setSaving(true)
    setError(null)
    // Only lines that are active or already have a saved rate; untouched inactive lines are not written.
    const lines = drafts.filter((d) => d.is_active || d.insurer_product_id)
    const results = await Promise.allSettled(lines.map((d) => upsertInsurerProduct(insurer.insurer_id, {
      product_type: d.product_type,
      commission_rate: parseFloat(d.commission_rate) || 0,
      is_active: d.is_active,
    })))
    const failed = lines.filter((_, i) => results[i].status === "rejected").map((d) => d.label)
    if (failed.length > 0) {
      setError({ message: `${failed.length} dari ${lines.length} baris belum tersimpan: ${failed.join(", ")}. Coba simpan lagi.` })
      setSaving(false)
      return
    }
    onSaved()
    setClosed(true)
  }

  return (
    <FormDialog title={`Komisi ${insurer.name}`} size="640px" submitLabel="Simpan Komisi" saving={saving} error={error} closed={closed}
      onClose={onClose} onSubmit={save}>
      <Text fontSize="15px" color="#475569">
        Komisi yang dipakai akan otomatis terisi saat Anda mencatat polis baru jenis tersebut di {insurer.name}.
      </Text>
      <Box bg="#F8FAFC" borderRadius="10px" border="1px solid" borderColor="#CBD5E1" overflow="hidden">
        <Flex px="16px" py="10px" borderBottom="1px solid" borderColor="#CBD5E1" bg="#F1F5F9" align="center">
          <Text flex="1" color="#475569" fontSize="14px" fontWeight="bold">Jenis asuransi</Text>
          <Text w="120px" textAlign="center" color="#475569" fontSize="14px" fontWeight="bold">Komisi (%)</Text>
          <Text w="88px" textAlign="center" color="#475569" fontSize="14px" fontWeight="bold">Dipakai</Text>
        </Flex>
        {loadState === "loading"
          ? Array.from({ length: 5 }).map((_, i) => (
              <Flex key={i} px="16px" py="12px" borderBottom="1px solid" borderColor="#F1F5F9" gap="12px">
                <Skeleton flex="1" h="20px" borderRadius="4px" />
                <Skeleton w="120px" h="20px" borderRadius="4px" />
                <Skeleton w="88px" h="20px" borderRadius="4px" />
              </Flex>
            ))
          : drafts.map((d) => (
              <Flex key={d.product_type} align="center" px="16px" py="10px" borderBottom="1px solid" borderColor="#F1F5F9" gap="12px">
                <Text flex="1" fontSize="15px" color="#1C2833">{d.label}</Text>
                <Input
                  w="120px" h="44px" fontSize="15px" textAlign="center" type="number" min={0} max={100} step="0.1"
                  bg="white" border="1px solid" borderColor="#94A3B8" borderRadius="6px" px="8px"
                  aria-label={`Komisi default ${d.label} (%)`}
                  aria-invalid={rateErrors[d.product_type] ? true : undefined}
                  value={d.commission_rate}
                  disabled={loadState !== "ready"}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraft(d.product_type, "commission_rate", e.target.value)}
                />
                <Flex w="88px" justify="center">
                  <Switch.Root checked={d.is_active} disabled={loadState !== "ready"} onCheckedChange={(e) => setDraft(d.product_type, "is_active", e.checked)} colorPalette="blue" size="lg">
                    <Switch.HiddenInput aria-label={`${d.label} dipakai`} /><Switch.Control />
                  </Switch.Root>
                </Flex>
              </Flex>
            ))}
      </Box>
      {Object.values(rateErrors).filter(Boolean).map((msg) => (
        <Text key={msg} color="#B91C1C" fontSize="14px">{msg}</Text>
      ))}
    </FormDialog>
  )
}

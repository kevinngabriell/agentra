"use client"

import { Box, Button, Dialog, Field, Flex, Input, Portal, Skeleton, Switch, Table, Text } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { LuPencil, LuTrash2, LuPlus } from "react-icons/lu"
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
  type ApiInsurer,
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
                  <Table.Cell data-label="Kode Agen Anda" {...TD}>{ins.agent_code || "—"}</Table.Cell>
                  <Table.Cell data-label="Nomor Darurat 24 Jam" {...TD}>{ins.assistance_phone ? `+62 ${formatLocalPhone(ins.assistance_phone)}` : "—"}</Table.Cell>
                  <Table.Cell data-label="Status" {...TD}>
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

      <Dialog.Root open={confirmDeleteId !== null} onOpenChange={({ open }) => { if (!open) { setConfirmDeleteId(null); setDeleteError(null) } }}>
        <Portal>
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
        </Portal>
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
        <Input value={name} maxLength={150} placeholder="PT Asuransi XYZ" fontSize="15px" h="44px"
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setName(e.target.value); if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: undefined })) }} />
        {fieldErrors.name && <Field.ErrorText fontSize="14px">{fieldErrors.name}</Field.ErrorText>}
      </Field.Root>
      <Flex gap="12px" flexDir={{ base: "column", sm: "row" }}>
        <Field.Root required flex="1" invalid={!!fieldErrors.shortName}>
          <Field.Label {...FIELD_LABEL}>Singkatan <Field.RequiredIndicator /></Field.Label>
          <Input value={shortName} maxLength={20} placeholder="XYZ" fontSize="15px" h="44px"
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setShortName(e.target.value); if (fieldErrors.shortName) setFieldErrors((p) => ({ ...p, shortName: undefined })) }} />
          {fieldErrors.shortName && <Field.ErrorText fontSize="14px">{fieldErrors.shortName}</Field.ErrorText>}
        </Field.Root>
        <Field.Root flex="1">
          <Field.Label {...FIELD_LABEL}>Kode agen Anda</Field.Label>
          <Input value={agentCode} maxLength={50} placeholder="AG-001" fontSize="15px" h="44px" onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAgentCode(e.target.value)} />
        </Field.Root>
      </Flex>
      <Field.Root>
        <Field.Label {...FIELD_LABEL}>Nomor darurat 24 jam</Field.Label>
        <PhoneInput value={phone} onChange={setPhone} maxLength={14} fontSize="15px" h="44px" aria-label="Nomor darurat" />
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

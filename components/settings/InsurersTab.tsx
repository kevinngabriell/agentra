"use client"

import { Box, Button, Dialog, Flex, Input, Skeleton, Switch, Table, Text } from "@chakra-ui/react"
import { Fragment, useEffect, useState } from "react"
import { LuChevronDown, LuChevronUp, LuPencil, LuTrash2, LuPlus } from "react-icons/lu"
import { errorMessage } from "@/lib/api/client"
import { formatLocalPhone, toApiPhone } from "@/lib/format"
import { PhoneInput } from "@/components/ui/phone-input"
import {
  getInsurers,
  createInsurer,
  updateInsurer,
  deleteInsurer,
  getInsurerProducts,
  upsertInsurerProduct,
  type ApiInsurer,
  type ApiInsurerProductType,
} from "@/lib/api/insurers"
import { lbl, TH, TD, BTN_OUT, BTN_DEL, DataTable, Toast } from "./ui"

type ProductDraft = { insurer_product_id?: string | null; product_type: ApiInsurerProductType; label: string; commission_rate: string; is_active: boolean }

function ProductConfig({ insurerId, onClose }: { insurerId: string; onClose: () => void }) {
  const [drafts, setDrafts] = useState<ProductDraft[]>([])
  // Which insurer the drafts were loaded for (or failed for). Saving defaults after a failed
  // load would reset every product of this insurer to 0% / inactive, so it is blocked.
  const [loadedFor, setLoadedFor] = useState<{ insurerId: string; ok: boolean } | null>(null)
  const loading    = loadedFor?.insurerId !== insurerId
  const loadFailed = !loading && loadedFor?.ok === false
  const [saving, setSaving]   = useState(false)
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; msg: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    getInsurerProducts(insurerId)
      .then((products) => {
        if (cancelled) return
        setDrafts(products.map((p) => ({
          insurer_product_id: p.insurer_product_id, product_type: p.product_type, label: p.label ?? p.product_type,
          commission_rate: String(p.commission_rate ?? "0"), is_active: p.is_active,
        })))
        setLoadedFor({ insurerId, ok: true })
      })
      .catch(() => {
        if (cancelled) return
        setLoadedFor({ insurerId, ok: false })
        setFeedback({ type: "error", msg: "Daftar komisi belum bisa dibuka. Tekan Tutup, lalu buka lagi." })
      })
    return () => { cancelled = true }
  }, [insurerId])

  function setDraft(pt: ApiInsurerProductType, field: "commission_rate" | "is_active", value: string | boolean) {
    setDrafts((prev) => prev.map((d) => d.product_type === pt ? { ...d, [field]: value } : d))
  }

  async function save() {
    if (loading || loadFailed) return
    const invalid = drafts.find((d) => {
      const r = parseFloat(d.commission_rate)
      return d.commission_rate !== "" && (Number.isNaN(r) || r < 0 || r > 100)
    })
    if (invalid) {
      setFeedback({ type: "error", msg: `Komisi ${invalid.label} harus antara 0 dan 100%` })
      return
    }
    setSaving(true)
    setFeedback(null)
    try {
      // Only lines that are active or already have a saved rate; untouched inactive lines are not written.
      const lines = drafts.filter((d) => d.is_active || d.insurer_product_id)
      const results = await Promise.allSettled(lines.map((d) => upsertInsurerProduct(insurerId, {
        product_type: d.product_type,
        commission_rate: parseFloat(d.commission_rate) || 0,
        is_active: d.is_active,
      })))
      const failed = lines.filter((_, i) => results[i].status === "rejected").map((d) => d.label)
      if (failed.length > 0) {
        setFeedback({ type: "error", msg: `${failed.length} dari ${lines.length} baris belum tersimpan: ${failed.join(", ")}. Coba simpan lagi.` })
        return
      }
      setFeedback({ type: "success", msg: "Komisi berhasil disimpan." })
    } catch (err: unknown) {
      setFeedback({ type: "error", msg: errorMessage(err, "Belum bisa disimpan") })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Box bg="#F8FAFC" borderRadius="10px" border="1px solid" borderColor="#CBD5E1" overflow="hidden">
      <Flex px="16px" py="10px" borderBottom="1px solid" borderColor="#CBD5E1" bg="#F1F5F9" align="center">
        <Text flex="1" color="#475569" fontSize="14px" fontWeight="bold">Jenis asuransi</Text>
        <Text w="140px" textAlign="center" color="#475569" fontSize="14px" fontWeight="bold">Komisi (%)</Text>
        <Text w="72px" textAlign="center" color="#475569" fontSize="14px" fontWeight="bold">Dipakai</Text>
      </Flex>

      {loading
        ? Array.from({ length: 6 }).map((_, i) => (
            <Flex key={i} px="16px" py="12px" borderBottom="1px solid" borderColor="#F1F5F9" gap="12px">
              <Skeleton flex="1" h="20px" borderRadius="4px" />
              <Skeleton w="140px" h="20px" borderRadius="4px" />
              <Skeleton w="72px" h="20px" borderRadius="4px" />
            </Flex>
          ))
        : drafts.map((d) => (
            <Flex key={d.product_type} align="center" px="16px" py="10px" borderBottom="1px solid" borderColor="#F1F5F9" gap="12px">
              <Text flex="1" fontSize="15px" color="#1C2833">{d.label}</Text>
              <Input
                w="140px" h="40px" fontSize="15px" textAlign="center" type="number" min={0} max={100} step="0.1"
                bg="white" border="1px solid" borderColor="#CBD5E1" borderRadius="6px" px="8px"
                aria-label={`Komisi default ${d.label} (%)`}
                value={d.commission_rate}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDraft(d.product_type, "commission_rate", e.target.value)}
              />
              <Flex w="72px" justify="center">
                <Switch.Root checked={d.is_active} onCheckedChange={(e) => setDraft(d.product_type, "is_active", e.checked)} colorPalette="blue" size="lg">
                  <Switch.HiddenInput aria-label={`${d.label} dipakai`} /><Switch.Control />
                </Switch.Root>
              </Flex>
            </Flex>
          ))
      }

      <Text px="16px" pt="10px" fontSize="15px" color="#475569">
        Komisi yang dipakai (saklar menyala) akan otomatis terisi saat Anda mencatat polis baru jenis tersebut di perusahaan asuransi ini.
      </Text>
      <Flex px="16px" py="12px" justify="space-between" align="center">
        {feedback
          ? <Toast type={feedback.type} message={feedback.msg} />
          : <Box />
        }
        <Flex gap="8px">
          <Button variant="ghost" color="#475569" fontSize="15px" onClick={onClose}>Tutup</Button>
          <Button h="44px" px="28px" bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" loading={saving} disabled={loading || loadFailed} onClick={save}>
            Simpan Komisi
          </Button>
        </Flex>
      </Flex>
    </Box>
  )
}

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
  const [showAdd, setShowAdd]     = useState(false)
  const [addForm, setAddForm]     = useState({ name: "", short_name: "", agent_code: "", is_primary: false, notes: "" })
  const [adding, setAdding]       = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm]   = useState<Partial<ApiInsurer>>({})
  const [savingId, setSavingId]   = useState<string | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  // Shown inside the confirm dialog: a failure in the tab behind the overlay went unseen (FF-07).
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [feedback, setFeedback]   = useState<{ type: "success" | "error"; msg: string } | null>(null)

  useEffect(() => {
    getInsurers()
      .then(setInsurers)
      .catch((err: unknown) => setFeedback({ type: "error", msg: errorMessage(err, "Daftar perusahaan asuransi belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") }))
      .finally(() => setLoading(false))
  }, [])

  async function handleAdd() {
    if (!addForm.name || !addForm.short_name) {
      setFeedback({ type: "error", msg: "Nama lengkap dan singkatan wajib diisi" })
      return
    }
    setAdding(true)
    setFeedback(null)
    try {
      const { insurer_id } = await createInsurer({
        name: addForm.name,
        short_name: addForm.short_name,
        agent_code: addForm.agent_code || undefined,
        is_primary: addForm.is_primary,
        notes: addForm.notes || undefined,
      })
      const newInsurer: ApiInsurer = { insurer_id, name: addForm.name, short_name: addForm.short_name, agent_code: addForm.agent_code || null, is_primary: addForm.is_primary, is_active: true }
      setInsurers((prev) => [newInsurer, ...(newInsurer.is_primary ? prev.map((i) => ({ ...i, is_primary: false })) : prev)])
      setAddForm({ name: "", short_name: "", agent_code: "", is_primary: false, notes: "" })
      setShowAdd(false)
      setFeedback({ type: "success", msg: `${addForm.name} berhasil ditambahkan.` })
    } catch (err: unknown) {
      setFeedback({ type: "error", msg: errorMessage(err, "Perusahaan asuransi belum bisa ditambahkan") })
    } finally {
      setAdding(false)
    }
  }

  function startEdit(ins: ApiInsurer) {
    setEditingId(ins.insurer_id)
    setEditForm({ name: ins.name, short_name: ins.short_name, agent_code: ins.agent_code ?? "", is_primary: ins.is_primary, is_active: ins.is_active, notes: ins.notes ?? "", assistance_phone: formatLocalPhone(ins.assistance_phone) })
  }

  async function saveEdit(insurerId: string) {
    if (!(editForm.name ?? "").trim() || !(editForm.short_name ?? "").trim()) {
      setFeedback({ type: "error", msg: "Nama dan nama singkat perusahaan asuransi wajib diisi." })
      return
    }
    setSavingId(insurerId)
    try {
      await updateInsurer(insurerId, {
        name: editForm.name,
        short_name: editForm.short_name,
        agent_code: editForm.agent_code || undefined,
        is_primary: editForm.is_primary,
        is_active: editForm.is_active,
        notes: (editForm as Partial<ApiInsurer> & { notes?: string }).notes || undefined,
        assistance_phone: toApiPhone(editForm.assistance_phone ?? "") || null,
      })
      // Only one insurer is primary: making this one primary clears the flag on the others (FF-32).
      setInsurers((prev) => prev.map((ins) => ins.insurer_id === insurerId
        ? { ...ins, ...editForm } as ApiInsurer
        : editForm.is_primary ? { ...ins, is_primary: false } : ins))
      setEditingId(null)
    } catch (err: unknown) {
      setFeedback({ type: "error", msg: errorMessage(err, "Belum bisa disimpan") })
    } finally {
      setSavingId(null)
    }
  }

  async function toggleActive(ins: ApiInsurer) {
    const next = !ins.is_active
    setInsurers((prev) => prev.map((i) => i.insurer_id === ins.insurer_id ? { ...i, is_active: next } : i))
    try {
      await updateInsurer(ins.insurer_id, { is_active: next })
    } catch (err: unknown) {
      setInsurers((prev) => prev.map((i) => i.insurer_id === ins.insurer_id ? { ...i, is_active: ins.is_active } : i))
      setFeedback({ type: "error", msg: errorMessage(err, "Status belum bisa diubah") })
    }
  }

  async function handleDelete(insurerId: string) {
    setDeletingId(insurerId)
    setDeleteError(null)
    try {
      await deleteInsurer(insurerId)
      setInsurers((prev) => prev.filter((i) => i.insurer_id !== insurerId))
      if (expandedId === insurerId) setExpandedId(null)
      setConfirmDeleteId(null)
    } catch (err: unknown) {
      setDeleteError(errorMessage(err, "Belum bisa dihapus"))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Flex flexDir="column" gap="16px">
      {/* Header */}
      <Flex justify="space-between" align="center">
        <Flex flexDir="column" gap="2px">
          <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Perusahaan Asuransi Saya</Text>
          <Text color="#475569" fontSize="15px">Daftar perusahaan asuransi tempat Anda menjual polis, beserta komisinya</Text>
        </Flex>
        <Button
          bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" gap="6px"
          onClick={() => { setShowAdd(true); setFeedback(null) }}
        >
          <LuPlus size={16} /> Tambah Perusahaan Asuransi
        </Button>
      </Flex>

      {feedback && !(showAdd && feedback.type === "error") && <Toast type={feedback.type} message={feedback.msg} />}

      {/* Insurer table */}
      {loading
        ? <Skeleton h="240px" borderRadius="12px" />
        : insurers.length === 0
          ? (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="40px" textAlign="center">
              <Text color="#374151" fontSize="15px">Belum ada perusahaan asuransi. Tekan tombol &quot;Tambah Perusahaan Asuransi&quot; di atas untuk memulai.</Text>
            </Box>
          )
          : (
            <DataTable minW="720px">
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
                  const isEditing  = editingId === ins.insurer_id
                  const isExpanded = expandedId === ins.insurer_id
                  const color      = insurerColor(ins.name)
                  const phoneField = (label: string) => (
                    <PhoneInput h="40px" fontSize="15px" aria-label={label} value={editForm.assistance_phone ?? ""}
                      onChange={(v) => setEditForm((f) => ({ ...f, assistance_phone: v }))} />
                  )
                  const field = (key: "name" | "short_name" | "agent_code" | "assistance_phone", label: string, w?: string) => (
                    <Input h="40px" fontSize="15px" w={w} aria-label={label} placeholder={label} value={(editForm[key] as string | undefined) ?? ""}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEditForm((f) => ({ ...f, [key]: e.target.value }))} />
                  )
                  return (
                    <Fragment key={ins.insurer_id}>
                      <Table.Row bg={isExpanded ? "#F8FAFC" : "white"}>
                        <Table.Cell {...TD}>
                          {isEditing ? (
                            <Flex flexDir="column" gap="8px">{field("name", "Nama perusahaan", "220px")}{field("short_name", "Singkatan", "120px")}</Flex>
                          ) : (
                            <Flex align="center" gap="10px">
                              <Flex w="36px" h="36px" borderRadius="8px" align="center" justify="center" flexShrink={0} bg={tint(color)} color={color}>
                                <Text fontWeight="bold" fontSize="13px">{ins.short_name.slice(0, 2).toUpperCase()}</Text>
                              </Flex>
                              <Box>
                                <Text fontWeight="semibold">{ins.name} <Text as="span" fontWeight="normal" color="#475569">({ins.short_name})</Text></Text>
                                {ins.is_primary && <Text fontSize="13px" color="#92400E" fontWeight="semibold">Perusahaan utama</Text>}
                              </Box>
                            </Flex>
                          )}
                        </Table.Cell>
                        <Table.Cell {...TD}>{isEditing ? field("agent_code", "Kode agen", "120px") : (ins.agent_code || "—")}</Table.Cell>
                        <Table.Cell {...TD}>{isEditing ? phoneField("Nomor darurat") : (ins.assistance_phone ? `+62 ${formatLocalPhone(ins.assistance_phone)}` : "—")}</Table.Cell>
                        <Table.Cell {...TD}>
                          {isEditing ? (
                            <Switch.Root checked={editForm.is_primary ?? false} onCheckedChange={(e) => setEditForm((f) => ({ ...f, is_primary: e.checked }))} colorPalette="blue">
                              <Switch.HiddenInput /><Switch.Control />
                              <Text fontSize="14px" ml="8px">Utama</Text>
                            </Switch.Root>
                          ) : (
                            <Flex align="center" gap="8px">
                              <Switch.Root checked={ins.is_active} onCheckedChange={() => toggleActive(ins)} colorPalette="blue">
                                <Switch.HiddenInput aria-label={`${ins.name} dipakai`} /><Switch.Control />
                              </Switch.Root>
                              <Text fontSize="14px" fontWeight="semibold" color={ins.is_active ? "#166534" : "#475569"}>{ins.is_active ? "Dipakai" : "Tidak dipakai"}</Text>
                            </Flex>
                          )}
                        </Table.Cell>
                        <Table.Cell {...TD}>
                          <Flex gap="8px" justify="flex-end" flexWrap="wrap">
                            {isEditing ? (
                              <>
                                <Button {...BTN_OUT} onClick={() => setEditingId(null)}>Batal</Button>
                                <Button h="40px" px="16px" fontSize="14px" bg="#0D1B3E" color="white" loading={savingId === ins.insurer_id} onClick={() => saveEdit(ins.insurer_id)}>Simpan</Button>
                              </>
                            ) : (
                              <>
                                <Button {...BTN_OUT} onClick={() => startEdit(ins)}><LuPencil size={16} /> Ubah</Button>
                                <Button {...BTN_OUT} bg={isExpanded ? "#DBEAFE" : "transparent"} onClick={() => setExpandedId(isExpanded ? null : ins.insurer_id)}>
                                  {isExpanded ? <LuChevronUp size={16} /> : <LuChevronDown size={16} />} Komisi
                                </Button>
                                <Button {...BTN_DEL} loading={deletingId === ins.insurer_id} onClick={() => setConfirmDeleteId(ins.insurer_id)}><LuTrash2 size={16} /> Hapus</Button>
                              </>
                            )}
                          </Flex>
                        </Table.Cell>
                      </Table.Row>
                      {isExpanded && (
                        <Table.Row bg="#F8FAFC">
                          <Table.Cell {...TD} colSpan={5}>
                            <Text color="#111827" fontSize="15px" fontWeight="bold" mb="8px">Komisi {ins.name} per jenis asuransi</Text>
                            <ProductConfig insurerId={ins.insurer_id} onClose={() => setExpandedId(null)} />
                          </Table.Cell>
                        </Table.Row>
                      )}
                    </Fragment>
                  )
                })}
              </Table.Body>
            </DataTable>
          )
      }

      <Dialog.Root open={showAdd} onOpenChange={({ open }) => { if (!open) setShowAdd(false) }}>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content borderRadius="16px" maxW="480px" mx="16px">
            <Dialog.Header borderBottom="1px solid" borderColor="#CBD5E1" pb="16px">
              <Dialog.Title fontSize="18px" fontWeight="bold" color="#0D1B3E">Tambah Perusahaan Asuransi</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body py="20px">
              <Flex flexDir="column" gap="16px">
                <Flex flexDir="column" gap="4px">
                  <Text {...lbl}>Nama lengkap perusahaan (wajib)</Text>
                  <Input fontSize="15px" placeholder="PT Asuransi XYZ" value={addForm.name}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAddForm((f) => ({ ...f, name: e.target.value }))} />
                </Flex>
                <Flex gap="12px" flexDir={{ base: "column", sm: "row" }}>
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text {...lbl}>Singkatan nama (wajib)</Text>
                    <Input fontSize="15px" placeholder="XYZ" value={addForm.short_name}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAddForm((f) => ({ ...f, short_name: e.target.value }))} />
                  </Flex>
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text {...lbl}>Kode agen Anda</Text>
                    <Input fontSize="15px" placeholder="AG-001" value={addForm.agent_code}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAddForm((f) => ({ ...f, agent_code: e.target.value }))} />
                  </Flex>
                </Flex>
                <Switch.Root checked={addForm.is_primary} onCheckedChange={(e) => setAddForm((f) => ({ ...f, is_primary: e.checked }))} colorPalette="blue" size="md">
                  <Switch.HiddenInput /><Switch.Control />
                  <Text fontSize="15px" color="#374151" ml="8px">Perusahaan asuransi utama saya</Text>
                </Switch.Root>
                {feedback?.type === "error" && <Toast type="error" message={feedback.msg} />}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer borderTop="1px solid" borderColor="#CBD5E1" pt="16px" gap="8px">
              <Button variant="outline" h="44px" px="24px" fontSize="15px" color="#111827" borderColor="#94A3B8" onClick={() => setShowAdd(false)} disabled={adding}>Batal</Button>
              <Button h="44px" px="28px" fontSize="15px" fontWeight="semibold" bg="#0D1B3E" color="white" loading={adding} onClick={handleAdd}>Simpan</Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      <Dialog.Root open={confirmDeleteId !== null} onOpenChange={({ open }) => { if (!open) { setConfirmDeleteId(null); setDeleteError(null) } }}>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content borderRadius="16px" maxW="400px" mx="16px">
            <Dialog.Header borderBottom="1px solid" borderColor="#CBD5E1" pb="16px">
              <Dialog.Title fontSize="18px" fontWeight="bold" color="#0D1B3E">Hapus Perusahaan Asuransi?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body py="20px">
              <Text fontSize="15px" color="#1F2937">Data yang dihapus tidak bisa dikembalikan. Apakah Anda yakin ingin menghapus <b>{insurers.find((i) => i.insurer_id === confirmDeleteId)?.name ?? "perusahaan asuransi ini"}</b>?</Text>
              {deleteError && <Text mt="12px" fontSize="15px" fontWeight="semibold" color="#B91C1C" role="alert">{deleteError}</Text>}
            </Dialog.Body>
            <Dialog.Footer borderTop="1px solid" borderColor="#CBD5E1" pt="16px" gap="8px">
              <Button variant="outline" h="44px" px="24px" fontSize="15px" color="#111827" borderColor="#94A3B8" onClick={() => { setConfirmDeleteId(null); setDeleteError(null) }}>Batal</Button>
              <Button h="44px" px="28px" fontSize="15px" fontWeight="semibold" bg="#B91C1C" color="white" _hover={{ bg: "#991B1B" }} loading={deletingId === confirmDeleteId} onClick={() => { if (confirmDeleteId) handleDelete(confirmDeleteId) }}>
                Hapus
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>
    </Flex>
  )
}

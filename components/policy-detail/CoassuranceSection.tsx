"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Box, Button, Dialog, Flex, IconButton, Input, Portal, Switch, Text } from "@chakra-ui/react"
import { errBorder } from "./fields"
import { LuPencil, LuPlus, LuTrash2 } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import {
  addCoassuranceParticipant, getCoassurance, removeCoassuranceParticipant, updateCoassuranceParticipant, type ApiCoassurance,
} from "@/lib/api/policies"
import { fmtIDR, groupDigits, sumPct } from "@/lib/format"

/** Co-insurer list of a co-assured policy, with add / edit / remove. */
export function CoassuranceSection({ policyId, onLoadIssue }: { policyId: string; onLoadIssue: (failed: boolean) => void }) {
  // Co-assurance state
  const [coassurances, setCoassurances]     = useState<ApiCoassurance[]>([])
  const [caLoading, setCaLoading]           = useState(false)
  const [caEditDialog, setCaEditDialog]     = useState(false)
  const [caEditForm, setCaEditForm]         = useState({
    co_insurer_name: '', share_percent: '', is_leader: false,
    sum_insured_share: '', premium_share: '', commission_rate: '',
  })
  const [editingCaItem, setEditingCaItem]   = useState<ApiCoassurance | null>(null)
  const [caEditError, setCaEditError]       = useState<FormError | null>(null)
  // Client-side validation messages of the add/edit dialog, under their fields.
  const [caEditFieldErr, setCaEditFieldErr] = useState<{ co_insurer_name?: string; share_percent?: string; is_leader?: string }>({})
  const [caEditSaving, setCaEditSaving]     = useState(false)
  const [caToDelete, setCaToDelete]         = useState<ApiCoassurance | null>(null)
  const [caDeleting, setCaDeleting]         = useState(false)
  const [caDeleteError, setCaDeleteError]   = useState<FormError | null>(null)

  const caRequest = useRef(0)
  const loadCoassurance = useCallback(async () => {
    const requestId = ++caRequest.current
    setCaLoading(true)
    try {
      const res = await getCoassurance(policyId)
      if (caRequest.current !== requestId) return
      setCoassurances(Array.isArray(res.data) ? res.data : [])
      onLoadIssue(false)
    } catch { if (caRequest.current === requestId) onLoadIssue(true) }
    finally { if (caRequest.current === requestId) setCaLoading(false) }
  }, [policyId, onLoadIssue])

  useEffect(() => {
    const frame = requestAnimationFrame(() => loadCoassurance())
    return () => cancelAnimationFrame(frame)
  }, [loadCoassurance])

  // ── Coassurance edit handlers ─────────────────────────────────────────────

  function openAddCoassurance() {
    setEditingCaItem(null)
    setCaEditForm({ co_insurer_name: '', share_percent: '', is_leader: false, sum_insured_share: '', premium_share: '', commission_rate: '' })
    setCaEditError(null)
    setCaEditDialog(true)
  }

  function openEditCoassurance(ca: ApiCoassurance) {
    setEditingCaItem(ca)
    setCaEditForm({
      co_insurer_name:   ca.co_insurer_name,
      share_percent:     String(parseFloat(ca.share_percent)),
      is_leader:         Boolean(ca.is_leader),
      sum_insured_share: ca.sum_insured_share != null ? String(ca.sum_insured_share) : '',
      premium_share:     ca.premium_share != null ? String(ca.premium_share) : '',
      commission_rate:   ca.commission_rate ? String(parseFloat(ca.commission_rate)) : '',
    })
    setCaEditError(null)
    setCaEditDialog(true)
  }

  async function handleSaveCoassurance() {
    // Participants are saved one at a time, so the total can only be capped here (it reaches 100% as the last one is added).
    const errs: typeof caEditFieldErr = {}
    if (!caEditForm.co_insurer_name.trim()) errs.co_insurer_name = 'Nama ko-insurer wajib diisi'
    if (!caEditForm.share_percent) errs.share_percent = 'Share % wajib diisi'
    else {
      const share = parseFloat(caEditForm.share_percent)
      const others = coassurances.filter((c) => c.coassurance_id !== editingCaItem?.coassurance_id)
      const leaders = others.filter((c) => Boolean(c.is_leader)).length + (caEditForm.is_leader ? 1 : 0)
      const total = sumPct([share, ...others.map((c) => parseFloat(c.share_percent))])
      if (!(share > 0 && share <= 100)) errs.share_percent = 'Share harus lebih dari 0% dan paling besar 100%'
      else if (total > 100) errs.share_percent = `Total share menjadi ${total}%, tidak boleh lebih dari 100%`
      if (leaders > 1) errs.is_leader = 'Hanya boleh satu leader'
    }
    if (Object.keys(errs).length > 0) { setCaEditFieldErr(errs); return }
    setCaEditFieldErr({})
    setCaEditSaving(true)
    setCaEditError(null)
    try {
      const payload = {
        co_insurer_name:   caEditForm.co_insurer_name,
        share_percent:     parseFloat(caEditForm.share_percent),
        is_leader:         caEditForm.is_leader,
        sum_insured_share: caEditForm.sum_insured_share ? Number(caEditForm.sum_insured_share.replace(/\./g, '')) : undefined,
        premium_share:     caEditForm.premium_share ? Number(caEditForm.premium_share.replace(/\./g, '')) : undefined,
        commission_rate:   caEditForm.commission_rate ? parseFloat(caEditForm.commission_rate) : undefined,
      }
      if (editingCaItem) {
        await updateCoassuranceParticipant(policyId, editingCaItem.coassurance_id, payload)
      } else {
        await addCoassuranceParticipant(policyId, payload)
      }
      await loadCoassurance()
      setCaEditDialog(false)
    } catch (err: unknown) {
      setCaEditError(errorInfo(err, 'Gagal menyimpan'))
    } finally {
      setCaEditSaving(false)
    }
  }

  async function handleDeleteCoassurance() {
    if (!caToDelete) return
    setCaDeleting(true)
    setCaDeleteError(null)
    try {
      await removeCoassuranceParticipant(policyId, caToDelete.coassurance_id)
      await loadCoassurance()
      setCaToDelete(null)
    } catch (err: unknown) {
      setCaDeleteError(errorInfo(err, 'Gagal menghapus koassurance'))
    }
    finally { setCaDeleting(false) }
  }

  const caTotalPct = sumPct(coassurances.map((c) => parseFloat(c.share_percent)))

  return (
    <>
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E9D5FF" p="20px">
        <Flex align="center" justify="space-between" gap="8px" mb="14px">
          <Flex flexDir="column" align="flex-start" gap="4px" minW={0}>
            <Box px="6px" py="1px" borderRadius="4px" bg="#F3E8FF" fontSize="12px" fontWeight="bold" color="#7C3AED" whiteSpace="nowrap">KO-ASURANSI</Box>
            <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Peserta Ko-Asuransi</Text>
          </Flex>
          <Button
            size="xs" bg="#7C3AED" color="white" fontSize="13px" gap="3px" borderRadius="6px" flexShrink={0} whiteSpace="nowrap"
            _hover={{ bg: "#6D28D9" }} onClick={openAddCoassurance}
          >
            <LuPlus size={10} /> Tambah
          </Button>
        </Flex>
        {caLoading ? (
          <Text color="#64748B" fontSize="13px">Memuat...</Text>
        ) : coassurances.length === 0 ? (
          <Text color="#64748B" fontSize="13px">Tidak ada data ko-insurer.</Text>
        ) : (
          <Flex flexDir="column" gap="8px">
            {coassurances.map(ca => (
              <Box key={ca.coassurance_id} p="10px" bg="#FAF5FF" borderRadius="8px" border="1px solid" borderColor="#E9D5FF">
                <Flex justify="space-between" align="flex-start" mb="4px">
                  <Flex align="center" gap="6px" flexWrap="wrap">
                    <Text fontSize="13px" color="#1C2833" fontWeight="semibold">{ca.co_insurer_name}</Text>
                    {Boolean(ca.is_leader) && (
                      <Box px="5px" py="1px" borderRadius="3px" bg="#DBEAFE" fontSize="13px" fontWeight="bold" color="#1D4ED8">LEADER</Box>
                    )}
                  </Flex>
                  <Flex align="center" gap="4px">
                    <Text fontSize="14px" color="#7C3AED" fontWeight="bold">{parseFloat(ca.share_percent).toFixed(1)}%</Text>
                    <IconButton
                      size="xs" variant="ghost" aria-label="Ubah"
                      color="#64748B" _hover={{ bg: "#EDE9FE", color: "#7C3AED" }}
                      onClick={() => openEditCoassurance(ca)}
                    >
                      <LuPencil size={11} />
                    </IconButton>
                    <IconButton
                      size="xs" variant="ghost" aria-label="Hapus"
                      color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }}
                      onClick={() => setCaToDelete(ca)}
                    >
                      <LuTrash2 size={11} />
                    </IconButton>
                  </Flex>
                </Flex>
                {ca.premium_share != null && ca.premium_share > 0 && (
                  <Text fontSize="13px" color="#64748B">Premi: {fmtIDR(ca.premium_share)}</Text>
                )}
                {ca.commission_amount > 0 && (
                  <Text fontSize="13px" color="#64748B">Komisi: {fmtIDR(ca.commission_amount)}</Text>
                )}
              </Box>
            ))}
            {coassurances.length > 0 && (
              <Flex justify="flex-end" mt="4px">
                <Box
                  px="8px" py="2px" borderRadius="full" fontSize="13px" fontWeight="semibold"
                  bg={caTotalPct === 100 ? "#DCFCE7" : "#FEF3C7"}
                  color={caTotalPct === 100 ? "#16A34A" : "#D97706"}
                >
                  Total: {caTotalPct}%
                </Box>
              </Flex>
            )}
          </Flex>
        )}
      </Box>

      {/* ── Coassurance add/edit dialog ───────────────────────────────────── */}
      <Dialog.Root
        open={caEditDialog}
        onOpenChange={(d) => { if (!d.open && !caEditSaving) { setCaEditDialog(false); setCaEditError(null) } }}
      >
        <Portal>
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="440px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">
                {editingCaItem ? 'Ubah Ko-Asuransi' : 'Tambah Ko-Asuransi'}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="14px">

                <Flex flexDir="column" gap="4px">
                  <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                    Nama Perusahaan Asuransi <Text as="span" color="#DC2626">*</Text>
                  </Text>
                  <Input
                    bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                    fontSize="14px" color="#1C2833" {...errBorder(caEditFieldErr.co_insurer_name)}
                    placeholder="PT Asuransi Wahana Tata"
                    value={caEditForm.co_insurer_name}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      setCaEditFieldErr(x => ({ ...x, co_insurer_name: undefined }))
                      setCaEditForm(f => ({ ...f, co_insurer_name: e.target.value }))
                    }}
                  />
                  {caEditFieldErr.co_insurer_name && <Text fontSize="13px" color="#DC2626">{caEditFieldErr.co_insurer_name}</Text>}
                </Flex>

                <Flex gap="12px">
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                      Share (%) <Text as="span" color="#DC2626">*</Text>
                    </Text>
                    <Input
                      bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                      fontSize="14px" color="#1C2833"
                      type="number" min={0} max={100} step="0.01" placeholder="60" {...errBorder(caEditFieldErr.share_percent)}
                      value={caEditForm.share_percent}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setCaEditFieldErr(x => ({ ...x, share_percent: undefined }))
                        setCaEditForm(f => ({ ...f, share_percent: e.target.value }))
                      }}
                    />
                    {caEditFieldErr.share_percent && <Text fontSize="13px" color="#DC2626">{caEditFieldErr.share_percent}</Text>}
                  </Flex>
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Rate Komisi (%)</Text>
                    <Input
                      bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                      fontSize="14px" color="#1C2833"
                      type="number" min={0} max={100} step="0.01" placeholder="15"
                      value={caEditForm.commission_rate}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaEditForm(f => ({ ...f, commission_rate: e.target.value }))
                      }
                    />
                  </Flex>
                </Flex>

                <Flex gap="12px">
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">UP Share (IDR)</Text>
                    <Input
                      bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                      fontSize="14px" color="#1C2833"
                      type="text" inputMode="numeric" placeholder="300.000.000"
                      value={groupDigits(caEditForm.sum_insured_share)}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        const raw = e.target.value.replace(/\D/g, '')
                        setCaEditForm(f => ({ ...f, sum_insured_share: raw }))
                      }}
                    />
                  </Flex>
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Premi Share (IDR)</Text>
                    <Input
                      bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                      fontSize="14px" color="#1C2833"
                      type="text" inputMode="numeric" placeholder="3.000.000"
                      value={groupDigits(caEditForm.premium_share)}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        const raw = e.target.value.replace(/\D/g, '')
                        setCaEditForm(f => ({ ...f, premium_share: raw }))
                      }}
                    />
                  </Flex>
                </Flex>

                <Flex align="center" gap="10px" px="14px" py="10px" bg="#F8FAFC" borderRadius="8px" border="1px solid" borderColor={caEditFieldErr.is_leader ? '#DC2626' : '#E2E8F0'}>
                  <Switch.Root
                    checked={caEditForm.is_leader}
                    onCheckedChange={(e) => { setCaEditFieldErr(x => ({ ...x, is_leader: undefined })); setCaEditForm(f => ({ ...f, is_leader: e.checked })) }}
                    colorPalette="blue" size="sm"
                  >
                    <Switch.HiddenInput />
                    <Switch.Control />
                  </Switch.Root>
                  <Flex flexDir="column" gap="1px">
                    <Text fontSize="14px" color="#1C2833" fontWeight="medium">Leader</Text>
                    <Text fontSize="13px" color="#64748B">Tandai sebagai insurer leader</Text>
                  </Flex>
                </Flex>

                {caEditFieldErr.is_leader && <Text fontSize="13px" color="#DC2626">{caEditFieldErr.is_leader}</Text>}
                {caEditError && <ErrorAlert status="error" message={caEditError.message} requestId={caEditError.requestId} />}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={caEditSaving}
                onClick={() => { setCaEditDialog(false); setCaEditError(null) }}
              >
                Batal
              </Button>
              <Button
                flex="1" bg="#7C3AED" color="white" fontSize="15px" borderRadius="8px"
                loading={caEditSaving} loadingText="Menyimpan..."
                _hover={{ bg: "#6D28D9" }}
                onClick={handleSaveCoassurance}
              >
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      {/* ── Coassurance delete confirm dialog ────────────────────────────── */}
      <Dialog.Root
        open={caToDelete !== null}
        onOpenChange={(d) => { if (!d.open && !caDeleting) { setCaToDelete(null); setCaDeleteError(null) } }}
      >
        <Portal>
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="400px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Hapus Ko-Insurer</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Text color="#5D6D7E" fontSize="15px" lineHeight="1.6">
                Hapus{" "}
                <Text as="span" fontWeight="semibold" color="#1C2833">
                  {caToDelete?.co_insurer_name ?? ''}
                </Text>{" "}
                ({caToDelete ? parseFloat(caToDelete.share_percent).toFixed(1) : 0}%) dari ko-asuransi polis ini?
              </Text>
              {caDeleteError && <ErrorAlert status="error" message={caDeleteError.message} requestId={caDeleteError.requestId} />}
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={caDeleting}
                onClick={() => { setCaToDelete(null); setCaDeleteError(null) }}
              >
                Batal
              </Button>
              <Button
                flex="1" bg="#DC2626" color="white" fontSize="15px" borderRadius="8px"
                loading={caDeleting} loadingText="Menghapus..."
                _hover={{ bg: "#B91C1C" }}
                onClick={handleDeleteCoassurance}
              >
                Ya, Hapus
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  )
}

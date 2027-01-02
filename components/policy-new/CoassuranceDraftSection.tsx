"use client"

import { Box, Button, Dialog, Flex, Grid, IconButton, Input, Portal, Switch, Table, Text } from "@chakra-ui/react"
import { LuPlus, LuPencil, LuTrash2 } from "react-icons/lu"
import { useState, type Dispatch, type SetStateAction } from "react"
import { sumPct } from "@/lib/format"
import { uid, INPUT, toIDR, FField, errBorder, LocalCoassurance, EMPTY_CA } from "./shared"

/** Co-insurers drafted with the new policy; added one by one after the policy is created. */
export function CoassuranceDraftSection({ enabled: isCoassurance, onEnabledChange: setIsCoassurance, items: coassurances, onChange, error }: {
  enabled: boolean
  onEnabledChange: (enabled: boolean) => void
  items: LocalCoassurance[]
  onChange: Dispatch<SetStateAction<LocalCoassurance[]>>
  /** Problem with the co-insurer list as a whole (e.g. shares do not add up to 100%). */
  error?: string
}) {
  const [caDialog, setCaDialog]             = useState(false)
  const [editingCa, setEditingCa]           = useState<LocalCoassurance | null>(null)
  const [caForm, setCaForm]                 = useState<LocalCoassurance>({ ...EMPTY_CA, _id: "" })
  // Field errors of the add/edit dialog, keyed by LocalCoassurance field name.
  const [caErrors, setCaErrors]             = useState<Partial<Record<keyof LocalCoassurance, string>>>({})
  const clearCaError = (key: keyof LocalCoassurance) => { if (caErrors[key]) setCaErrors(e => ({ ...e, [key]: undefined })) }

  // ── Co-assurance handlers ─────────────────────────────────────────────────

  function openAddCa() {
    setEditingCa(null)
    setCaForm({ ...EMPTY_CA, _id: "" })
    setCaErrors({})
    setCaDialog(true)
  }

  function openEditCa(ca: LocalCoassurance) {
    setEditingCa(ca)
    setCaForm({ ...ca })
    setCaErrors({})
    setCaDialog(true)
  }

  function saveCa() {
    const errs: Partial<Record<keyof LocalCoassurance, string>> = {}
    if (!caForm.co_insurer_name.trim()) errs.co_insurer_name = "Nama ko-insurer wajib diisi"
    if (!caForm.share_percent) errs.share_percent = "Share % wajib diisi"
    else {
      const share = parseFloat(caForm.share_percent)
      const others = coassurances.filter(c => c._id !== editingCa?._id)
      if (!(share > 0 && share <= 100)) errs.share_percent = "Share harus lebih dari 0% dan paling besar 100%"
      else if (sumPct([share, ...others.map(c => parseFloat(c.share_percent) || 0)]) > 100) errs.share_percent = "Total share semua peserta tidak boleh lebih dari 100%"
      if (caForm.is_leader && others.some(c => c.is_leader)) errs.is_leader = "Hanya boleh satu leader"
    }
    if (Object.keys(errs).length > 0) { setCaErrors(errs); return }
    if (editingCa) {
      onChange(prev => prev.map(c => c._id === editingCa._id ? { ...caForm } : c))
    } else {
      onChange(prev => [...prev, { ...caForm, _id: uid() }])
    }
    setCaDialog(false)
  }

  function deleteCa(id: string) {
    onChange(prev => prev.filter(c => c._id !== id))
  }

  const caTotalPct = sumPct(coassurances.map(c => parseFloat(c.share_percent) || 0))

  return (
    <>
      {/* Co-assurance */}
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
        <Flex
          px="20px" py="14px" justify="space-between" align="center"
          borderBottom={isCoassurance ? "1px solid" : undefined}
          borderColor="#E2E8F0"
        >
          <Flex flexDir="column" gap="2px">
            <Box borderLeft="3px solid #0D1B3E" pl="10px">
              <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">Ko-Asuransi</Text>
            </Box>
            <Text fontSize="13px" color="#64748B" pl="13px">Aktifkan jika ada ko-penanggung pada polis ini</Text>
          </Flex>
          <Switch.Root
            checked={isCoassurance}
            onCheckedChange={(e) => { setIsCoassurance(e.checked); if (!e.checked) onChange([]) }}
            colorPalette="blue" size="sm"
          >
            <Switch.HiddenInput />
            <Switch.Control />
          </Switch.Root>
        </Flex>

        {isCoassurance && (
          <Box px="20px" pb="16px">
            <Flex justify="space-between" align="center" py="12px">
              <Flex gap="8px" align="center">
                {coassurances.length > 0 && (
                  <Box
                    px="8px" py="2px" borderRadius="full" fontSize="13px" fontWeight="semibold"
                    bg={Math.abs(caTotalPct - 100) < 0.01 ? "#DCFCE7" : "#FEF3C7"}
                    color={Math.abs(caTotalPct - 100) < 0.01 ? "#16A34A" : "#D97706"}
                  >
                    Total: {caTotalPct.toFixed(1)}%
                    {Math.abs(caTotalPct - 100) < 0.01 ? " ✓" : " (harus 100%)"}
                  </Box>
                )}
              </Flex>
              <Button
                size="sm" bg="#0D1B3E" color="white" fontSize="13px" gap="4px"
                borderRadius="6px" _hover={{ bg: "#1A2F5C" }} onClick={openAddCa}
              >
                <LuPlus size={12} /> Tambah Ko-Asuransi
              </Button>
            </Flex>

            {coassurances.length > 0 && (
              <Box borderRadius="8px" border="1px solid" borderColor="#E2E8F0" overflowX="auto">
                <Table.Root size="sm">
                  <Table.Header>
                    <Table.Row bg="#F8FAFC">
                      {["NAMA", "LEADER", "SHARE %", "AKSI"].map(h => (
                        <Table.ColumnHeader key={h} px="10px" py="8px" fontSize="13px" color="#64748B" fontWeight="bold" letterSpacing="0.05em">{h}</Table.ColumnHeader>
                      ))}
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {coassurances.map(ca => (
                      <Table.Row key={ca._id} borderBottom="1px solid" borderColor="#F1F5F9">
                        <Table.Cell px="10px" py="8px">
                          <Text fontSize="13px" color="#1C2833" fontWeight="medium">{ca.co_insurer_name}</Text>
                        </Table.Cell>
                        <Table.Cell px="10px" py="8px">
                          {ca.is_leader && (
                            <Box px="6px" py="1px" borderRadius="4px" bg="#DBEAFE" fontSize="13px" fontWeight="bold" color="#1D4ED8" display="inline-block">
                              Leader
                            </Box>
                          )}
                        </Table.Cell>
                        <Table.Cell px="10px" py="8px">
                          <Text fontSize="13px" color="#1C2833">{ca.share_percent}%</Text>
                        </Table.Cell>
                        <Table.Cell px="10px" py="8px">
                          <Flex gap="4px">
                            <IconButton size="xs" variant="ghost" color="#64748B" _hover={{ bg: "#EFF6FF", color: "#1D4ED8" }} aria-label="Ubah" onClick={() => openEditCa(ca)}>
                              <LuPencil size={11} />
                            </IconButton>
                            <IconButton size="xs" variant="ghost" color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }} aria-label="Hapus" onClick={() => deleteCa(ca._id)}>
                              <LuTrash2 size={11} />
                            </IconButton>
                          </Flex>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </Box>
            )}

            {coassurances.length === 0 && (
              <Flex py="16px" align="center" justify="center">
                <Text color="#64748B" fontSize="13px">Belum ada ko-insurer. Klik &quot;Tambah Ko-Asuransi&quot;.</Text>
              </Flex>
            )}
            {error && <Text fontSize="13px" color="#DC2626" mt="8px">{error}</Text>}
          </Box>
        )}
      </Box>

      {/* ── Co-assurance add/edit dialog ───────────────────────────────────── */}
      <Dialog.Root
        open={caDialog}
        onOpenChange={({ open }) => { if (!open) { setCaDialog(false); setCaErrors({}) } }}
      >
        <Portal>
        <Dialog.Backdrop bg="rgba(0,0,0,0.45)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="16px" maxW="440px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">
                {editingCa ? "Ubah Ko-Asuransi" : "Tambah Ko-Asuransi"}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="14px">

                <FField block label="Nama Perusahaan Asuransi" required error={caErrors.co_insurer_name}>
                  <Input
                    {...INPUT} w="100%" {...errBorder(caErrors.co_insurer_name)}
                    placeholder="PT Asuransi Wahana Tata"
                    value={caForm.co_insurer_name}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => { clearCaError("co_insurer_name"); setCaForm(f => ({ ...f, co_insurer_name: e.target.value })) }}
                  />
                </FField>

                <Grid templateColumns="repeat(2, minmax(0, 1fr))" gap="12px">
                  <FField block label="Share (%)" required error={caErrors.share_percent}>
                    <Input
                      {...INPUT} w="100%" {...errBorder(caErrors.share_percent)}
                      type="number" min={0} max={100} step="0.01" placeholder="60"
                      value={caForm.share_percent}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => { clearCaError("share_percent"); setCaForm(f => ({ ...f, share_percent: e.target.value })) }}
                    />
                  </FField>
                  <FField block label="Rate Komisi (%)">
                    <Input
                      {...INPUT} w="100%"
                      type="number" min={0} max={100} step="0.01" placeholder="15"
                      value={caForm.commission_rate}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaForm(f => ({ ...f, commission_rate: e.target.value }))
                      }
                    />
                  </FField>
                </Grid>

                <Grid templateColumns="repeat(2, minmax(0, 1fr))" gap="12px">
                  <FField block label="UP Share (IDR)">
                    <Input
                      {...INPUT} w="100%"
                      inputMode="numeric" placeholder="300.000.000"
                      value={caForm.sum_insured_share}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaForm(f => ({ ...f, sum_insured_share: toIDR(e.target.value) }))
                      }
                    />
                  </FField>
                  <FField block label="Premi Share (IDR)">
                    <Input
                      {...INPUT} w="100%"
                      inputMode="numeric" placeholder="3.000.000"
                      value={caForm.premium_share}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaForm(f => ({ ...f, premium_share: toIDR(e.target.value) }))
                      }
                    />
                  </FField>
                </Grid>

                <Flex align="center" gap="10px" px="14px" py="10px" bg="#F8FAFC" borderRadius="8px" border="1px solid" borderColor={caErrors.is_leader ? "#DC2626" : "#E2E8F0"}>
                  <Switch.Root
                    checked={caForm.is_leader}
                    onCheckedChange={(e) => { clearCaError("is_leader"); setCaForm(f => ({ ...f, is_leader: e.checked })) }}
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

                {caErrors.is_leader && <Text fontSize="13px" color="#DC2626" mt="-8px">{caErrors.is_leader}</Text>}

              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Dialog.ActionTrigger asChild>
                <Button flex="1" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px">Batal</Button>
              </Dialog.ActionTrigger>
              <Button flex="1" bg="#0D1B3E" color="white" fontSize="15px" onClick={saveCa}>
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </>
  )
}

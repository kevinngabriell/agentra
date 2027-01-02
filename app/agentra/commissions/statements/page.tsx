"use client"

import { Badge, Box, Button, Checkbox, Dialog, Field, Flex, Input, Portal, Skeleton, Table, Text, Textarea } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { LuArrowLeft, LuPlus, LuReceipt, LuTrash2, LuX } from "react-icons/lu"
import {
  createCommissionStatement, deleteCommissionStatement, getCommissions, getCommissionStatement,
  getCommissionStatements, matchStatementCommissions, unmatchStatementCommission,
  type ApiCommission, type ApiCommissionStatement, type ApiCommissionStatementDetail,
} from "@/lib/api/commissions"
import { getInsurers, type ApiInsurer } from "@/lib/api/insurers"
import { errorInfo, errorStatus } from "@/lib/api/client"
import { CardTable } from "@/components/ui/card-table"
import { ErrorAlert } from "@/components/ui/error-alert"
import { fmtIDR, localISODate, fmtDateID, groupDigits } from "@/lib/format"
import { SearchSelect } from "@/components/ui/search-select"
import { useConfirm } from "@/components/ui/confirm-dialog"

const colHeader = {
  color: "#64748B", fontSize: "15px", fontWeight: "bold", letterSpacing: "0.05em", px: "16px", py: "10px",
}

export default function CommissionStatements() {
  const { confirm, dialog } = useConfirm()
  const router = useRouter()
  const [insurers, setInsurers]     = useState<ApiInsurer[]>([])
  const [insurerFilter, setInsurerFilter] = useState("")
  const [reloadKey, setReloadKey]   = useState(0)
  const [result, setResult] = useState<{ key: string; rows: ApiCommissionStatement[]; error: { message: string; requestId?: string } | null } | null>(null)

  // create dialog
  const [createOpen, setCreateOpen] = useState(false)
  const [form, setForm] = useState({ insurer_id: "", statement_date: localISODate(), amount: "", reference_number: "", notes: "" })
  const [creating, setCreating]     = useState(false)
  const [createError, setCreateError] = useState<{ message: string; requestId?: string } | null>(null)
  const [createErrors, setCreateErrors] = useState<Record<string, string | undefined>>({})

  // detail / match dialog
  const [detail, setDetail]         = useState<ApiCommissionStatementDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<{ message: string; requestId?: string } | null>(null)
  const [candidates, setCandidates] = useState<ApiCommission[] | null>(null)
  const [picked, setPicked]         = useState<Record<string, string>>({}) // commission_id -> allocated amount (digits)
  const [busy, setBusy]             = useState(false)

  const queryKey = `${insurerFilter}|${reloadKey}`

  useEffect(() => {
    getInsurers().then(setInsurers).catch(() => {})
  }, [router])

  useEffect(() => {
    const key = `${insurerFilter}|${reloadKey}`
    let cancelled = false
    getCommissionStatements({ ...(insurerFilter ? { insurer_id: insurerFilter } : {}), limit: 100 })
      .then((res) => { if (!cancelled) setResult({ key, rows: res.data, error: null }) })
      .catch((err: unknown) => {
        if (!cancelled && errorStatus(err) !== 401) setResult({ key, rows: [], error: errorInfo(err, "Statement belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") })
      })
    return () => { cancelled = true }
  }, [insurerFilter, reloadKey, router])

  const loading = result?.key !== queryKey
  const rows    = loading ? [] : result?.rows ?? []
  const error   = loading ? null : result?.error ?? null

  const insurerOptions = insurers.map((i) => ({ value: i.insurer_id, label: i.short_name || i.name }))

  async function submitCreate() {
    const amount = Number(form.amount.replace(/\D/g, ""))
    const next: Record<string, string | undefined> = {}
    if (!form.insurer_id) next.insurer_id = "Penanggung wajib dipilih"
    if (!form.statement_date) next.statement_date = "Tanggal wajib diisi"
    if (!amount) next.amount = "Jumlah wajib diisi"
    if (Object.keys(next).length) { setCreateErrors(next); return }
    setCreateErrors({})
    setCreating(true)
    setCreateError(null)
    try {
      const created = await createCommissionStatement({
        insurer_id: form.insurer_id,
        statement_date: form.statement_date,
        amount,
        ...(form.reference_number.trim() ? { reference_number: form.reference_number.trim() } : {}),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
      })
      setCreateOpen(false)
      setForm({ insurer_id: "", statement_date: localISODate(), amount: "", reference_number: "", notes: "" })
      setReloadKey((k) => k + 1)
      void openDetail(created.statement_id)
    } catch (err: unknown) {
      setCreateError(errorInfo(err, "Gagal menyimpan statement"))
    } finally {
      setCreating(false)
    }
  }

  async function loadCandidates(insurerId: string) {
    try {
      const res = await getCommissions({ insurer_id: insurerId, unmatched: true, limit: 100 })
      setCandidates(res.data.filter((c) => c.status !== "cancelled"))
    } catch (err: unknown) {
      setDetailError(errorInfo(err, "Komisi belum bisa dibuka. Periksa sinyal internet, lalu coba lagi."))
    }
  }

  async function openDetail(statementId: string) {
    setDetail(null)
    setDetailError(null)
    setCandidates(null)
    setPicked({})
    setDetailLoading(true)
    try {
      const d = await getCommissionStatement(statementId)
      setDetail(d)
      await loadCandidates(d.insurer_id)
    } catch (err: unknown) {
      setDetailError(errorInfo(err, "Statement belum bisa dibuka. Periksa sinyal internet, lalu coba lagi."))
    } finally {
      setDetailLoading(false)
    }
  }

  function closeDetail() {
    setDetail(null)
    setDetailError(null)
    setDetailLoading(false)
  }

  function togglePick(c: ApiCommission) {
    setPicked((p) => {
      const next = { ...p }
      if (c.commission_id in next) delete next[c.commission_id]
      else next[c.commission_id] = String(c.expected_amount)
      return next
    })
  }

  const pickedTotal = Object.values(picked).reduce((sum, v) => sum + (Number(v) || 0), 0)

  async function submitMatch() {
    if (!detail) return
    setBusy(true)
    setDetailError(null)
    try {
      const updated = await matchStatementCommissions(detail.statement_id,
        Object.entries(picked).map(([commission_id, v]) => ({ commission_id, allocated_amount: Number(v) || 0 })))
      setDetail(updated)
      setPicked({})
      setReloadKey((k) => k + 1)
      await loadCandidates(updated.insurer_id)
    } catch (err: unknown) {
      setDetailError(errorInfo(err, "Gagal mencocokkan komisi"))
    } finally {
      setBusy(false)
    }
  }

  async function unmatch(commissionId: string) {
    if (!detail) return
    setBusy(true)
    setDetailError(null)
    try {
      const updated = await unmatchStatementCommission(detail.statement_id, commissionId)
      setDetail(updated)
      setReloadKey((k) => k + 1)
      await loadCandidates(updated.insurer_id)
    } catch (err: unknown) {
      setDetailError(errorInfo(err, "Gagal membatalkan pencocokan"))
    } finally {
      setBusy(false)
    }
  }

  async function removeStatement() {
    if (!detail) return
    if (!(await confirm({ title: `Hapus statement ${fmtDateID(detail.statement_date)}?`, message: `Statement dari ${detail.insurer_short_name ?? detail.insurer_name ?? "asuransi ini"} akan dihapus. Semua komisi yang cocok akan kembali menjadi Menunggu.`, confirmLabel: "Hapus", danger: true }))) return
    setBusy(true)
    try {
      await deleteCommissionStatement(detail.statement_id)
      closeDetail()
      setReloadKey((k) => k + 1)
    } catch (err: unknown) {
      setDetailError(errorInfo(err, "Gagal menghapus statement"))
    } finally {
      setBusy(false)
    }
  }

  const remainderAfterPick = detail ? detail.unmatched_amount - pickedTotal : 0

  return (
    <Box bg="#F4F6F9">
    {dialog}

      <Box ml={{ base: 0, lg: "250px" }} pt={{ base: "56px", lg: 0 }} pb={{ base: "150px", lg: "96px" }}>

        <Flex flexDir="column" gap="24px" p="32px">

          <Flex justify="space-between" align="flex-start" gap="12px" flexWrap="wrap">
            <Flex flexDir="column" gap="4px">
              <Button variant="ghost" size="xs" alignSelf="flex-start" color="#64748B" px="0"
                onClick={() => router.push("/agentra/commissions")}>
                <LuArrowLeft size={13} /> Komisi
              </Button>
              <Text color="#1C2833" fontSize="22px" fontWeight="bold">Rekonsiliasi Statement Penanggung</Text>
              <Text color="#5D6D7E" fontSize="15px">
                Catat satu pembayaran dari penanggung, lalu cocokkan ke banyak komisi sekaligus.
              </Text>
            </Flex>
            <Button bg="#0D1B3E" color="white" borderRadius="8px" gap="6px" onClick={() => { setCreateError(null); setCreateErrors({}); setCreateOpen(true) }}>
              <LuPlus size={14} /> Catat Statement
            </Button>
          </Flex>

          <Box maxW="260px">
            <SearchSelect value={insurerFilter} onChange={setInsurerFilter} clearable height="40px" fontSize="15px"
              ariaLabel="Filter penanggung" placeholder="Semua penanggung" options={insurerOptions} />
          </Box>

          {rows.length >= 100 && <Text color="#92400E" fontSize="14px" role="status">Hanya 100 statement terbaru yang ditampilkan. Pilih penanggung untuk mempersempit.</Text>}
          {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}

          <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
            {loading ? (
              <Flex flexDir="column" gap="12px" p="20px">
                {[1, 2, 3].map((i) => <Skeleton key={i} h="48px" borderRadius="8px" />)}
              </Flex>
            ) : rows.length === 0 ? (
              <Flex align="center" justify="center" py="48px" flexDir="column" gap="8px">
                <LuReceipt size={32} color="#CBD5E1" />
                <Text color="#64748B" fontSize="15px">Belum ada statement</Text>
              </Flex>
            ) : (
              <CardTable below={1000}>
                <Table.Root>
                  <Table.Header>
                    <Table.Row bg="#F8FAFC">
                      {["TANGGAL", "PENANGGUNG", "REFERENSI", "JUMLAH", "TERCOCOKKAN", "SISA", "SELISIH", "AKSI"].map((h) => (
                        <Table.ColumnHeader key={h} {...colHeader}>{h}</Table.ColumnHeader>
                      ))}
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {rows.map((s) => (
                      <Table.Row key={s.statement_id} borderBottom="1px solid" borderColor="#F1F5F9" _hover={{ bg: "#F8FAFC" }}>
                        <Table.Cell px="16px" py="12px"><Text fontSize="15px" color="#1C2833">{fmtDateID(s.statement_date)}</Text></Table.Cell>
                        <Table.Cell data-label="PENANGGUNG" px="16px" py="12px"><Text fontSize="15px" color="#1C2833">{s.insurer_short_name ?? s.insurer_name ?? "—"}</Text></Table.Cell>
                        <Table.Cell data-label="REFERENSI" px="16px" py="12px"><Text fontSize="15px" color="#64748B" fontFamily="mono">{s.reference_number ?? "—"}</Text></Table.Cell>
                        <Table.Cell data-label="JUMLAH" px="16px" py="12px"><Text fontSize="15px" fontWeight="semibold" color="#1C2833">{fmtIDR(s.amount)}</Text></Table.Cell>
                        <Table.Cell data-label="TERCOCOKKAN" px="16px" py="12px">
                          <Text fontSize="15px" color="#16A34A" fontWeight="semibold">{fmtIDR(s.matched_amount)}</Text>
                          <Text fontSize="15px" color="#64748B">{s.matched_count} komisi</Text>
                        </Table.Cell>
                        <Table.Cell data-label="SISA" px="16px" py="12px">
                          <Text fontSize="15px" fontWeight="semibold" color={s.unmatched_amount === 0 ? "#16A34A" : "#D97706"}>
                            {fmtIDR(s.unmatched_amount)}
                          </Text>
                        </Table.Cell>
                        <Table.Cell data-label="SELISIH" px="16px" py="12px">
                          {s.discrepancy_count > 0
                            ? <Badge bg="#FEE2E2" color="#DC2626" borderRadius="full" px="8px">{s.discrepancy_count} komisi</Badge>
                            : <Text fontSize="15px" color="#64748B">—</Text>}
                        </Table.Cell>
                        <Table.Cell px="16px" py="12px">
                          <Button size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px" borderRadius="8px"
                            onClick={() => openDetail(s.statement_id)}>
                            Cocokkan / Detail
                          </Button>
                        </Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table.Root>
              </CardTable>
            )}
          </Box>
        </Flex>
      </Box>


      {/* Create statement */}
      <Dialog.Root open={createOpen} onOpenChange={(d) => setCreateOpen(d.open)}>
        <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content maxW="480px" borderRadius="16px" p="0" overflow="hidden">
            <Dialog.Header bg="#F8FAFC" borderBottom="1px solid" borderColor="#E2E8F0" px="24px" py="16px">
              <Dialog.Title fontSize="15px" color="#1C2833" fontWeight="bold">Catat Statement Penanggung</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="20px">
              <Flex flexDir="column" gap="16px">
                <Field.Root required invalid={!!createErrors.insurer_id}>
                  <Field.Label fontSize="15px" color="#374151" fontWeight="semibold">Penanggung <Field.RequiredIndicator /></Field.Label>
                  <SearchSelect value={form.insurer_id} onChange={(v) => { setForm((f) => ({ ...f, insurer_id: v })); if (createErrors.insurer_id) setCreateErrors((p) => ({ ...p, insurer_id: undefined })) }}
                    options={insurerOptions} placeholder="Pilih penanggung" ariaLabel="Penanggung" />
                  {createErrors.insurer_id && <Field.ErrorText fontSize="14px">{createErrors.insurer_id}</Field.ErrorText>}
                </Field.Root>
                <Field.Root required invalid={!!createErrors.statement_date}>
                  <Field.Label fontSize="15px" color="#374151" fontWeight="semibold">Tanggal <Field.RequiredIndicator /></Field.Label>
                  <Input type="date" fontSize="15px" borderRadius="8px" borderColor="#E2E8F0" value={form.statement_date}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setForm((f) => ({ ...f, statement_date: e.target.value })); if (createErrors.statement_date) setCreateErrors((p) => ({ ...p, statement_date: undefined })) }} />
                  {createErrors.statement_date && <Field.ErrorText fontSize="14px">{createErrors.statement_date}</Field.ErrorText>}
                </Field.Root>
                <Field.Root required invalid={!!createErrors.amount}>
                  <Field.Label fontSize="15px" color="#374151" fontWeight="semibold">Jumlah Dibayar (Rp) <Field.RequiredIndicator /></Field.Label>
                  <Input inputMode="numeric" placeholder="25.000.000" fontSize="15px" borderRadius="8px" borderColor="#E2E8F0"
                    value={groupDigits(form.amount)}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setForm((f) => ({ ...f, amount: e.target.value.replace(/\D/g, "") })); if (createErrors.amount) setCreateErrors((p) => ({ ...p, amount: undefined })) }} />
                  {createErrors.amount && <Field.ErrorText fontSize="14px">{createErrors.amount}</Field.ErrorText>}
                </Field.Root>
                <Field.Root>
                  <Field.Label fontSize="15px" color="#374151" fontWeight="semibold">No. Referensi</Field.Label>
                  <Input placeholder="STM/2026/10/001" fontSize="15px" borderRadius="8px" borderColor="#E2E8F0" value={form.reference_number}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, reference_number: e.target.value }))} />
                </Field.Root>
                <Field.Root>
                  <Field.Label fontSize="15px" color="#374151" fontWeight="semibold">Catatan</Field.Label>
                  <Textarea rows={2} fontSize="15px" borderRadius="8px" borderColor="#E2E8F0" value={form.notes}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setForm((f) => ({ ...f, notes: e.target.value }))} />
                </Field.Root>
                {createError && (
                  <ErrorAlert status="error" message={createError.message} requestId={createError.requestId} />
                )}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer borderTop="1px solid" borderColor="#E2E8F0" px="24px" py="16px">
              <Flex justify="flex-end" gap="10px">
                <Button variant="outline" borderColor="#E2E8F0" color="#374151" borderRadius="8px"
                  onClick={() => setCreateOpen(false)} disabled={creating}>Batal</Button>
                <Button bg="#0D1B3E" color="white" borderRadius="8px" px="20px" loading={creating} loadingText="Menyimpan..." onClick={submitCreate}>
                  Simpan
                </Button>
              </Flex>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      {/* Statement detail + matching */}
      <Dialog.Root open={detailLoading || detail !== null || detailError !== null} onOpenChange={(d) => { if (!d.open) closeDetail() }}
        scrollBehavior="inside">
        <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content maxW="860px" borderRadius="16px" p="0" overflow="hidden">
            <Dialog.Header bg="#F8FAFC" borderBottom="1px solid" borderColor="#E2E8F0" px="24px" py="16px">
              <Flex justify="space-between" align="center" w="full">
                <Flex flexDir="column" gap="2px">
                  <Dialog.Title fontSize="15px" color="#1C2833" fontWeight="bold">
                    Statement {detail?.insurer_short_name ?? detail?.insurer_name ?? ""}
                  </Dialog.Title>
                  {detail && (
                    <Text fontSize="15px" color="#64748B">
                      {fmtDateID(detail.statement_date)}{detail.reference_number ? ` · ${detail.reference_number}` : ""}
                    </Text>
                  )}
                </Flex>
                <Dialog.CloseTrigger asChild>
                  <Button size="sm" variant="ghost" color="#64748B" borderRadius="8px" px="8px" aria-label="Tutup"><LuX size={16} /></Button>
                </Dialog.CloseTrigger>
              </Flex>
            </Dialog.Header>

            <Dialog.Body px="24px" py="20px">
              {detailLoading && <Skeleton h="120px" borderRadius="8px" />}
              {detailError && (
                <ErrorAlert status="error" message={detailError.message} requestId={detailError.requestId} />
              )}
              {detail && (
                <Flex flexDir="column" gap="20px">
                  <Flex gap="12px" flexWrap="wrap">
                    {[
                      { label: "Jumlah Statement", value: fmtIDR(detail.amount), color: "#1C2833" },
                      { label: "Tercocokkan", value: fmtIDR(detail.matched_amount), color: "#16A34A" },
                      { label: "Sisa Belum Cocok", value: fmtIDR(detail.unmatched_amount), color: detail.unmatched_amount === 0 ? "#16A34A" : "#D97706" },
                      { label: "Komisi Selisih", value: `${detail.discrepancy_count}`, color: detail.discrepancy_count ? "#DC2626" : "#64748B" },
                    ].map((c) => (
                      <Box key={c.label} flex="1" minW="150px" bg="#F8FAFC" border="1px solid" borderColor="#E2E8F0" borderRadius="10px" p="12px">
                        <Text fontSize="15px" color="#64748B" fontWeight="bold">{c.label.toUpperCase()}</Text>
                        <Text fontSize="15px" fontWeight="bold" color={c.color}>{c.value}</Text>
                      </Box>
                    ))}
                  </Flex>

                  {/* matched */}
                  <Box>
                    <Text fontSize="15px" fontWeight="bold" color="#1C2833" mb="8px">Komisi Tercocokkan ({detail.items.length})</Text>
                    {detail.items.length === 0 ? (
                      <Text fontSize="15px" color="#64748B">Belum ada komisi yang dicocokkan.</Text>
                    ) : (
                      <CardTable below={760} border="1px solid" borderColor="#E2E8F0" borderRadius="10px">
                        <Table.Root size="sm">
                          <Table.Header>
                            <Table.Row bg="#F8FAFC">
                              {["NASABAH", "NO. POLIS", "DIHARAPKAN", "DIBAYAR", "SELISIH", ""].map((h) => (
                                <Table.ColumnHeader key={h} {...colHeader}>{h}</Table.ColumnHeader>
                              ))}
                            </Table.Row>
                          </Table.Header>
                          <Table.Body>
                            {detail.items.map((it) => (
                              <Table.Row key={it.commission_id}>
                                <Table.Cell px="16px" py="8px"><Text fontSize="15px">{it.customer_name ?? "—"}</Text></Table.Cell>
                                <Table.Cell data-label="NO. POLIS" px="16px" py="8px"><Text fontSize="15px" fontFamily="mono" color="#64748B">{it.policy_number ?? "—"}</Text></Table.Cell>
                                <Table.Cell data-label="DIHARAPKAN" px="16px" py="8px"><Text fontSize="15px">{fmtIDR(it.expected_amount)}</Text></Table.Cell>
                                <Table.Cell data-label="DIBAYAR" px="16px" py="8px"><Text fontSize="15px" fontWeight="semibold">{fmtIDR(it.allocated_amount)}</Text></Table.Cell>
                                <Table.Cell data-label="SELISIH" px="16px" py="8px">
                                  <Text fontSize="15px" fontWeight="semibold" color={Math.abs(it.difference) <= 1 ? "#94A3B8" : "#DC2626"}>
                                    {Math.abs(it.difference) <= 1 ? "—" : `${it.difference > 0 ? "+" : "−"}${fmtIDR(Math.abs(it.difference))}`}
                                  </Text>
                                </Table.Cell>
                                <Table.Cell px="16px" py="8px">
                                  <Button size="xs" variant="ghost" color="#DC2626" disabled={busy} onClick={() => unmatch(it.commission_id)}>
                                    Lepas
                                  </Button>
                                </Table.Cell>
                              </Table.Row>
                            ))}
                          </Table.Body>
                        </Table.Root>
                      </CardTable>
                    )}
                  </Box>

                  {/* candidates */}
                  <Box>
                    <Text fontSize="15px" fontWeight="bold" color="#1C2833" mb="8px">
                      Komisi {detail.insurer_short_name ?? ""} yang Belum Dicocokkan
                    </Text>
                    {candidates === null ? (
                      <Skeleton h="60px" borderRadius="8px" />
                    ) : candidates.length === 0 ? (
                      <Text fontSize="15px" color="#64748B">Tidak ada komisi yang tersedia untuk dicocokkan.</Text>
                    ) : (
                      <Box overflowX="auto" border="1px solid" borderColor="#E2E8F0" borderRadius="10px" maxH="260px" overflowY="auto">
                        <Table.Root size="sm">
                          <Table.Body>
                            {candidates.map((c) => {
                              const on = c.commission_id in picked
                              return (
                                <Table.Row key={c.commission_id} bg={on ? "#EFF6FF" : undefined}>
                                  <Table.Cell px="12px" py="6px" w="36px">
                                    <Checkbox.Root checked={on} onCheckedChange={() => togglePick(c)}>
                                      <Checkbox.HiddenInput aria-label={`Pilih ${c.policy_number ?? c.commission_id}`} />
                                      <Checkbox.Control />
                                    </Checkbox.Root>
                                  </Table.Cell>
                                  <Table.Cell px="12px" py="6px">
                                    <Text fontSize="15px">{c.customer_name ?? "—"}</Text>
                                    <Text fontSize="15px" fontFamily="mono" color="#64748B">{c.policy_number ?? "—"}</Text>
                                  </Table.Cell>
                                  <Table.Cell px="12px" py="6px"><Text fontSize="15px" fontWeight="semibold">{fmtIDR(c.expected_amount)}</Text></Table.Cell>
                                  <Table.Cell px="12px" py="6px" w="160px">
                                    {on && (
                                      <Input size="xs" inputMode="numeric" aria-label="Jumlah dibayar" borderRadius="6px"
                                        value={groupDigits(picked[c.commission_id])}
                                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                          setPicked((p) => ({ ...p, [c.commission_id]: e.target.value.replace(/\D/g, "") }))} />
                                    )}
                                  </Table.Cell>
                                </Table.Row>
                              )
                            })}
                          </Table.Body>
                        </Table.Root>
                      </Box>
                    )}
                  </Box>
                </Flex>
              )}
            </Dialog.Body>

            {detail && (
              <Dialog.Footer borderTop="1px solid" borderColor="#E2E8F0" px="24px" py="16px">
                <Flex justify="space-between" align="center" w="full" gap="12px" flexWrap="wrap">
                  <Button variant="ghost" color="#DC2626" size="sm" gap="6px" disabled={busy} onClick={removeStatement}>
                    <LuTrash2 size={13} /> Hapus Statement
                  </Button>
                  <Flex align="center" gap="12px">
                    {Object.keys(picked).length > 0 && (
                      <Text fontSize="15px" color={remainderAfterPick < 0 ? "#DC2626" : "#64748B"}>
                        Dipilih {fmtIDR(pickedTotal)} · sisa {fmtIDR(remainderAfterPick)}
                      </Text>
                    )}
                    <Button bg="#0D1B3E" color="white" borderRadius="8px" px="20px" loading={busy}
                      disabled={Object.keys(picked).length === 0 || remainderAfterPick < 0} onClick={submitMatch}>
                      Cocokkan {Object.keys(picked).length > 0 ? `(${Object.keys(picked).length})` : ""}
                    </Button>
                  </Flex>
                </Flex>
              </Dialog.Footer>
            )}
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Box>
  )
}

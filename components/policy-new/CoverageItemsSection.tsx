"use client"

import { Box, Button, Dialog, Flex, IconButton, Input, Portal, Text } from "@chakra-ui/react"
import { LuPlus, LuPencil, LuTrash2 } from "react-icons/lu"
import { SearchSelect } from "@/components/ui/search-select"
import { type ApiCoverageType, COVERAGE_TYPE_LABELS } from "@/lib/api/policies"
import { useState, useMemo, type Dispatch, type SetStateAction } from "react"
import { fmtNumberID, fmtIDR } from "@/lib/format"
import { uid, INPUT, toIDR, rawIDR, FField, errBorder, LocalCoverage, EMPTY_COV_FORM } from "./shared"

/** Item pertanggungan drafted with the new policy (saved inline by POST /policies). */
export function CoverageItemsSection({ items, onChange, totalSumInsured: covTotalSI, totalPremium: covTotalPremium, error }: {
  items: LocalCoverage[]
  onChange: Dispatch<SetStateAction<LocalCoverage[]>>
  totalSumInsured: number
  totalPremium: number
  error?: string
}) {
  const [covDialogOpen, setCovDialogOpen]   = useState(false)
  const [editingCov, setEditingCov]         = useState<LocalCoverage | null>(null)
  const [covForm, setCovForm]               = useState(EMPTY_COV_FORM)
  // Client-side validation messages of the add/edit dialog, under their fields.
  const [covFieldErr, setCovFieldErr]       = useState<{ coverage_type?: string; sum_insured?: string; rate_permille?: string }>({})
  const [deletingCov, setDeletingCov]       = useState<LocalCoverage | null>(null)

  const covPreviewPremium = useMemo(() => {
    const s = rawIDR(covForm.sum_insured)
    const r = Number(covForm.rate_permille)
    return s > 0 && r > 0 ? Math.round(s * r / 1000) : null
  }, [covForm.sum_insured, covForm.rate_permille])

  // ── Coverage item handlers ────────────────────────────────────────────────

  function openAddCov() {
    setEditingCov(null)
    setCovForm(EMPTY_COV_FORM)
    setCovFieldErr({})
    setCovDialogOpen(true)
  }

  function openEditCov(cov: LocalCoverage) {
    setEditingCov(cov)
    setCovForm({
      coverage_type:  cov.coverage_type,
      coverage_label: cov.coverage_label,
      sum_insured:    fmtNumberID(cov.sum_insured),
      rate_permille:  String(cov.rate_permille),
      count_in_tsi:   cov.count_in_tsi,
    })
    setCovFieldErr({})
    setCovDialogOpen(true)
  }

  function saveCov() {
    const si = rawIDR(covForm.sum_insured)
    const rp = Number(covForm.rate_permille)
    const errs: typeof covFieldErr = {}
    if (!covForm.coverage_type) errs.coverage_type = "Kategori wajib diisi"
    if (!si) errs.sum_insured = "Uang Pertanggungan wajib diisi"
    if (!rp) errs.rate_permille = "Rate wajib diisi"
    if (Object.keys(errs).length > 0) { setCovFieldErr(errs); return }
    const premium = Math.round(si * rp / 1000)
    if (editingCov) {
      onChange(prev => prev.map(c =>
        c._id === editingCov._id
          ? { ...c, coverage_type: covForm.coverage_type, coverage_label: covForm.coverage_label, sum_insured: si, rate_permille: rp, premium_amount: premium, count_in_tsi: covForm.count_in_tsi }
          : c
      ))
    } else {
      onChange(prev => [...prev, {
        _id: uid(),
        coverage_type:  covForm.coverage_type,
        coverage_label: covForm.coverage_label,
        sum_insured:    si,
        rate_permille:  rp,
        premium_amount: premium,
        count_in_tsi:   covForm.count_in_tsi,
      }])
    }
    setCovDialogOpen(false)
  }

  function deleteCov(cov: LocalCoverage) {
    onChange(prev => prev.filter(c => c._id !== cov._id))
    setDeletingCov(null)
  }

  return (
    <>
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor={error ? "#DC2626" : "#E2E8F0"} overflow="hidden">
        <Flex
          px="20px" py="14px" justify="space-between" align="center"
          borderBottom="1px solid" borderColor="#E2E8F0"
        >
          <Box borderLeft="3px solid #0D1B3E" pl="10px">
            <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">Item Coverage</Text>
          </Box>
          <Button
            size="sm" bg="#0D1B3E" color="white" fontSize="13px" gap="4px"
            borderRadius="6px" _hover={{ bg: "#1A2F5C" }} onClick={openAddCov}
          >
            <LuPlus size={12} /> Tambah Item
          </Button>
        </Flex>

        {items.length === 0 ? (
          <Flex px="16px" py="24px" align="center" justify="center" direction="column" gap="6px">
            <Text color="#64748B" fontSize="14px">
              Belum ada item. Klik &quot;+ Tambah Item&quot; untuk mulai.
            </Text>
            {error && <Text color="#DC2626" fontSize="13px">{error}</Text>}
          </Flex>
        ) : (
          <>
            {items.map((cov, idx) => (
              <Flex
                key={cov._id} flexDir="column" gap="6px"
                px="16px" py="12px"
                borderBottom="1px solid" borderColor="#F1F5F9"
                bg={idx % 2 === 0 ? "white" : "#FAFBFC"}
              >
                {/* Top row: name + action buttons */}
                <Flex align="center" justify="space-between" gap="8px">
                  <Flex align="center" gap="0 6px" minW="0" flexWrap="wrap">
                    <Text color="#1C2833" fontSize="14px" fontWeight="medium">
                      {COVERAGE_TYPE_LABELS[cov.coverage_type]}
                    </Text>
                    {cov.coverage_label && (
                      <Text color="#64748B" fontSize="13px" overflowWrap="anywhere">— {cov.coverage_label}</Text>
                    )}
                  </Flex>
                  <Flex gap="4px" flexShrink={0}>
                    <IconButton
                      size="xs" variant="ghost" aria-label="Ubah"
                      color="#64748B" _hover={{ bg: "#EFF6FF", color: "#1D4ED8" }}
                      onClick={() => openEditCov(cov)}
                    >
                      <LuPencil size={12} />
                    </IconButton>
                    <IconButton
                      size="xs" variant="ghost" aria-label="Hapus"
                      color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }}
                      onClick={() => setDeletingCov(cov)}
                    >
                      <LuTrash2 size={12} />
                    </IconButton>
                  </Flex>
                </Flex>
                {/* Bottom row: financial details */}
                <Flex gap="16px" flexWrap="wrap">
                  <Text color="#64748B" fontSize="13px">
                    UP: <Text as="span" color="#1C2833" fontWeight="medium">
                      {fmtIDR(cov.sum_insured)}
                    </Text>
                  </Text>
                  <Text color="#64748B" fontSize="13px">
                    Rate: <Text as="span" color="#1C2833" fontWeight="medium">{cov.rate_permille}‰</Text>
                  </Text>
                  {!cov.count_in_tsi && (
                    <Text
                      fontSize="13px" fontWeight="semibold" color="#92400E"
                      bg="#FEF3C7" px="6px" py="2px" borderRadius="4px"
                    >
                      UP tidak dihitung
                    </Text>
                  )}
                  <Text color="#64748B" fontSize="13px">
                    Premi: <Text as="span" color="#0D1B3E" fontWeight="semibold">
                      {fmtIDR(cov.premium_amount)}
                    </Text>
                  </Text>
                </Flex>
              </Flex>
            ))}

            {/* Total row */}
            <Flex px="16px" py="10px" gap="4px 12px" flexWrap="wrap" justify="space-between" align="center" bg="#F1F5F9">
              <Text color="#64748B" fontSize="13px" fontWeight="semibold">
                Total UP: {fmtIDR(covTotalSI)}
              </Text>
              <Text color="#0D1B3E" fontSize="14px" fontWeight="bold">
                Total Premi: {fmtIDR(covTotalPremium)}
              </Text>
            </Flex>
          </>
        )}
      </Box>

      {/* ── Add/Edit coverage dialog ────────────────────────────────────────── */}
      <Dialog.Root
        open={covDialogOpen}
        onOpenChange={({ open }) => { if (!open) { setCovDialogOpen(false); setCovFieldErr({}) } }}
      >
        <Portal>
        <Dialog.Backdrop bg="rgba(0,0,0,0.45)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="16px" maxW="420px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">
                {editingCov ? "Ubah Item Pertanggungan" : "Tambah Item Pertanggungan"}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="14px">

                <FField block label="Kategori" required error={covFieldErr.coverage_type}>
                  <SearchSelect
                    w="100%"
                    invalid={!!covFieldErr.coverage_type}
                    value={covForm.coverage_type}
                    onChange={v => { setCovFieldErr(x => ({ ...x, coverage_type: undefined })); setCovForm(f => ({ ...f, coverage_type: v as ApiCoverageType })) }}
                    options={(Object.entries(COVERAGE_TYPE_LABELS) as [ApiCoverageType, string][]).map(([value, label]) => ({ value, label }))}
                  />
                </FField>

                <FField block label="Label (Opsional)">
                  <Input
                    {...INPUT} w="100%"
                    placeholder="Contoh: Stok 1, Bangunan Utama"
                    value={covForm.coverage_label}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setCovForm(f => ({ ...f, coverage_label: e.target.value }))
                    }
                  />
                </FField>

                <FField block label="Uang Pertanggungan (IDR)" required error={covFieldErr.sum_insured}>
                  <Input
                    {...INPUT} w="100%" {...errBorder(covFieldErr.sum_insured)} h="44px" fontSize="15px"
                    inputMode="numeric"
                    placeholder="0"
                    value={covForm.sum_insured}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      setCovFieldErr(x => ({ ...x, sum_insured: undefined }))
                      setCovForm(f => ({ ...f, sum_insured: toIDR(e.target.value) }))
                    }}
                  />
                </FField>

                <FField block label="Rate (‰)" required error={covFieldErr.rate_permille}>
                  <Input
                    {...INPUT} w="100%" {...errBorder(covFieldErr.rate_permille)}
                    type="number" min={0} step="0.0001" placeholder="2.28"
                    value={covForm.rate_permille}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      setCovFieldErr(x => ({ ...x, rate_permille: undefined }))
                      setCovForm(f => ({ ...f, rate_permille: e.target.value }))
                    }}
                  />
                  {covPreviewPremium !== null && (
                    <Flex
                      mt="4px" px="12px" py="6px" borderRadius="8px"
                      bg="#EFF6FF" align="center" justify="space-between"
                    >
                      <Text fontSize="13px" color="#64748B">Preview Premi</Text>
                      <Text fontSize="14px" fontWeight="bold" color="#1D4ED8">
                        {fmtIDR(covPreviewPremium)}
                      </Text>
                    </Flex>
                  )}
                </FField>

                <Flex
                  align="center" gap="10px" px="12px" py="10px"
                  borderRadius="8px" border="1px solid" borderColor="#E2E8F0"
                  cursor="pointer"
                  role="checkbox" aria-checked={covForm.count_in_tsi} tabIndex={0}
                  onClick={() => setCovForm(f => ({ ...f, count_in_tsi: !f.count_in_tsi }))}
                  onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setCovForm(f => ({ ...f, count_in_tsi: !f.count_in_tsi })) } }}
                >
                  <Box
                    w="16px" h="16px" borderRadius="4px" flexShrink={0}
                    border="2px solid" borderColor={covForm.count_in_tsi ? "#0D1B3E" : "#CBD5E1"}
                    bg={covForm.count_in_tsi ? "#0D1B3E" : "white"}
                    display="flex" alignItems="center" justifyContent="center"
                  >
                    {covForm.count_in_tsi && <Box w="8px" h="8px" borderRadius="2px" bg="white" />}
                  </Box>
                  <Flex flexDir="column">
                    <Text fontSize="14px" color="#1C2833" fontWeight="medium">Hitung UP dalam Total TSI</Text>
                    <Text fontSize="13px" color="#64748B">
                      {covForm.count_in_tsi
                        ? "UP item ini menambah total uang pertanggungan polis"
                        : "Premi tetap dihitung, tapi UP tidak dihitung ganda (misal: klausula RSMD, OTHERS)"}
                    </Text>
                  </Flex>
                </Flex>


              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Dialog.ActionTrigger asChild>
                <Button flex="1" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px">Batal</Button>
              </Dialog.ActionTrigger>
              <Button flex="1" bg="#0D1B3E" color="white" fontSize="15px" onClick={saveCov}>
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      {/* ── Delete coverage confirm ─────────────────────────────────────────── */}
      <Dialog.Root
        open={deletingCov !== null}
        onOpenChange={({ open }) => { if (!open) setDeletingCov(null) }}
      >
        <Portal>
        <Dialog.Backdrop bg="rgba(0,0,0,0.45)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="16px" maxW="380px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Hapus Item Coverage</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Text color="#64748B" fontSize="15px" lineHeight="1.6">
                Hapus{" "}
                <Text as="strong" color="#1C2833">
                  {deletingCov
                    ? COVERAGE_TYPE_LABELS[deletingCov.coverage_type] +
                      (deletingCov.coverage_label ? ` – ${deletingCov.coverage_label}` : "")
                    : ""}
                </Text>?
              </Text>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Dialog.ActionTrigger asChild>
                <Button flex="1" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px">Batal</Button>
              </Dialog.ActionTrigger>
              <Button flex="1" bg="#DC2626" color="white" fontSize="15px"
                onClick={() => deletingCov && deleteCov(deletingCov)}>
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

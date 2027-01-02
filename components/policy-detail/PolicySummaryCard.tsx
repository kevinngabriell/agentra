import { Badge, Box, Flex, Grid, Text } from "@chakra-ui/react"
import { LuMapPin } from "react-icons/lu"
import { PolicySubAgent } from "@/components/sub-agents"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import { COVERAGE_TYPE_LABELS, type ApiCoverageItem, type ApiPolicyDetail } from "@/lib/api/policies"
import { daysUntilLocal, fmtDateID, fmtIDR } from "@/lib/format"
import type { ApiProductTypeInfo } from "@/lib/api/master-products"

/** Coverage rows: two columns on phones, the full four-column table from md. */
const COVERAGE_GRID = {
  templateColumns: { base: "minmax(0, 1fr) auto", md: "minmax(0, 1.5fr) minmax(0, 1fr) 64px minmax(90px, auto)" },
  gap: "4px 8px",
} as const

const lbl = { color: "#94A3B8", fontSize: "13px", fontWeight: "semibold", letterSpacing: "0.05em" } as const

/** "Detail Polis": parties, period, risk location, coverage items and the money breakdown. */
export function PolicySummaryCard({ policy, productLabel, productTypeInfo: policyTypeInfo, catalogError, coverages, coverageTotals, coverageLoading, onSubAgentChanged }: {
  policy: ApiPolicyDetail
  productLabel: string
  productTypeInfo: ApiProductTypeInfo | null
  catalogError: FormError | null
  coverages: ApiCoverageItem[]
  coverageTotals: { total_sum_insured: number; total_premium: number }
  coverageLoading: boolean
  onSubAgentChanged: () => Promise<void>
}) {
  const days = daysUntilLocal(policy.coverage_end)
  const paymentStatusCfg = {
    unpaid:    { bg: "#FEE2E2", color: "#DC2626", label: "Belum Dibayar" },
    paid:      { bg: "#FEF3C7", color: "#D97706", label: "Sudah Dibayar" },
    confirmed: { bg: "#DCFCE7", color: "#16A34A", label: "Terkonfirmasi" },
  }[policy.payment_status] ?? { bg: "#F1F5F9", color: "#64748B", label: policy.payment_status }

  const effectivePremium = coverageTotals.total_premium > 0 ? coverageTotals.total_premium : Number(policy.premium_amount)
  const commissionAmount = policy.commission_amount != null ? Number(policy.commission_amount) : Math.round(effectivePremium * Number(policy.commission_rate) / 100)
  const commissionTaxAmount = policy.commission_tax_amount != null ? Number(policy.commission_tax_amount) : 0
  const netCommissionAmount = policy.net_commission_amount != null ? Number(policy.net_commission_amount) : (commissionAmount - commissionTaxAmount)

  return (
    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p={{ base: "16px", md: "24px" }}>
      <Flex justify="space-between" align="center" gap="4px 12px" flexWrap="wrap" mb="20px">
        <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Detail Polis</Text>
        {policy.updated_at && (
          <Text color="#64748B" fontSize="13px">Terakhir diupdate: {fmtDateID(policy.updated_at)}</Text>
        )}
      </Flex>

      <Flex gap="32px" mb="20px" flexWrap="wrap">
        <Flex flexDir="column" gap="4px" flex="1" minW="160px">
          <Text {...lbl}>NASABAH</Text>
          <Text color="#1C2833" fontSize="15px" fontWeight="semibold">{policy.customer?.display_name ?? policy.customer_name}</Text>
          {policy.customer?.personal_address && (
            <Text color="#64748B" fontSize="13px">{policy.customer.personal_address}</Text>
          )}
        </Flex>
        <Flex flexDir="column" gap="4px" flex="1" minW="160px">
          <Text {...lbl}>NAMA TERTANGGUNG</Text>
          <Text color="#1C2833" fontSize="15px">
            {policy.insured_name || policy.customer?.display_name || policy.customer_name}
          </Text>
          {policy.qq_name && policy.qq_name !== (policy.insured_name || policy.customer?.display_name || policy.customer_name) ? (
            <Text color="#6D28D9" fontSize="13px">Dicetak: {policy.qq_name}</Text>
          ) : !policy.insured_name && (
            <Text color="#64748B" fontSize="13px">Memakai nama nasabah (tidak ada override)</Text>
          )}
        </Flex>
        <Flex flexDir="column" gap="4px" flex="1" minW="160px">
          <Text {...lbl}>PERIODE POLIS</Text>
          <Text color="#1C2833" fontSize="15px">{fmtDateID(policy.coverage_start)} – {fmtDateID(policy.coverage_end)}</Text>
          {days > 0
            ? <Text color="#3B82F6" fontSize="13px">Sisa {days} hari</Text>
            : days === 0
              ? <Text color="#D97706" fontSize="13px">Berakhir hari ini</Text>
              : <Text color="#DC2626" fontSize="13px">Sudah berakhir {Math.abs(days)} hari lalu</Text>
          }
        </Flex>
      </Flex>

      <Flex gap="32px" mb="24px" flexWrap="wrap">
        <Flex flexDir="column" gap="4px" flex="1" minW="160px">
          <Text {...lbl}>JENIS PRODUK</Text>
          <Text color="#1C2833" fontSize="15px">{productLabel}</Text>
        </Flex>
        <Flex flexDir="column" gap="4px" flex="1" minW="160px">
          <Text {...lbl}>SUB-AGEN</Text>
          <PolicySubAgent
            policyId={policy.policy_id}
            subAgentId={policy.issuing_agent_id}
            onChanged={onSubAgentChanged}
          />
        </Flex>
        {catalogError && (
          <Box w="100%">
            <ErrorAlert status="error" message={catalogError.message} requestId={catalogError.requestId} />
          </Box>
        )}
        {policy.construction_class && (
          <Flex flexDir="column" gap="4px" flex="1" minW="160px">
            <Text {...lbl}>KELAS KONSTRUKSI</Text>
            <Flex align="flex-start" gap="8px">
              <Box px="7px" py="2px" borderRadius="5px" bg="#FEF3C7" fontSize="13px" fontWeight="bold" color="#D97706" whiteSpace="nowrap" flexShrink={0}>
                Kelas {policy.construction_class}
              </Box>
              <Text color="#64748B" fontSize="13px" lineHeight="1.4" pt="2px">
                {(policyTypeInfo?.option_labels?.construction_class?.[policy.construction_class] ?? "").replace(/^Kelas \w+ – /, "")}
              </Text>
            </Flex>
          </Flex>
        )}
        {policy.object_insured && (
          <Flex flexDir="column" gap="4px" flex="1" minW="160px">
            <Text {...lbl}>OBJEK PERTANGGUNGAN</Text>
            <Text color="#1C2833" fontSize="15px">{policy.object_insured}</Text>
          </Flex>
        )}
      </Flex>

      {(policy.risk_address || policy.risk_latitude != null) && (
        <Flex justify="space-between" align="flex-end" flexWrap="wrap" gap="12px" mb="24px">
          <Flex flexDir="column" gap="4px" flex="1" minW="220px">
            <Text {...lbl}>LOKASI RISIKO</Text>
            <Text color="#1C2833" fontSize="15px">
              {[policy.risk_address, policy.risk_village, policy.risk_district, policy.risk_city, policy.risk_province, policy.risk_postal_code]
                .filter(Boolean).join(", ") || "—"}
            </Text>
          </Flex>
          {policy.risk_latitude != null && policy.risk_longitude != null && (
            <a
              href={`https://www.google.com/maps?q=${policy.risk_latitude},${policy.risk_longitude}`}
              target="_blank" rel="noopener noreferrer"
            >
              <Flex align="center" gap="6px" px="10px" py="6px" borderRadius="8px" bg="#EFF6FF" border="1px solid" borderColor="#BFDBFE">
                <LuMapPin size={13} color="#1D4ED8" />
                <Text fontSize="13px" color="#1D4ED8" fontWeight="semibold">Buka di Peta</Text>
              </Flex>
            </a>
          )}
        </Flex>
      )}

      {/* Rincian Keuangan + Coverage breakdown */}
      <Box bg="#F8FAFC" borderRadius="10px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">

        {/* Header */}
        <Flex px="16px" py="10px" gap="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#E2E8F0">
          <Text color="#1C2833" fontSize="14px" fontWeight="semibold">Uang Pertanggungan & Rate</Text>
        </Flex>

        {/* Column headers (only when rows exist) */}
        {coverages.length > 0 && (
          <Grid {...COVERAGE_GRID} display={{ base: "none", md: "grid" }} px="16px" py="6px" bg="#F1F5F9" borderBottom="1px solid" borderColor="#E2E8F0">
            <Text color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em">KATEGORI</Text>
            <Text color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">UANG PERTANGGUNGAN</Text>
            <Text color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">RATE ‰</Text>
            <Text color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">PREMI</Text>
          </Grid>
        )}

        {/* Skeleton while loading */}
        {coverageLoading && (
          <Flex px="16px" py="14px" align="center" justify="center">
            <Text color="#64748B" fontSize="14px">Memuat...</Text>
          </Flex>
        )}

        {/* Empty state */}
        {!coverageLoading && coverages.length === 0 && (
          <Flex px="16px" py="20px" align="center" justify="center">
            <Text color="#64748B" fontSize="15px">Belum ada item pertanggungan. Tambahkan lewat Endosemen Data Polis atau Koreksi Data.</Text>
          </Flex>
        )}

        {/* Coverage rows. Phones have no header row: item and premium on top, sum insured and rate below them. */}
        {!coverageLoading && coverages.map((cov) => (
          <Grid key={cov.coverage_id} {...COVERAGE_GRID} px="16px" py="10px" alignItems="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
            <Flex flexDir="column" gap="1px">
              <Text color="#1C2833" fontSize="14px">{COVERAGE_TYPE_LABELS[cov.coverage_type]}</Text>
              {cov.coverage_label && <Text color="#64748B" fontSize="13px">{cov.coverage_label}</Text>}
            </Flex>
            <Text order={{ base: 3, md: 2 }} color="#64748B" fontSize="13px" fontFamily="mono" textAlign={{ base: "left", md: "right" }}>
              <Text as="span" display={{ md: "none" }} fontFamily="body">UP </Text>
              {fmtIDR(cov.sum_insured)}
            </Text>
            <Text order={{ base: 4, md: 3 }} color="#64748B" fontSize="13px" textAlign="right">
              {parseFloat(cov.rate_permille)}‰
            </Text>
            <Text order={{ base: 2, md: 4 }} color="#1C2833" fontSize="14px" fontWeight="medium" textAlign="right">
              {fmtIDR(cov.premium_amount)}
            </Text>
          </Grid>
        ))}

        {/* Total row */}
        {coverages.length > 0 && (
          <Flex px="16px" py="10px" gap="4px 12px" flexWrap="wrap" justify="space-between" align="center" bg="#F1F5F9" borderBottom="1px solid" borderColor="#E2E8F0">
            <Text color="#64748B" fontSize="13px" fontWeight="semibold">
              Total UP: {fmtIDR(coverageTotals.total_sum_insured)}
            </Text>
            <Text color="#1C2833" fontSize="14px" fontWeight="semibold">
              Total Premi: {fmtIDR(coverageTotals.total_premium)}
            </Text>
          </Flex>
        )}

        {/* KOMISI breakdown */}
        <Flex px="16px" py="10px" gap="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
          <Text color="#64748B" fontSize="13px">Gross Komisi ({policy.commission_rate}%)</Text>
          <Text color="#1C2833" fontSize="14px">{fmtIDR(commissionAmount)}</Text>
        </Flex>
        {commissionTaxAmount > 0 && (
          <Flex px="16px" py="8px" gap="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
            <Text color="#64748B" fontSize="13px">PPh / Pajak ({((policy.commission_tax_rate ?? 0) * 100).toFixed(1)}%)</Text>
            <Text color="#DC2626" fontSize="13px">−{fmtIDR(commissionTaxAmount)}</Text>
          </Flex>
        )}
        <Flex px="16px" py="10px" gap="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="#F0FDF4">
          <Text color="#15803D" fontSize="14px" fontWeight="semibold">Net Komisi (Agen)</Text>
          <Text color="#15803D" fontSize="15px" fontWeight="bold">{fmtIDR(netCommissionAmount)}</Text>
        </Flex>
        {policy.materai_amount > 0 && (
          <Flex px="16px" py="8px" gap="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
            <Text color="#64748B" fontSize="13px">Materai</Text>
            <Text color="#1C2833" fontSize="13px">{fmtIDR(policy.materai_amount)}</Text>
          </Flex>
        )}
        {(policy.biaya_polis ?? 0) > 0 && (
          <Flex px="16px" py="8px" gap="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
            <Text color="#64748B" fontSize="13px">Biaya Polis</Text>
            <Text color="#1C2833" fontSize="13px">{fmtIDR(policy.biaya_polis!)}</Text>
          </Flex>
        )}
        {(policy.diskon ?? 0) > 0 && (
          <Flex px="16px" py="8px" gap="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
            <Text color="#64748B" fontSize="13px">Diskon</Text>
            <Text color="#DC2626" fontSize="13px">−{fmtIDR(policy.diskon!)}</Text>
          </Flex>
        )}
        <Flex px="16px" py="10px" gap="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#BFDBFE" bg="#EFF6FF">
          <Text color="#1D4ED8" fontSize="14px" fontWeight="semibold">Tagihan Nasabah</Text>
          <Text color="#1D4ED8" fontSize="15px" fontWeight="bold">
            {fmtIDR(Number(policy.customer_premium_amount ?? 0))}
          </Text>
        </Flex>

        {/* STATUS PEMBAYARAN */}
        <Flex px="16px" py="12px" gap="12px" justify="space-between" align="center" bg="#EFF6FF">
          <Text color="#1D4ED8" fontSize="14px" fontWeight="bold">STATUS PEMBAYARAN</Text>
          <Badge px="10px" py="3px" borderRadius="full" fontSize="13px" bg={paymentStatusCfg.bg} color={paymentStatusCfg.color}>
            {paymentStatusCfg.label}
          </Badge>
        </Flex>
      </Box>

      {policy.coverage_notes && (
        <Box mt="16px" p="12px" bg="#F8FAFC" borderRadius="8px" border="1px solid" borderColor="#E2E8F0">
          <Text color="#64748B" fontSize="13px" fontWeight="semibold" mb="4px">CATATAN COVERAGE</Text>
          <Text color="#1C2833" fontSize="14px">{policy.coverage_notes}</Text>
        </Box>
      )}
    </Box>
  )
}

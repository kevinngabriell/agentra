"use client"

import { Box, Button, Flex, NativeSelect, Skeleton, Table, Text } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { LuDownload, LuPrinter } from "react-icons/lu"
import { exportReport, getReport, type Report, type ReportColumn, type ReportKey } from "@/lib/api/reports"
import { getInsurers, type ApiInsurer } from "@/lib/api/insurers"
import { errorMessage, errorStatus, saveBlob } from "@/lib/api/client"
import { fmtIDR, fmtNumberID, fmtDateID } from "@/lib/format"
import { MonthPickerButton } from "@/components/ui/month-picker"
import { CustomerPicker } from "@/components/documents/UploadDocumentDialog"
import { getCustomerDetail } from "@/lib/api/customers"

export interface ReportDef {
  key: ReportKey
  label: string
  description: string
  /** Which controls the report understands. */
  year?: boolean
  month?: boolean
  insurer?: boolean
  groupBy?: { value: string; label: string }[]
  /** Needs a customer (statement of account); offers the customer's whole group when it has one. */
  customer?: boolean
}

export const REPORT_DEFS: ReportDef[] = [
  { key: "payment-consolidation", label: "Konsolidasi Pembayaran", description: "Premi per insurer dan status pembayarannya, untuk dilaporkan ke kantor pusat.", year: true, month: true, insurer: true },
  { key: "lapsed", label: "Polis Lapsed", description: "Polis yang berakhir tanpa diperpanjang.", year: true, insurer: true },
  { key: "portfolio", label: "Portofolio", description: "Polis aktif menurut produk dan insurer.", insurer: true },
  { key: "retention", label: "Retensi", description: "Retensi polis dan customer dari tahun ke tahun.", year: true, insurer: true },
  {
    key: "commissions", label: "Komisi", description: "Ringkasan komisi menurut insurer, produk, sub-agen atau bulan.", year: true, insurer: true,
    groupBy: [{ value: "insurer", label: "Insurer" }, { value: "product", label: "Produk" }, { value: "sub_agent", label: "Sub-agen" }, { value: "month", label: "Bulan" }],
  },
  { key: "sub-agent-production", label: "Produksi Sub-agen", description: "Produksi, komisi dan tingkat perpanjangan per sub-agen.", year: true, insurer: true },
  {
    key: "claims", label: "Klaim & Loss Ratio", description: "Jumlah klaim, klaim disetujui dan loss ratio terhadap premi.", year: true, insurer: true,
    groupBy: [{ value: "insurer", label: "Insurer" }, { value: "product", label: "Produk" }],
  },
  {
    key: "accumulation", label: "Akumulasi Risiko", description: "Nilai pertanggungan aktif per kawasan, kota, kecamatan atau zona gempa — konsentrasi risiko banjir / gempa / kebakaran merambat.",
    groupBy: [{ value: "area", label: "Kawasan" }, { value: "city", label: "Kota" }, { value: "district", label: "Kecamatan" }, { value: "eq_zone", label: "Zona gempa" }],
  },
  { key: "endorsements", label: "Endosemen & Nota", description: "Nota debit / kredit endosemen dan pembatalan, dengan komisinya.", year: true, month: true, insurer: true },
  { key: "statement", label: "Rekening Koran", description: "Semua nota yang ditagih ke satu nasabah atau grup perusahaan, dengan sisa tagihannya.", customer: true },
]

function formatCell(col: ReportColumn, v: string | number | null | undefined): string {
  if (v === null || v === undefined || v === "") return "-"
  switch (col.type) {
    case "money": return fmtIDR(Number(v))
    case "int":   return fmtNumberID(Number(v))
    case "pct":   return `${fmtNumberID(Number(v), { maximumFractionDigits: 1 })}%`
    case "date":  return fmtDateID(String(v))
    default:      return String(v)
  }
}

const selectStyle = { bg: "white", borderColor: "#E2E8F0", fontSize: "15px", color: "#374151" } as const

export function ReportView({ def }: { def: ReportDef }) {
  const thisYear = new Date().getFullYear()
  const [year, setYear]       = useState(thisYear)
  const [month, setMonth]     = useState<string | null>(null)
  const [insurerId, setInsurerId] = useState("")
  const [groupBy, setGroupBy] = useState(def.groupBy?.[0]?.value ?? "")
  const [insurers, setInsurers] = useState<ApiInsurer[]>([])
  const [exporting, setExporting] = useState(false)
  const [result, setResult]   = useState<{ id: string; report: Report | null; error: string | null } | null>(null)
  const [customer, setCustomer] = useState<{ id: string; name: string } | null>(null)
  const [group, setGroup] = useState<{ customerId: string; id: string | null; name: string | null } | null>(null)
  const [wholeGroup, setWholeGroup] = useState(false)

  const groupId = group && customer && group.customerId === customer.id ? group.id : null
  const params = {
    year: def.year ? year : undefined,
    month: def.month && month ? month : undefined,
    insurer_id: insurerId || undefined,
    group_by: groupBy || undefined,
    ...(def.customer && customer ? (wholeGroup && groupId ? { group_id: groupId } : { customer_id: customer.id }) : {}),
  }
  const needsCustomer = !!def.customer && !customer
  const requestId = JSON.stringify([def.key, params])

  useEffect(() => {
    if (def.insurer) getInsurers(true).then(setInsurers).catch(() => {})
  }, [def.insurer])

  // The picked customer's group, to offer the whole group's statement.
  useEffect(() => {
    if (!customer || !def.customer) return
    let cancelled = false
    getCustomerDetail(customer.id)
      .then((d) => { if (!cancelled) setGroup({ customerId: customer.id, id: d.group_id ?? null, name: d.group_name ?? null }) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [customer, def.customer])

  useEffect(() => {
    if (needsCustomer) return
    const ctrl = new AbortController()
    getReport(def.key, JSON.parse(requestId)[1], ctrl.signal)
      .then((report) => setResult({ id: requestId, report, error: null }))
      .catch((err: unknown) => {
        if (ctrl.signal.aborted || errorStatus(err) === 401) return
        setResult({ id: requestId, report: null, error: errorMessage(err, "Data laporan belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") })
      })
    return () => ctrl.abort()
  }, [def.key, requestId, needsCustomer])

  const loading = result?.id !== requestId
  const report  = loading ? null : result?.report ?? null
  const error   = loading ? null : result?.error ?? null

  async function handleExport() {
    setExporting(true)
    try {
      const { blob, filename } = await exportReport(def.key, params)
      saveBlob(blob, filename)
    } catch (err: unknown) {
      setResult((p) => ({ id: requestId, report: p?.report ?? null, error: errorMessage(err, "Gagal mengekspor laporan") }))
    } finally {
      setExporting(false)
    }
  }

  const years = Array.from({ length: 6 }, (_, i) => thisYear - i)

  return (
    <Flex flexDir="column" gap="16px">
      <Flex justify="space-between" align="flex-end" flexWrap="wrap" gap="12px" className="no-print">
        <Flex gap="12px" flexWrap="wrap" align="center">
          {def.year && (
            <NativeSelect.Root w="110px" size="sm">
              <NativeSelect.Field aria-label="Tahun" value={year} onChange={(e) => { setYear(Number(e.target.value)); setMonth(null) }} {...selectStyle}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          )}
          {def.month && (
            month
              ? <Flex gap="8px" align="center">
                  <MonthPickerButton month={month} onChange={setMonth} />
                  <Button size="sm" variant="ghost" fontSize="15px" onClick={() => setMonth(null)}>Setahun penuh</Button>
                </Flex>
              : <Button size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px"
                  onClick={() => setMonth(`${year}-${String(new Date().getMonth() + 1).padStart(2, "0")}`)}>
                  Pilih bulan
                </Button>
          )}
          {def.customer && (
            <Flex gap="10px" align="center" flexWrap="wrap">
              <Box w="280px"><CustomerPicker value={customer} onChange={(c) => { setCustomer(c); setWholeGroup(false) }} /></Box>
              {groupId && (
                <Flex as="label" gap="6px" align="center" fontSize="14px" color="#374151">
                  <input type="checkbox" checked={wholeGroup} onChange={(e) => setWholeGroup(e.target.checked)} />
                  Seluruh grup {group?.name ?? ""}
                </Flex>
              )}
            </Flex>
          )}
          {def.insurer && (
            <NativeSelect.Root w="180px" size="sm">
              <NativeSelect.Field aria-label="Insurer" value={insurerId} onChange={(e) => setInsurerId(e.target.value)} {...selectStyle}>
                <option value="">Semua insurer</option>
                {insurers.map((i) => <option key={i.insurer_id} value={i.insurer_id}>{i.short_name}</option>)}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          )}
          {def.groupBy && (
            <NativeSelect.Root w="160px" size="sm">
              <NativeSelect.Field aria-label="Kelompokkan menurut" value={groupBy} onChange={(e) => setGroupBy(e.target.value)} {...selectStyle}>
                {def.groupBy.map((g) => <option key={g.value} value={g.value}>Per {g.label}</option>)}
              </NativeSelect.Field>
              <NativeSelect.Indicator />
            </NativeSelect.Root>
          )}
        </Flex>
        <Flex gap="8px">
          <Button size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px" gap="6px"
            onClick={handleExport} loading={exporting} disabled={loading || !report}>
            <LuDownload size={13} /> Excel
          </Button>
          <Button size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px" gap="6px"
            onClick={() => window.print()} disabled={loading || !report}>
            <LuPrinter size={13} /> PDF
          </Button>
        </Flex>
      </Flex>

      {error && (
        <Box bg="#FEF2F2" border="1px solid" borderColor="#FECACA" borderRadius="10px" p="16px">
          <Text color="#DC2626" fontSize="15px">{error}</Text>
        </Box>
      )}

      {needsCustomer ? <Text color="#64748B" fontSize="15px">Pilih nasabah untuk melihat rekening korannya.</Text>
        : loading ? <Skeleton h="240px" borderRadius="12px" /> : report && (
        <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
          <Flex px="20px" py="14px" borderBottom="1px solid" borderColor="#E2E8F0" justify="space-between" align="center" gap="12px" flexWrap="wrap">
            <Text color="#1C2833" fontSize="15px" fontWeight="semibold">{report.title}</Text>
            <Text color="#64748B" fontSize="15px">{report.truncated ? `${fmtNumberID(report.rows.length)} dari ${fmtNumberID(report.total_rows ?? 0)} baris` : `${report.rows.length} baris`}</Text>
          </Flex>
          {report.truncated && (
            <Box px="20px" py="10px" bg="#FEF3C7">
              <Text color="#92400E" fontSize="15px">Layar hanya menampilkan sebagian baris. Total sudah mencakup semua baris. Unduh Excel untuk data lengkap.</Text>
            </Box>
          )}
          {report.rows.length === 0 ? (
            <Flex align="center" justify="center" py="32px">
              <Text color="#64748B" fontSize="15px">Tidak ada data untuk filter ini</Text>
            </Flex>
          ) : (
            <Box overflowX="auto">
              <Table.Root>
                <Table.Header>
                  <Table.Row bg="#F8FAFC">
                    {report.columns.map((c) => (
                      <Table.ColumnHeader key={c.key} color="#64748B" fontSize="15px" fontWeight="bold" letterSpacing="0.05em" px="16px" py="10px"
                        textAlign={c.type === "text" || c.type === "date" ? "left" : "right"}>
                        {c.label.toUpperCase()}
                      </Table.ColumnHeader>
                    ))}
                  </Table.Row>
                </Table.Header>
                <Table.Body>
                  {report.rows.map((row, i) => (
                    <Table.Row key={i} borderBottom="1px solid" borderColor="#F1F5F9">
                      {report.columns.map((c, ci) => (
                        <Table.Cell key={c.key} px="16px" py="10px" fontSize="15px" color={ci === 0 ? "#1C2833" : "#475569"}
                          fontWeight={ci === 0 ? "medium" : "normal"} textAlign={c.type === "text" || c.type === "date" ? "left" : "right"}>
                          {formatCell(c, row[c.key])}
                        </Table.Cell>
                      ))}
                    </Table.Row>
                  ))}
                  {report.totals && (
                    <Table.Row bg="#F8FAFC">
                      {report.columns.map((c, ci) => (
                        <Table.Cell key={c.key} px="16px" py="10px" fontSize="15px" fontWeight="bold" color="#1C2833"
                          textAlign={c.type === "text" || c.type === "date" ? "left" : "right"}>
                          {ci === 0 ? "TOTAL" : report.totals?.[c.key] !== undefined ? formatCell(c, report.totals[c.key]) : ""}
                        </Table.Cell>
                      ))}
                    </Table.Row>
                  )}
                </Table.Body>
              </Table.Root>
            </Box>
          )}
        </Box>
      )}
    </Flex>
  )
}

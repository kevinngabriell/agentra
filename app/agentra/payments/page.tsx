"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Badge, Box, Button, Flex, Skeleton, Table, Text } from "@chakra-ui/react"
import { LuClock, LuTriangleAlert, LuWallet } from "react-icons/lu"
import { FaWhatsapp } from "react-icons/fa"
import { errorInfo } from "@/lib/api/client"
import { CardTable } from "@/components/ui/card-table"
import type { FormError } from "@/components/ui/form-dialog"
import { ErrorAlert } from "@/components/ui/error-alert"
import {
    PAYMENT_URGENCY_COLORS, PAYMENT_URGENCY_LABELS, getOverduePremiums,
    type OverdueScope, type OverduePremium, type OverduePremiumSummary,
} from "@/lib/api/payments"
import { paymentReminderText } from "@/components/payments"
import { fmtIDR, whatsappUrl, fmtDateID } from "@/lib/format"

const SCOPES: { value: OverdueScope; label: string }[] = [
    { value: "attention", label: "Perlu Perhatian" },
    { value: "overdue", label: "Lewat Jatuh Tempo" },
    { value: "due_soon", label: "Segera Jatuh Tempo" },
    { value: "all", label: "Semua Belum Dibayar" },
]

function StatCard({ icon, label, value, sub, tone }: { icon: React.ReactNode; label: string; value: string | null; sub?: string; tone: { bg: string; color: string } }) {
    return (
        <Flex flex="1" minW="200px" bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="12px" p="16px" gap="12px" align="center">
            <Box p="10px" borderRadius="10px" bg={tone.bg} color={tone.color}>{icon}</Box>
            <Flex flexDir="column" flex="1" minW="0">
                <Text color="#64748B" fontSize="13px">{label}</Text>
                {value === null ? <Skeleton h="24px" w="80px" mt="2px" /> : <Text color="#1C2833" fontSize="20px" fontWeight="bold" lineHeight="1.2">{value}</Text>}
                {sub && <Text color="#64748B" fontSize="13px">{sub}</Text>}
            </Flex>
        </Flex>
    )
}

export default function PaymentsPage() {
    const [scope, setScope] = useState<OverdueScope>("attention")
    const [page, setPage] = useState(1)
    const [result, setResult] = useState<{ id: string; rows: OverduePremium[]; summary: OverduePremiumSummary; totalPages: number; error: FormError | null } | null>(null)
    const requestId = `${scope}:${page}`

    useEffect(() => {
        let cancelled = false
        getOverduePremiums(scope, page)
            .then((r) => { if (!cancelled) setResult({ id: `${scope}:${page}`, rows: r.data, summary: r.summary, totalPages: r.pagination?.total_pages ?? 0, error: null }) })
            .catch((err: unknown) => {
                if (!cancelled) setResult({ id: `${scope}:${page}`, totalPages: 0, rows: [], summary: { overdue_count: 0, overdue_amount: 0, due_soon_count: 0, due_soon_amount: 0, cancellation_risk_count: 0 }, error: errorInfo(err, "Data tagihan premi belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") })
            })
        return () => { cancelled = true }
    }, [scope, page])

    const loading = result?.id !== requestId
    const rows = loading ? [] : result?.rows ?? []
    const summary = result?.summary
    const error = loading ? null : result?.error ?? null

    return (
        <Box bg="#F4F6F9">

            <Box ml={{ base: 0, lg: "250px" }} pt={{ base: "56px", lg: 0 }} pb={{ base: "150px", lg: "96px" }}>

                <Flex px={{ base: 4, md: 6 }} py={{ base: 4, md: 6 }} gap="20px" flexDir="column">
                    <Box>
                        <Text color="#1C2833" fontSize="20px" fontWeight="bold">Tagihan Premi</Text>
                        <Text color="#64748B" fontSize="14px">Premi yang belum dibayar customer, diurutkan dari jatuh tempo terdekat.</Text>
                    </Box>

                    <Flex gap="12px" flexWrap="wrap">
                        <StatCard icon={<LuWallet size={20} />} label="Lewat jatuh tempo" tone={{ bg: "#FEE2E2", color: "#DC2626" }}
                            value={summary ? String(summary.overdue_count) : null} sub={summary ? fmtIDR(summary.overdue_amount) : undefined} />
                        <StatCard icon={<LuTriangleAlert size={20} />} label="Berisiko dibatalkan" tone={{ bg: "#FEE2E2", color: "#DC2626" }}
                            value={summary ? String(summary.cancellation_risk_count) : null} sub="Terlambat lebih dari 14 hari" />
                        <StatCard icon={<LuClock size={20} />} label="Jatuh tempo ≤ 7 hari" tone={{ bg: "#FEF3C7", color: "#B45309" }}
                            value={summary ? String(summary.due_soon_count) : null} sub={summary ? fmtIDR(summary.due_soon_amount) : undefined} />
                    </Flex>

                    <Flex gap="8px" flexWrap="wrap">
                        {SCOPES.map((s) => (
                            <Button key={s.value} size="sm" fontSize="14px" variant={scope === s.value ? "solid" : "outline"}
                                bg={scope === s.value ? "#0D1B3E" : undefined} color={scope === s.value ? "white" : "#374151"} onClick={() => { setScope(s.value); setPage(1) }}>
                                {s.label}
                            </Button>
                        ))}
                    </Flex>

                    <Box bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="12px" overflowX="auto">
                        {error && <Box p="20px"><ErrorAlert status="error" message={error.message} requestId={error.requestId} /></Box>}
                        {!error && loading && <Flex flexDir="column" gap="8px" p="20px">{[1, 2, 3].map((i) => <Skeleton key={i} h="40px" />)}</Flex>}
                        {!error && !loading && rows.length === 0 && <Text p="20px" fontSize="14px" color="#64748B">Tidak ada premi yang perlu ditagih.</Text>}
                        {!error && !loading && rows.length > 0 && (
                            <CardTable below={900}><Table.Root size="sm">
                                <Table.Header>
                                    <Table.Row>
                                        {["Polis", "Nasabah", "Jatuh Tempo", "Jumlah", "Status", ""].map((h) => (
                                            <Table.ColumnHeader key={h} color="#64748B" fontSize="13px" px="16px" py="10px">{h}</Table.ColumnHeader>
                                        ))}
                                    </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                    {rows.map((r) => {
                                        const wa = r.whatsapp ? whatsappUrl(r.whatsapp) : null
                                        const tone = PAYMENT_URGENCY_COLORS[r.urgency]
                                        return (
                                            <Table.Row key={`${r.kind ?? "policy"}-${r.reference_id ?? r.policy_id}`}>
                                                <Table.Cell px="16px" py="10px">
                                                    <Link href={`/agentra/policies/${encodeURIComponent(r.policy_id)}#pembayaran`}>
                                                        <Text color="#1D4ED8" fontSize="14px" fontWeight="semibold">{r.policy_number}</Text>
                                                    </Link>
                                                    <Text color="#64748B" fontSize="13px">{r.insurer_short_name ?? "-"}</Text>
                                                </Table.Cell>
                                                <Table.Cell data-label="Nasabah" px="16px" fontSize="14px">{r.customer_name}</Table.Cell>
                                                <Table.Cell data-label="Jatuh Tempo" px="16px" fontSize="14px">
                                                    {fmtDateID(r.due_date)}
                                                    <Text color="#64748B" fontSize="13px">{r.days_until_due >= 0 ? `${r.days_until_due} hari lagi` : `Terlambat ${Math.abs(r.days_until_due)} hari`}</Text>
                                                </Table.Cell>
                                                <Table.Cell data-label="Jumlah" px="16px" fontSize="14px" fontWeight="medium">
                                                    {fmtIDR(r.amount_due)}
                                                    {r.is_installment && <Text color="#64748B" fontSize="13px" fontWeight="normal">cicilan</Text>}
                                                    {r.kind === "endorsement" && <Text color="#B45309" fontSize="13px" fontWeight="normal">nota endosemen {r.note_number ?? ""}</Text>}
                                                    {r.kind === "year" && <Text color="#6D28D9" fontSize="13px" fontWeight="normal">premi {r.note_number?.toLowerCase()}</Text>}
                                                </Table.Cell>
                                                <Table.Cell data-label="Status" px="16px">
                                                    <Badge bg={tone.bg} color={tone.color} px="10px" py="2px" borderRadius="full" fontSize="13px">{PAYMENT_URGENCY_LABELS[r.urgency]}</Badge>
                                                </Table.Cell>
                                                <Table.Cell px="16px">
                                                    <Flex gap="6px" flexWrap="wrap">
                                                    {r.urgency === "cancellation_risk" && (r.kind ?? "policy") === "policy" && (
                                                        <Button asChild size="xs" variant="outline" fontSize="13px" color="#DC2626" borderColor="#FECACA">
                                                            <Link href={`/agentra/policies/${encodeURIComponent(r.policy_id)}#nota`}>Batalkan polis</Link>
                                                        </Button>
                                                    )}
                                                    {wa && (
                                                        <Button asChild size="xs" variant="outline" fontSize="13px" gap="4px">
                                                            <a target="_blank" rel="noopener noreferrer"
                                                                href={`${wa}?text=${encodeURIComponent(paymentReminderText({ customerName: r.customer_name, policyNumber: r.policy_number, amount: r.amount_due, dueDate: r.due_date }))}`}>
                                                                <FaWhatsapp color="#25D366" size={13} /> Ingatkan
                                                            </a>
                                                        </Button>
                                                    )}
                                                    </Flex>
                                                </Table.Cell>
                                            </Table.Row>
                                        )
                                    })}
                                </Table.Body>
                            </Table.Root></CardTable>
                        )}
                    </Box>

                    {!error && !loading && (result?.totalPages ?? 0) > 1 && (
                        <Flex gap="10px" align="center" justify="flex-end">
                            <Button size="sm" variant="outline" fontSize="14px" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</Button>
                            <Text color="#64748B" fontSize="14px">Halaman {page} dari {result?.totalPages}</Text>
                            <Button size="sm" variant="outline" fontSize="14px" disabled={page >= (result?.totalPages ?? 1)} onClick={() => setPage(page + 1)}>Berikutnya</Button>
                        </Flex>
                    )}
                </Flex>
            </Box>

        </Box>
    )
}

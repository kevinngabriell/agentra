"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { Badge, Box, Button, Flex, Skeleton, Text } from "@chakra-ui/react"
import { LuReceipt } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import type { FormError } from "@/components/ui/form-dialog"
import { ErrorAlert } from "@/components/ui/error-alert"
import { fmtIDR, fmtDateID } from "@/lib/format"
import {
    ENDORSEMENT_COMMISSION_LABELS, ENDORSEMENT_TYPE_LABELS, getCompanyEndorsements, updateEndorsement,
    type CompanyEndorsementsResponse, type PolicyEndorsement,
} from "@/lib/api/endorsements"

const signed = (n: number) => (n < 0 ? `− ${fmtIDR(-n)}` : fmtIDR(n))
/**
 * Commissions page: commission on endorsement notes, kept apart from the policy commission records.
 * Additional premium earns more commission (to collect); returned premium claws commission back.
 */
export function EndorsementCommissions({ insurerId }: { insurerId?: string }) {
    const [status, setStatus] = useState<"commission_pending" | "all">("commission_pending")
    const [data, setData] = useState<CompanyEndorsementsResponse | null>(null)
    const [error, setError] = useState<FormError | null>(null)
    const [busy, setBusy] = useState<string | null>(null)

    const load = useCallback(() => {
        getCompanyEndorsements({ status, insurer_id: insurerId || undefined })
            .then(setData).catch((err) => setError(errorInfo(err, "Komisi endosemen belum bisa dimuat.")))
    }, [status, insurerId])
    useEffect(() => { load() }, [load])

    async function settle(r: PolicyEndorsement) {
        setBusy(r.endorsement_id)
        try { await updateEndorsement(r.policy_id, r.endorsement_id, { commission_status: r.commission_delta < 0 ? "clawed_back" : "received" }); load() }
        catch (err) { setError(errorInfo(err, "Gagal menyimpan")) } finally { setBusy(null) }
    }

    const rows = (data?.items ?? []).filter((r) => r.commission_delta !== 0)
    const toCollect = rows.filter((r) => r.commission_status === "pending" && r.commission_delta > 0).reduce((s, r) => s + r.commission_delta, 0)
    const toReturn = rows.filter((r) => r.commission_status === "pending" && r.commission_delta < 0).reduce((s, r) => s - r.commission_delta, 0)

    return (
        <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px">
            <Flex justify="space-between" align="center" mb="10px" gap="8px" flexWrap="wrap">
                <Flex align="center" gap="8px"><LuReceipt size={16} color="#0D1B3E" /><Text fontSize="15px" fontWeight="semibold" color="#1C2833">Komisi Endosemen & Pembatalan</Text></Flex>
                <Flex gap="6px">
                    {(["commission_pending", "all"] as const).map((s) => (
                        <Button key={s} size="xs" fontSize="13px" variant={status === s ? "solid" : "outline"} bg={status === s ? "#0D1B3E" : undefined} color={status === s ? "white" : undefined}
                            onClick={() => setStatus(s)}>{s === "all" ? "Semua" : "Belum selesai"}</Button>
                    ))}
                </Flex>
            </Flex>
            <Text fontSize="13px" color="#64748B" mb="8px">
                Tambahan komisi dari premi endosemen {fmtIDR(toCollect)} · komisi yang akan ditarik penanggung (pembatalan / pengurangan) {fmtIDR(toReturn)}
            </Text>
            {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
            {!data ? <Skeleton h="60px" /> : rows.length === 0 ? <Text fontSize="13px" color="#64748B">Tidak ada komisi endosemen.</Text> : rows.map((r) => (
                <Flex key={r.endorsement_id} justify="space-between" align="center" gap="10px" py="7px" borderTop="1px solid #F1F5F9" fontSize="13px" flexWrap="wrap">
                    <Box minW="0">
                        <Text color="#1C2833">
                            <Link href={`/agentra/policies/${encodeURIComponent(r.policy_id)}#nota`} style={{ color: "#1D4ED8", fontWeight: 600 }}>{r.policy_number}</Link>
                            {" · "}{r.customer_name} · {r.insurer_short_name ?? "-"}
                        </Text>
                        <Text color="#64748B">{r.note_number ?? "—"} · {ENDORSEMENT_TYPE_LABELS[r.endorsement_type]} · {fmtDateID(r.effective_date)}</Text>
                    </Box>
                    <Flex align="center" gap="8px">
                        <Text fontWeight="semibold" color={r.commission_delta < 0 ? "#B91C1C" : "#15803D"}>{signed(r.commission_delta)}</Text>
                        {r.commission_status === "pending"
                            ? <Button size="2xs" variant="outline" fontSize="13px" loading={busy === r.endorsement_id} onClick={() => settle(r)}>{r.commission_delta < 0 ? "Sudah ditarik" : "Sudah diterima"}</Button>
                            : <Badge fontSize="13px" bg="#F1F5F9" color="#475569">{ENDORSEMENT_COMMISSION_LABELS[r.commission_status]}</Badge>}
                    </Flex>
                </Flex>
            ))}
        </Box>
    )
}

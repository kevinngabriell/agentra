"use client"

import { use, useEffect, useState } from "react"
import { Box, Button, Flex, Skeleton, Text } from "@chakra-ui/react"
import { LuPrinter } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import { getPolicyDetail, type ApiPolicyDetail } from "@/lib/api/policies"
import { getAgencyProfile, type AgencyProfile } from "@/lib/api/user"
import { getPolicyPayments, type PolicyPayments } from "@/lib/api/payments"
import { ENDORSEMENT_TYPE_LABELS, getPolicyEndorsements, type PolicyEndorsement } from "@/lib/api/endorsements"
import { fmtIDR, fmtNumberID, fmtDateLongID } from "@/lib/format"
import { useProductOptions } from "@/lib/hooks/useProductOptions"

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
    return (
        <Flex justify="space-between" py="6px" borderBottom="1px solid" borderColor="#E2E8F0" fontWeight={bold ? "bold" : "normal"}>
            <Text fontSize="15px">{label}</Text>
            <Text fontSize="15px">{value}</Text>
        </Flex>
    )
}

function AgencyHeader({ agency: a }: { agency: AgencyProfile }) {
    const contact = [a.phone, a.email].filter(Boolean).join(" · ")
    if (!a.agency_name && !a.address && !contact) return null
    return (
        <Box mb="20px" pb="16px" borderBottom="2px solid" borderColor="#0D1B3E">
            {a.agency_name && <Text fontSize="17px" fontWeight="bold">{a.agency_name}</Text>}
            {a.address && <Text fontSize="13px" color="#64748B">{a.address}</Text>}
            {contact && <Text fontSize="13px" color="#64748B">{contact}</Text>}
        </Box>
    )
}

/** Where to pay. Without an account on file, a screen-only hint says where to add one. */
function BankAccount({ agency: a }: { agency: AgencyProfile }) {
    if (!a.bank_name || !a.bank_account_number) {
        return (
            <Text mt="20px" fontSize="13px" color="#B45309" className="no-print">
                Rekening pembayaran belum diisi, jadi tidak ikut tercetak. Isi di Pengaturan → Agensi &amp; Rekening.
            </Text>
        )
    }
    return (
        <Box mt="20px" p="12px" border="1px solid" borderColor="#E2E8F0" borderRadius="8px">
            <Text fontSize="13px" color="#64748B">Transfer ke rekening</Text>
            <Text fontSize="15px" fontWeight="semibold">{a.bank_name} · {a.bank_account_number}</Text>
            {a.bank_account_name && <Text fontSize="14px">a.n. {a.bank_account_name}</Text>}
        </Box>
    )
}

/** Printable debit note / invoice for a policy. "Cetak / Simpan PDF" opens the browser print dialog. */
export default function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params)
    const productCatalog = useProductOptions()
    const [state, setState] = useState<{ policy: ApiPolicyDetail; payments: PolicyPayments; note: PolicyEndorsement | null; agency: AgencyProfile } | null>(null)
    const [error, setError] = useState<FormError | null>(null)

    useEffect(() => {
        // ?note=<endorsement_id> prints that endorsement's debit / credit note instead of the policy's.
        const noteId = new URLSearchParams(window.location.search).get("note")
        Promise.all([getPolicyDetail(id), getPolicyPayments(id), noteId ? getPolicyEndorsements(id) : Promise.resolve(null), getAgencyProfile()])
            .then(([policy, payments, ends, agency]) => {
                const note = ends?.items.find((e) => e.endorsement_id === noteId) ?? null
                // A ?note= that cannot be found must not silently print the policy's own note instead (FF-10).
                if (noteId && !note) { setError({ message: "Nota tidak ditemukan. Buka lagi dari daftar tagihan polis." }); return }
                setState({ policy, payments, note, agency })
            })
            .catch((err: unknown) => setError(errorInfo(err, "Invoice belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")))
    }, [id])

    if (error) return <ErrorAlert status="error" message={error.message} requestId={error.requestId} />
    if (!state) return <Box p="24px"><Skeleton h="400px" maxW="720px" mx="auto" /></Box>

    const { policy: p, payments, note, agency } = state
    if (note) return <EndorsementNote policy={p} note={note} agency={agency} productName={productCatalog.label(p.product_type)} />
    // The API answers numbers as strings: convert before adding (string "+" would concatenate).
    // This is the ORIGINAL debit note: endorsements are billed on their own notes.
    const premium = Number(p.issued_premium_amount ?? p.premium_amount) || 0
    const materai = Number(p.materai_amount ?? 0) || 0
    const biayaPolis = Number(p.biaya_polis ?? 0) || 0
    const gross = premium + materai + biayaPolis
    const total = payments.expected_amount
    const discount = gross - total
    const insuredName = p.qq_name || p.insured_name || p.customer_name
    const endorsementCount = p.billing?.endorsement_count ?? 0

    return (
        <Box bg="#F1F5F9" minH="100vh" py="24px" px="16px" css={{ "@media print": { background: "white", padding: 0 } }}>
            <Flex maxW="720px" mx="auto" mb="12px" justify="flex-end" css={{ "@media print": { display: "none" } }}>
                <Button size="sm" bg="#0D1B3E" color="white" gap="6px" onClick={() => window.print()}><LuPrinter size={14} /> Cetak / Simpan PDF</Button>
            </Flex>
            <Box maxW="720px" mx="auto" bg="white" p={{ base: "20px", md: "40px" }} borderRadius="8px" border="1px solid" borderColor="#E2E8F0" color="#1C2833">
                <AgencyHeader agency={agency} />
                <Flex justify="space-between" align="flex-start" mb="24px" gap="12px" flexWrap="wrap">
                    <Box>
                        <Text fontSize="20px" fontWeight="bold">DEBIT NOTE</Text>
                        {payments.debit_note_number && <Text fontSize="15px" fontWeight="semibold">No. {payments.debit_note_number}</Text>}
                        <Text fontSize="14px" color="#64748B">Polis {p.policy_number}</Text>
                    </Box>
                    <Box textAlign="right">
                        <Text fontSize="14px" color="#64748B">Tanggal terbit</Text>
                        <Text fontSize="15px" fontWeight="semibold">{p.created_at ? fmtDateLongID(p.created_at) : "—"}</Text>
                        <Text fontSize="14px" color="#64748B" mt="6px">Jatuh tempo</Text>
                        <Text fontSize="15px" fontWeight="semibold">{fmtDateLongID(payments.effective_due_date)}</Text>
                    </Box>
                </Flex>

                <Box mb="20px">
                    <Text fontSize="13px" color="#64748B">Kepada</Text>
                    <Text fontSize="15px" fontWeight="semibold">{p.customer_name}</Text>
                    {insuredName !== p.customer_name && <Text fontSize="14px">Tertanggung: {insuredName}</Text>}
                </Box>

                <Box mb="20px" fontSize="14px">
                    <Text><b>Penanggung:</b> {p.insurer_name}</Text>
                    <Text><b>Produk:</b> {productCatalog.label(p.product_type)}{p.object_insured ? ` · ${p.object_insured}` : ""}</Text>
                    <Text><b>Periode:</b> {fmtDateLongID(p.coverage_start)} – {fmtDateLongID(p.coverage_end)}</Text>
                    <Text><b>Nilai pertanggungan:</b> {fmtIDR(Number(p.sum_insured))}{p.currency && p.currency !== "IDR" && p.sum_insured_fc ? ` (${p.currency} ${fmtNumberID(Number(p.sum_insured_fc))})` : ""}</Text>
                </Box>

                <Row label="Premi" value={fmtIDR(premium)} />
                {materai > 0 && <Row label="Biaya materai" value={fmtIDR(materai)} />}
                {biayaPolis > 0 && <Row label="Biaya polis" value={fmtIDR(biayaPolis)} />}
                {discount > 0 && <Row label="Potongan" value={`- ${fmtIDR(discount)}`} />}
                <Row label="Total yang harus dibayar" value={fmtIDR(total)} bold />

                {payments.installments.length > 0 && (
                    <Box mt="20px">
                        <Text fontSize="14px" fontWeight="semibold" mb="4px">Jadwal cicilan</Text>
                        {payments.installments.map((i) => (
                            <Row key={i.installment_id} label={`Cicilan ${i.seq} · ${fmtDateLongID(i.due_date)}${i.is_paid ? " (lunas)" : ""}`} value={fmtIDR(i.amount)} />
                        ))}
                    </Box>
                )}

                {endorsementCount > 0 && (
                    <Text mt="16px" fontSize="13px" color="#64748B">
                        Polis ini memiliki {endorsementCount} nota endosemen yang ditagih terpisah (lihat panel Nota &amp; Endosemen).
                    </Text>
                )}

                <BankAccount agency={agency} />

                <Text mt="24px" fontSize="13px" color="#64748B">
                    Mohon lakukan pembayaran sebelum tanggal jatuh tempo dan sertakan nomor polis pada berita transfer.
                </Text>
            </Box>
        </Box>
    )
}

/** Printable endorsement debit note (additional premium) or credit note (refund). */
function EndorsementNote({ policy: p, note: n, agency, productName }: { policy: ApiPolicyDetail; note: PolicyEndorsement; agency: AgencyProfile; productName: string }) {
    const credit = n.note_type === "credit"
    const abs = (v: number) => Math.abs(v)
    return (
        <Box bg="#F1F5F9" minH="100vh" py="24px" px="16px" css={{ "@media print": { background: "white", padding: 0 } }}>
            <Flex maxW="720px" mx="auto" mb="12px" justify="flex-end" css={{ "@media print": { display: "none" } }}>
                <Button size="sm" bg="#0D1B3E" color="white" gap="6px" onClick={() => window.print()}><LuPrinter size={14} /> Cetak / Simpan PDF</Button>
            </Flex>
            <Box maxW="720px" mx="auto" bg="white" p={{ base: "20px", md: "40px" }} borderRadius="8px" border="1px solid" borderColor="#E2E8F0" color="#1C2833">
                <AgencyHeader agency={agency} />
                <Flex justify="space-between" align="flex-start" mb="24px" gap="12px" flexWrap="wrap">
                    <Box>
                        <Text fontSize="20px" fontWeight="bold">{credit ? "CREDIT NOTE" : "DEBIT NOTE"}</Text>
                        <Text fontSize="15px" fontWeight="semibold">No. {n.note_number ?? "—"}</Text>
                        <Text fontSize="14px" color="#64748B">Polis {p.policy_number}{n.endorsement_number ? ` · Endosemen ${n.endorsement_number}` : ""}</Text>
                    </Box>
                    <Box textAlign="right">
                        <Text fontSize="14px" color="#64748B">Berlaku efektif</Text>
                        <Text fontSize="15px" fontWeight="semibold">{fmtDateLongID(n.effective_date)}</Text>
                        {n.due_date && (
                            <>
                                <Text fontSize="14px" color="#64748B" mt="6px">{credit ? "Dikembalikan paling lambat" : "Jatuh tempo"}</Text>
                                <Text fontSize="15px" fontWeight="semibold">{fmtDateLongID(n.due_date)}</Text>
                            </>
                        )}
                    </Box>
                </Flex>
                <Box mb="20px">
                    <Text fontSize="13px" color="#64748B">Kepada</Text>
                    <Text fontSize="15px" fontWeight="semibold">{p.customer_name}</Text>
                    {p.qq_name && p.qq_name !== p.customer_name && <Text fontSize="14px">Tertanggung: {p.qq_name}</Text>}
                </Box>
                <Box mb="20px" fontSize="14px">
                    <Text><b>Penanggung:</b> {p.insurer_name}</Text>
                    <Text><b>Produk:</b> {productName}</Text>
                    <Text><b>Endosemen:</b> {ENDORSEMENT_TYPE_LABELS[n.endorsement_type]}{n.description ? ` — ${n.description}` : ""}</Text>
                    <Text><b>Periode polis:</b> {fmtDateLongID(p.coverage_start)} – {fmtDateLongID(p.coverage_end)}</Text>
                </Box>
                <Row label={credit ? "Pengembalian premi" : "Premi tambahan"} value={fmtIDR(abs(n.premium_delta))} />
                {n.materai_amount > 0 && <Row label="Biaya materai" value={fmtIDR(n.materai_amount)} />}
                {n.biaya_polis > 0 && <Row label="Biaya endosemen" value={fmtIDR(n.biaya_polis)} />}
                <Row label={credit ? "Total dikembalikan ke nasabah" : "Total yang harus dibayar"} value={fmtIDR(abs(n.gross_amount))} bold />
                {!credit && <BankAccount agency={agency} />}
                <Text mt="24px" fontSize="13px" color="#64748B">
                    {credit ? "Pengembalian dihitung dari sisa periode pertanggungan sesuai ketentuan polis." : "Mohon lakukan pembayaran sebelum jatuh tempo dan sertakan nomor nota pada berita transfer."}
                </Text>
            </Box>
        </Box>
    )
}


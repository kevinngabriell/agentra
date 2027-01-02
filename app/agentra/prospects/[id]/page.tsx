"use client"

import { use, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Box, Button, Flex, Grid, Skeleton, Text } from "@chakra-ui/react"
import { LuArrowLeft, LuFileText, LuPencil, LuPlus, LuTrash2, LuUserCheck } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import {
    LOST_REASON_LABELS, PROSPECT_SOURCE_LABELS, PROSPECT_STAGE_LABELS, PROSPECT_TYPE_LABELS, changeProspectStage, deleteProspect, getProspect,
    type ApiProspect, type ProspectStage,
} from "@/lib/api/prospects"
import { getQuotes, type ApiQuote } from "@/lib/api/quotes"
import { fmtIDR, whatsappUrl } from "@/lib/format"
import { SearchSelect } from "@/components/ui/search-select"
import {
    ConvertDialog, LostDialog, ProspectDialog, QuoteDialog, QuoteStatusBadge, StageBadge, fmtDate,
} from "@/components/sales"
import { useConfirm } from "@/components/ui/confirm-dialog"
import { useProductOptions } from "@/lib/hooks/useProductOptions"

const CARD = { bg: "white", borderRadius: "12px", border: "1px solid", borderColor: "#E2E8F0" } as const

/** One labelled fact. Empty values show "—" so every row keeps the same shape. */
function Row({ label, value }: { label: string; value: string | null | undefined }) {
    return (
        <Flex justify="space-between" gap="16px" py="8px" borderBottom="1px solid" borderColor="#F1F5F9" fontSize="15px">
            <Text color="#64748B" flexShrink={0}>{label}</Text>
            <Box color="#1C2833" textAlign="right" minW="0" wordBreak="break-word">{value || "—"}</Box>
        </Flex>
    )
}

/** A titled card that groups related rows. */
function Section({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <Box {...CARD} p="20px">
            <Text color="#1C2833" fontSize="15px" fontWeight="semibold" mb="4px">{title}</Text>
            <Flex flexDir="column">{children}</Flex>
        </Box>
    )
}

type MovableStage = Exclude<ProspectStage, "won" | "lost">
const MOVABLE_STAGES: MovableStage[] = ["new", "contacted", "quoted", "negotiating"]

export default function ProspectDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const productCatalog = useProductOptions()
    const { confirm, dialog: confirmDialog } = useConfirm()
    const { id } = use(params)
    const router = useRouter()
    const [prospect, setProspect] = useState<ApiProspect | null>(null)
    const [quotes, setQuotes] = useState<ApiQuote[]>([])
    const [error, setError] = useState<FormError | null>(null)
    const [dialog, setDialog] = useState<"edit" | "quote" | "lost" | "convert" | null>(null)
    const [busy, setBusy] = useState(false)

    useEffect(() => {
        let cancelled = false
        Promise.all([getProspect(id), getQuotes({ prospect_id: id, limit: 50 })])
            .then(([p, q]) => {
                if (cancelled) return
                setProspect(p)
                setQuotes(q.data ?? [])
            })
            .catch((err: unknown) => { if (!cancelled) setError(errorInfo(err, "Data prospek belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")) })
        return () => { cancelled = true }
    }, [id, router])

    async function moveTo(stage: MovableStage) {
        if (!prospect || stage === prospect.stage) return
        setBusy(true)
        try { setProspect(await changeProspectStage(id, { stage })) }
        catch (err) { setError(errorInfo(err, "Gagal mengubah tahap")) }
        finally { setBusy(false) }
    }

    async function remove() {
        if (!prospect) return
        if (!(await confirm({ title: `Hapus prospek ${prospect.name}?`, confirmLabel: "Hapus", message: "Prospek ini dihapus beserta semua penawarannya.", danger: true }))) return
        try { await deleteProspect(id); router.replace("/agentra/prospects") }
        catch (err) { setError(errorInfo(err, "Gagal menghapus")) }
    }

    const closed = prospect?.stage === "won" || prospect?.stage === "lost"
    const wa = prospect?.whatsapp ? whatsappUrl(prospect.whatsapp) : null

    return (
        <Box bg="#F4F6F9">
            {confirmDialog}

            <Box ml={{ base: 0, lg: "250px" }} pt={{ base: "56px", lg: 0 }} pb={{ base: "150px", lg: "96px" }}>
                <Flex px={{ base: 4, md: 6 }} py={{ base: 4, md: 6 }} gap="20px" flexDir="column" maxW="1200px">

                    <Link href="/agentra/prospects" style={{ display: "inline-flex", alignItems: "center", gap: "6px", color: "#64748B", fontSize: "15px", width: "fit-content" }}>
                        <LuArrowLeft size={14} /> Semua prospek
                    </Link>

                    {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
                    {!prospect && !error && (
                        <Flex flexDir="column" gap="12px">
                            <Skeleton h="64px" borderRadius="12px" />
                            <Skeleton h="220px" borderRadius="12px" />
                        </Flex>
                    )}

                    {prospect && (
                        <>
                            {/* Header: who this is, their stage, and what can be done next. */}
                            <Flex justify="space-between" align="flex-start" gap="12px" flexWrap="wrap">
                                <Flex flexDir="column" gap="6px">
                                    <Flex align="center" gap="10px" flexWrap="wrap">
                                        <Text color="#1C2833" fontSize="22px" fontWeight="bold">{prospect.name}</Text>
                                        <StageBadge stage={prospect.stage} />
                                    </Flex>
                                    <Text color="#5D6D7E" fontSize="15px">
                                        {PROSPECT_TYPE_LABELS[prospect.prospect_type]} · Sumber {PROSPECT_SOURCE_LABELS[prospect.source]}
                                    </Text>
                                </Flex>
                                <Flex gap="8px" flexWrap="wrap" align="center">
                                    {wa && <Button asChild size="sm" variant="outline" fontSize="15px"><a href={wa} target="_blank" rel="noopener noreferrer">WhatsApp</a></Button>}
                                    {!closed && <Button size="sm" variant="outline" fontSize="15px" gap="6px" onClick={() => setDialog("edit")}><LuPencil size={13} /> Ubah</Button>}
                                    {prospect.customer_id
                                        ? <Button size="sm" bg="#0D1B3E" color="white" fontSize="15px" gap="6px" _hover={{ bg: "#1A2F5C" }} onClick={() => router.push(`/agentra/customer/detail?id=${encodeURIComponent(prospect.customer_id!)}`)}><LuUserCheck size={13} /> Lihat Nasabah</Button>
                                        : !closed && <Button size="sm" bg="#16A34A" color="white" fontSize="15px" gap="6px" _hover={{ bg: "#15803D" }} onClick={() => setDialog("convert")}><LuUserCheck size={13} /> Jadikan Nasabah</Button>}
                                    {!closed && <Button size="sm" variant="outline" color="#DC2626" borderColor="#FCA5A5" fontSize="15px" onClick={() => setDialog("lost")}>Tandai Batal</Button>}
                                    {!prospect.customer_id && <Button size="sm" variant="ghost" color="#DC2626" aria-label="Hapus prospek" onClick={remove}><LuTrash2 size={14} /></Button>}
                                </Flex>
                            </Flex>

                            {/* Status notices: lost reason, or the stage selector for open prospects. */}
                            {prospect.stage === "lost" && (
                                <Box bg="#FEF2F2" borderRadius="12px" border="1px solid" borderColor="#FECACA" p="16px">
                                    <Text color="#DC2626" fontSize="15px" fontWeight="semibold">Dibatalkan: {prospect.lost_reason ? LOST_REASON_LABELS[prospect.lost_reason] : "—"}</Text>
                                    {prospect.lost_note && <Text color="#7F1D1D" fontSize="14px" mt="4px">{prospect.lost_note}</Text>}
                                </Box>
                            )}

                            {/* Guide the agent to the next step: a quote comes before converting to a customer. */}
                            {!closed && quotes.length === 0 && (
                                <Box bg="#EFF6FF" borderRadius="12px" border="1px solid" borderColor="#BFDBFE" p="20px">
                                    <Flex justify="space-between" align="center" gap="16px" flexWrap="wrap">
                                        <Flex flexDir="column" gap="4px" minW="0">
                                            <Text color="#1D4ED8" fontSize="13px" fontWeight="semibold">LANGKAH BERIKUTNYA</Text>
                                            <Text color="#1C2833" fontSize="16px" fontWeight="semibold">Buat penawaran untuk {prospect.name}</Text>
                                            <Text color="#475569" fontSize="14px">Bandingkan beberapa asuransi dalam satu penawaran, lalu kirim ke calon nasabah. Setelah disetujui, jadikan nasabah.</Text>
                                        </Flex>
                                        <Button size="md" bg="#0D1B3E" color="white" fontSize="15px" gap="6px" _hover={{ bg: "#1A2F5C" }} onClick={() => setDialog("quote")}>
                                            <LuPlus size={14} /> Buat Penawaran
                                        </Button>
                                    </Flex>
                                    <Flex gap="8px" flexWrap="wrap" align="center" mt="16px">
                                        {["Buat penawaran", "Kirim ke calon nasabah", "Jadikan nasabah"].map((step, i) => (
                                            <Flex key={step} align="center" gap="8px">
                                                <Flex w="24px" h="24px" borderRadius="full" align="center" justify="center" fontSize="12px" fontWeight="bold"
                                                    bg={i === 0 ? "#0D1B3E" : "white"} color={i === 0 ? "white" : "#64748B"} border="1px solid" borderColor={i === 0 ? "#0D1B3E" : "#CBD5E1"}>
                                                    {i + 1}
                                                </Flex>
                                                <Text color={i === 0 ? "#1C2833" : "#64748B"} fontSize="14px" fontWeight={i === 0 ? "semibold" : "normal"}>{step}</Text>
                                                {i < 2 && <Text color="#94A3B8" fontSize="14px">→</Text>}
                                            </Flex>
                                        ))}
                                    </Flex>
                                </Box>
                            )}

                            {!closed && (
                                <Box {...CARD} p="20px">
                                    <Flex justify="space-between" align="center" gap="16px" flexWrap="wrap">
                                        <Flex flexDir="column" gap="2px">
                                            <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Tahap prospek</Text>
                                            <Text color="#64748B" fontSize="14px">Perbarui tahap setiap kali ada kemajuan dengan calon nasabah ini.</Text>
                                        </Flex>
                                        <Box w={{ base: "100%", sm: "220px" }} opacity={busy ? 0.6 : 1}>
                                            <SearchSelect value={prospect.stage} onChange={(v) => moveTo(v as MovableStage)} ariaLabel="Ubah tahap"
                                                options={MOVABLE_STAGES.map(s => ({ value: s, label: PROSPECT_STAGE_LABELS[s] }))} />
                                        </Box>
                                    </Flex>
                                </Box>
                            )}

                            {/* Details, grouped so each card answers one question. */}
                            <Grid templateColumns={{ base: "1fr", lg: "repeat(2, 1fr)" }} gap="16px">
                                <Section title="Kontak">
                                    <Row label="Nama kontak" value={prospect.contact_name} />
                                    <Row label="WhatsApp" value={prospect.whatsapp} />
                                    <Row label="Telepon" value={prospect.phone} />
                                    <Row label="Email" value={prospect.email} />
                                    <Row label="Dirujuk oleh" value={prospect.referred_by_agent_name} />
                                    <Row label="Nasabah" value={prospect.customer_name} />
                                </Section>

                                <Section title="Minat & tindak lanjut">
                                    <Row label="Minat produk" value={prospect.product_interest ? productCatalog.label(prospect.product_interest) : null} />
                                    <Row label="Perkiraan premi" value={prospect.expected_premium ? fmtIDR(prospect.expected_premium) : null} />
                                    <Row label="Tindak lanjut" value={prospect.follow_up_date ? fmtDate(prospect.follow_up_date) : null} />
                                </Section>

                                <Section title="Asuransi saat ini">
                                    <Row label="Asuransi" value={prospect.competitor_insurer} />
                                    <Row label="No. polis" value={prospect.competitor_policy_number} />
                                    <Row label="Polis berakhir" value={prospect.competitor_expiry ? fmtDate(prospect.competitor_expiry) : null} />
                                    <Row label="Premi saat ini" value={prospect.competitor_premium ? fmtIDR(prospect.competitor_premium) : null} />
                                </Section>

                                <Section title="Catatan">
                                    {prospect.notes
                                        ? <Text color="#475569" fontSize="15px" whiteSpace="pre-wrap" py="8px">{prospect.notes}</Text>
                                        : <Text color="#94A3B8" fontSize="15px" py="8px">Belum ada catatan.</Text>}
                                </Section>
                            </Grid>

                            {/* Quotes made for this prospect. */}
                            <Box {...CARD} p="20px">
                                <Flex justify="space-between" align="center" gap="8px" mb="16px" flexWrap="wrap">
                                    <Flex align="center" gap="8px">
                                        <LuFileText size={16} color="#0D1B3E" />
                                        <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Penawaran ({quotes.length})</Text>
                                    </Flex>
                                    {!closed && <Button size="sm" bg="#0D1B3E" color="white" fontSize="15px" gap="6px" _hover={{ bg: "#1A2F5C" }} onClick={() => setDialog("quote")}><LuPlus size={13} /> Buat Penawaran</Button>}
                                </Flex>
                                {quotes.length === 0 ? (
                                    <Text color="#64748B" fontSize="15px">Belum ada penawaran. Buat penawaran pertama untuk membandingkan beberapa asuransi sebelum menjadikan nasabah.</Text>
                                ) : (
                                    <Flex flexDir="column" gap="8px">
                                        {quotes.map(q => (
                                            <Flex key={q.quote_id} as="button" textAlign="left" justify="space-between" align="center" gap="12px" p="12px 14px" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" cursor="pointer" _hover={{ bg: "#F8FAFC" }}
                                                onClick={() => router.push(`/agentra/quotes/${encodeURIComponent(q.quote_id)}`)}>
                                                <Flex flexDir="column" gap="2px" minW="0">
                                                    <Flex align="center" gap="8px" flexWrap="wrap">
                                                        <Text color="#1D4ED8" fontSize="15px" fontWeight="semibold">{q.quote_number}</Text>
                                                        <QuoteStatusBadge status={q.status} expired={q.is_expired} />
                                                    </Flex>
                                                    <Text color="#64748B" fontSize="14px">
                                                        {productCatalog.label(q.product_type)} · Nilai {fmtIDR(q.sum_insured)} · {q.option_count} asuransi
                                                        {q.lowest_premium !== null ? ` · mulai ${fmtIDR(q.lowest_premium)}` : ""}
                                                    </Text>
                                                </Flex>
                                                <Text color="#64748B" fontSize="14px" flexShrink={0}>{fmtDate(q.created_at)}</Text>
                                            </Flex>
                                        ))}
                                    </Flex>
                                )}
                            </Box>
                        </>
                    )}
                </Flex>
            </Box>

            {prospect && dialog === "edit" && <ProspectDialog type={prospect.prospect_type} editing={prospect} onClose={() => setDialog(null)} onSaved={(p) => { setProspect(p); setDialog(null) }} />}
            {prospect && dialog === "lost" && <LostDialog prospect={prospect} onClose={() => setDialog(null)} onSaved={(p) => { setProspect(p); setDialog(null) }} />}
            {prospect && dialog === "convert" && <ConvertDialog prospect={prospect} onClose={() => setDialog(null)} onConverted={(p) => { setProspect(p); setDialog(null) }} />}
            {prospect && dialog === "quote" && <QuoteDialog prospect={prospect} editing={null} onClose={() => setDialog(null)}
                onSaved={(q) => { setDialog(null); router.push(`/agentra/quotes/${encodeURIComponent(q.quote_id)}`) }} />}
        </Box>
    )
}

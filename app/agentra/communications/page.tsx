"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Badge, Box, Button, Field, Flex, Input, Skeleton, Tabs, Text, Textarea } from "@chakra-ui/react"
import { LuPencil, LuPlus, LuSend, LuTrash2 } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import type { FormError } from "@/components/ui/form-dialog"
import { ErrorAlert } from "@/components/ui/error-alert"
import {
    MESSAGE_TYPE_LABELS, TEMPLATE_TYPE_LABELS, deleteMessageTemplate, getBroadcasts, getMessageTemplates, previewBroadcast, sendBroadcast,
    type BroadcastFilters, type BroadcastPreview, type BroadcastRecord, type MessageTemplate, type MessageType,
} from "@/lib/api/communications"
import { getMasterProducts, type ApiMasterProduct } from "@/lib/api/master-products"
import { getInsurers, type ApiInsurer } from "@/lib/api/insurers"
import { SearchSelect } from "@/components/ui/search-select"
import { MessageLog } from "@/components/communications"
import { TemplateDialog } from "@/components/communications/TemplateDialog"
import { useConfirm } from "@/components/ui/confirm-dialog"
import { fmtDateID } from "@/lib/format"

const LABEL = { fontSize: "15px", color: "#5D6D7E", fontWeight: "medium" } as const
const TAB = { px: { base: "10px", sm: "18px" }, py: "8px", flexShrink: 0, borderRadius: "8px", fontSize: "15px", fontWeight: "medium", color: "#64748B", _selected: { bg: "white", color: "#0F172A", fontWeight: "bold", shadow: "sm" } } as const

function TemplatesTab() {
    const { confirm, dialog } = useConfirm()
    const [templates, setTemplates] = useState<MessageTemplate[] | null>(null)
    const [placeholders, setPlaceholders] = useState<string[]>([])
    const [error, setError] = useState<FormError | null>(null)
    const [editing, setEditing] = useState<MessageTemplate | "new" | null>(null)

    useEffect(() => {
        getMessageTemplates()
            .then((r) => { setTemplates(r.data); setPlaceholders(r.placeholders) })
            .catch((err) => setError(errorInfo(err, "Template belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")))
    }, [])

    async function remove(t: MessageTemplate) {
        if (!(await confirm({ title: `Hapus template "${t.name}"?`, message: "Template pesan ini dihapus dari daftar template. Pesan yang sudah terkirim tidak terpengaruh.", confirmLabel: "Hapus", danger: true }))) return
        try {
            await deleteMessageTemplate(t.template_id)
            setTemplates((list) => list?.filter((x) => x.template_id !== t.template_id) ?? null)
        } catch (err) {
            setError(errorInfo(err, "Gagal menghapus template"))
        }
    }

    function saved(t: MessageTemplate) {
        setTemplates((list) => {
            const rest = (list ?? []).filter((x) => x.template_id !== t.template_id)
            return [...rest, t].sort((a, b) => a.template_type.localeCompare(b.template_type) || a.name.localeCompare(b.name))
        })
        setEditing(null)
    }

    return (
        <Flex flexDir="column" gap="12px">
      {dialog}
            <Flex justify="space-between" align="center" gap="12px" flexWrap="wrap">
                <Text color="#64748B" fontSize="15px">Template untuk invoice, pengingat premi, ucapan dan broadcast. Template perpanjangan diatur di Pengaturan.</Text>
                <Button size="sm" bg="#0D1B3E" color="white" fontSize="15px" gap="6px" onClick={() => setEditing("new")}><LuPlus size={14} /> Template Baru</Button>
            </Flex>
            {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
            {!templates && !error && <Skeleton h="160px" borderRadius="12px" />}
            {templates?.map((t) => (
                <Box key={t.template_id} bg="white" border="1px solid #E2E8F0" borderRadius="12px" p="16px">
                    <Flex justify="space-between" align="start" gap="12px" flexWrap="wrap">
                        <Flex gap="8px" align="center" flexWrap="wrap">
                            <Text color="#1C2833" fontSize="15px" fontWeight="semibold">{t.name}</Text>
                            <Badge px="8px" borderRadius="full" bg="#EFF6FF" color="#1D4ED8" fontSize="15px">{TEMPLATE_TYPE_LABELS[t.template_type]}</Badge>
                            {t.auto_send && <Badge px="8px" borderRadius="full" bg="#DCFCE7" color="#15803D" fontSize="15px">Otomatis</Badge>}
                            {t.template_type === "holiday" && t.send_on_date && (
                                <Text fontSize="15px" color="#64748B">{t.repeat_yearly ? `Setiap ${fmtDateID(t.send_on_date, { day: "numeric", month: "long" })}` : fmtDateID(t.send_on_date)}</Text>
                            )}
                        </Flex>
                        <Flex gap="4px">
                            <Button size="xs" variant="ghost" aria-label={`Ubah ${t.name}`} onClick={() => setEditing(t)}><LuPencil size={13} /></Button>
                            <Button size="xs" variant="ghost" color="#DC2626" aria-label={`Hapus ${t.name}`} onClick={() => void remove(t)}><LuTrash2 size={13} /></Button>
                        </Flex>
                    </Flex>
                    <Text mt="6px" fontSize="15px" color="#64748B" whiteSpace="pre-wrap">{t.body}</Text>
                </Box>
            ))}
            {editing && (
                <TemplateDialog template={editing === "new" ? null : editing} placeholders={placeholders} onClose={() => setEditing(null)} onSaved={saved} />
            )}
        </Flex>
    )
}

function BroadcastTab() {
    const { confirm, dialog } = useConfirm()
    const [templates, setTemplates] = useState<MessageTemplate[]>([])
    const [products, setProducts]   = useState<ApiMasterProduct[]>([])
    const [insurers, setInsurers]   = useState<ApiInsurer[]>([])
    const [history, setHistory]     = useState<BroadcastRecord[]>([])
    const [name, setName]           = useState("")
    const [templateId, setTemplateId] = useState("")
    const [body, setBody]           = useState("")
    const [filters, setFilters]     = useState<BroadcastFilters>({})
    const [preview, setPreview]     = useState<{ key: string; data: BroadcastPreview } | null>(null)
    const [busy, setBusy]           = useState(false)
    const [error, setError]         = useState<FormError | null>(null)
    const [result, setResult]       = useState<string | null>(null)
    const [errors, setErrors]       = useState<Record<string, string | undefined>>({})
    // Signature (name + body + segment) of the broadcast that just went out; the same one cannot be sent twice in a row (FF-11).
    const [sentSignature, setSentSignature] = useState<string | null>(null)
    const filterKey = JSON.stringify(filters)
    const attempt = useRef<{ signature: string; key: string } | null>(null)

    useEffect(() => {
        getMessageTemplates().then((r) => setTemplates(r.data.filter((t) => t.template_type === "broadcast" || t.template_type === "custom"))).catch(() => {})
        getMasterProducts().then(setProducts).catch(() => {})
        getInsurers(true).then(setInsurers).catch(() => {})
        getBroadcasts().then(setHistory).catch(() => {})
    }, [])

    const setFilter = (k: keyof BroadcastFilters, v: string) => setFilters((f) => {
        const next = { ...f }
        if (v) (next as Record<string, string>)[k] = v; else delete next[k]
        return next
    })

    const current = preview?.key === filterKey ? preview.data : null

    async function doPreview() {
        setBusy(true); setError(null); setResult(null)
        try { setPreview({ key: filterKey, data: await previewBroadcast(filters) }) }
        catch (err) { setError(errorInfo(err, "Gagal menghitung penerima")) }
        finally { setBusy(false) }
    }

    const signature = `${name.trim()}\u0000${body.trim()}\u0000${filterKey}`
    const alreadySent = sentSignature === signature

    async function send() {
        if (!current) return
        const next: Record<string, string | undefined> = {}
        if (!name.trim()) next.name = "Nama broadcast wajib diisi"
        if (!body.trim()) next.body = "Isi pesan wajib diisi"
        if (Object.keys(next).length) { setErrors(next); return }
        setErrors({})
        if (!(await confirm({ title: `Kirim pesan ini ke ${current.reachable} nasabah?`, message: "Pesan dikirim lewat WhatsApp.", confirmLabel: "Kirim" }))) return
        setBusy(true); setError(null); setResult(null)
        // One key per message and segment, kept across retries so a lost response cannot queue it twice.
        if (attempt.current?.signature !== signature) attempt.current = { signature, key: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}` }
        try {
            const r = await sendBroadcast({ name: name.trim(), filters, template_id: templateId || undefined, body: body.trim() }, attempt.current.key)
            setSentSignature(signature)
            setResult(`${r.recipients} pesan masuk antrean dan dikirim bertahap. Hasilnya muncul di daftar broadcast di bawah.`)
            getBroadcasts().then(setHistory).catch(() => {})
        } catch (err) {
            setError(errorInfo(err, "Gagal mengirim broadcast"))
        } finally {
            setBusy(false)
        }
    }

    const productOptions = useMemo(() => [{ value: "", label: "Semua produk" }, ...products.filter((p) => p.is_active).map((p) => ({ value: p.product_code, label: p.product_name }))], [products])
    const insurerOptions = useMemo(() => [{ value: "", label: "Semua asuransi" }, ...insurers.map((i) => ({ value: i.insurer_id, label: i.short_name || i.name }))], [insurers])

    return (
        <Flex flexDir="column" gap="16px">
      {dialog}
            <Box bg="white" border="1px solid #E2E8F0" borderRadius="12px" p="20px">
                <Text color="#1C2833" fontSize="15px" fontWeight="semibold" mb="4px">Segmen penerima</Text>
                <Text color="#64748B" fontSize="15px" mb="12px">Nasabah aktif yang punya polis berlaku sesuai filter. Kosongkan semua filter untuk semua nasabah aktif. Nasabah yang menolak broadcast tidak ikut.</Text>
                <Flex gap="12px" flexWrap="wrap">
                    <Flex flexDir="column" gap="4px" flex="1" minW="200px"><Text {...LABEL}>Produk</Text>
                        <SearchSelect value={filters.product_type ?? ""} onChange={(v) => setFilter("product_type", v)} options={productOptions} placeholder="Semua produk" /></Flex>
                    <Flex flexDir="column" gap="4px" flex="1" minW="200px"><Text {...LABEL}>Asuransi</Text>
                        <SearchSelect value={filters.insurer_id ?? ""} onChange={(v) => setFilter("insurer_id", v)} options={insurerOptions} placeholder="Semua asuransi" /></Flex>
                    <Flex flexDir="column" gap="4px" flex="1" minW="160px"><Text {...LABEL}>Kota lokasi risiko</Text>
                        <Input fontSize="15px" maxLength={100} placeholder="mis. Jakarta" value={filters.city ?? ""} onChange={(e) => setFilter("city", e.target.value)} /></Flex>
                    <Flex flexDir="column" gap="4px" flex="1" minW="160px"><Text {...LABEL}>Jenis nasabah</Text>
                        <SearchSelect value={filters.customer_type ?? ""} onChange={(v) => setFilter("customer_type", v)} placeholder="Semua"
                            options={[{ value: "", label: "Semua" }, { value: "individual", label: "Perorangan" }, { value: "company", label: "Perusahaan" }]} /></Flex>
                </Flex>
                <Flex mt="12px" gap="12px" align="center" flexWrap="wrap">
                    <Button size="sm" variant="outline" fontSize="15px" loading={busy && !current} onClick={() => void doPreview()}>Hitung penerima</Button>
                    {current && (
                        <Text fontSize="15px" color="#334155">
                            <b>{current.reachable}</b> nasabah bisa dihubungi
                            {current.no_whatsapp > 0 ? `, ${current.no_whatsapp} tanpa WhatsApp valid dilewati` : ""}
                            {current.sample.length > 0 ? ` · mis. ${current.sample.slice(0, 3).join(", ")}` : ""}
                        </Text>
                    )}
                </Flex>
                {current && current.reachable > current.max_recipients && (
                    <Text mt="6px" fontSize="15px" color="#B45309">Maksimal {current.max_recipients} penerima per broadcast. Persempit segmen.</Text>
                )}
            </Box>

            <Box bg="white" border="1px solid #E2E8F0" borderRadius="12px" p="20px">
                <Text color="#1C2833" fontSize="15px" fontWeight="semibold" mb="12px">Pesan</Text>
                <Flex flexDir="column" gap="12px">
                    <Field.Root required invalid={!!errors.name} gap="4px"><Field.Label {...LABEL}>Nama broadcast <Field.RequiredIndicator /></Field.Label>
                        <Input fontSize="15px" maxLength={150} placeholder="mis. Promo asuransi kendaraan Oktober" value={name}
                            onChange={(e) => { setName(e.target.value); if (errors.name) setErrors((p) => ({ ...p, name: undefined })) }} />
                        {errors.name && <Field.ErrorText fontSize="15px">{errors.name}</Field.ErrorText>}</Field.Root>
                    <Flex flexDir="column" gap="4px"><Text {...LABEL}>Template Pesan</Text>
                        <SearchSelect value={templateId} clearable placeholder="Pilih template (opsional)"
                            onChange={(id) => { setTemplateId(id); const t = templates.find((x) => x.template_id === id); if (t) setBody(t.body) }}
                            options={templates.map((t) => ({ value: t.template_id, label: t.name }))} /></Flex>
                    <Field.Root required invalid={!!errors.body} gap="4px"><Field.Label {...LABEL}>Isi pesan <Field.RequiredIndicator /></Field.Label>
                        <Textarea fontSize="15px" rows={5} maxLength={2000} value={body}
                            onChange={(e) => { setBody(e.target.value); if (errors.body) setErrors((p) => ({ ...p, body: undefined })) }} />
                        {errors.body
                            ? <Field.ErrorText fontSize="15px">{errors.body}</Field.ErrorText>
                            : <Text fontSize="15px" color="#64748B">{"{customer_name}"} diisi dengan nama masing-masing nasabah. Penanda polis tidak tersedia di broadcast.</Text>}
                    </Field.Root>
                    {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
                    {result && <Text color="#16A34A" fontSize="15px" role="status">{result}</Text>}
                    <Box><Button bg="#25D366" color="white" fontSize="15px" gap="6px" loading={busy && !!current} disabled={!current || alreadySent || current.reachable === 0 || current.reachable > current.max_recipients} onClick={() => void send()}>
                        <LuSend size={14} /> Kirim Broadcast
                    </Button>
                    {!current && <Text mt="4px" fontSize="15px" color="#64748B">Hitung penerima dulu setelah mengubah filter.</Text>}
                    {alreadySent && <Text mt="4px" fontSize="15px" color="#64748B">Broadcast ini sudah masuk antrean. Ubah nama, isi pesan, atau filter untuk mengirim lagi.</Text>}</Box>
                </Flex>
            </Box>

            {history.length > 0 && (
                <Box bg="white" border="1px solid #E2E8F0" borderRadius="12px" p="20px">
                    <Text color="#1C2833" fontSize="15px" fontWeight="semibold" mb="10px">Broadcast sebelumnya</Text>
                    <Flex flexDir="column" gap="8px">
                        {history.map((b) => (
                            <Flex key={b.broadcast_id} justify="space-between" gap="12px" flexWrap="wrap" fontSize="15px">
                                <Text color="#334155" fontWeight="medium">{b.name}</Text>
                                <Text color="#64748B">{fmtDateID(b.created_at)} · {b.sent_count}/{b.recipient_count} terkirim{b.failed_count ? ` · ${b.failed_count} gagal` : ""}</Text>
                            </Flex>
                        ))}
                    </Flex>
                </Box>
            )}
        </Flex>
    )
}

function LogTab() {
    const [type, setType]     = useState<MessageType | "">("")
    const [status, setStatus] = useState<"" | "sent" | "failed">("")
    const filter = useMemo(() => ({ ...(type ? { message_type: type } : {}), ...(status ? { status } : {}) }), [type, status])
    return (
        <Flex flexDir="column" gap="12px">
            <Flex gap="12px" flexWrap="wrap">
                <Box minW="220px"><SearchSelect value={type} onChange={(v) => setType(v as MessageType | "")} placeholder="Semua jenis"
                    options={[{ value: "", label: "Semua jenis" }, ...(Object.entries(MESSAGE_TYPE_LABELS) as [MessageType, string][]).map(([value, label]) => ({ value, label }))]} /></Box>
                <Box minW="180px"><SearchSelect value={status} onChange={(v) => setStatus(v as "" | "sent" | "failed")} placeholder="Semua status"
                    options={[{ value: "", label: "Semua status" }, { value: "sent", label: "Terkirim" }, { value: "failed", label: "Gagal" }]} /></Box>
            </Flex>
            <Box bg="white" border="1px solid #E2E8F0" borderRadius="12px" p="16px">
                <MessageLog filter={filter} showCustomer />
            </Box>
        </Flex>
    )
}

export default function CommunicationsPage() {

    return (
        <Box bg="#F4F6F9">
            <Box ml={{ base: 0, lg: "250px" }} pt={{ base: "56px", lg: 0 }} pb={{ base: "150px", lg: "96px" }}>
                <Flex flexDir="column" gap="20px" p={{ base: "16px", md: "32px" }}>
                    <Flex flexDir="column" gap="4px">
                        <Text color="#1C2833" fontSize="22px" fontWeight="bold">Komunikasi Nasabah</Text>
                        <Text color="#5D6D7E" fontSize="15px">Template pesan, ucapan otomatis, broadcast ke segmen nasabah, dan riwayat semua pesan WhatsApp.</Text>
                    </Flex>
                    <Tabs.Root defaultValue="templates" variant="plain" lazyMount unmountOnExit>
                        <Tabs.List bg="#EDEDF0" borderRadius="10px" p="4px" gap="2px" w="max-content" maxW="100%" overflowX="auto" mb="16px">
                            <Tabs.Trigger value="templates" {...TAB}>Template Pesan</Tabs.Trigger>
                            <Tabs.Trigger value="broadcast" {...TAB}>Broadcast</Tabs.Trigger>
                            <Tabs.Trigger value="log" {...TAB}>Riwayat</Tabs.Trigger>
                        </Tabs.List>
                        <Tabs.Content value="templates"><TemplatesTab /></Tabs.Content>
                        <Tabs.Content value="broadcast"><BroadcastTab /></Tabs.Content>
                        <Tabs.Content value="log"><LogTab /></Tabs.Content>
                    </Tabs.Root>
                </Flex>
            </Box>
        </Box>
    )
}

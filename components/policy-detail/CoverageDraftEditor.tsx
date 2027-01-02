"use client"

import { useState } from "react"
import { Box, Button, Dialog, Flex, IconButton, Input, Portal, Text } from "@chakra-ui/react"
import { LuPencil, LuPlus, LuTrash2, LuUndo2 } from "react-icons/lu"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import { SearchSelect } from "@/components/ui/search-select"
import { useOpenOnMount } from "@/components/ui/use-open-on-mount"
import { COVERAGE_TYPE_LABELS, type ApiCoverageType } from "@/lib/api/policies"
import { fmtIDR, groupDigits } from "@/lib/format"
import { draftTotals, isEdited, itemPremium, type DraftItem } from "./draft"
import { INPUT, Labeled, SectionTitle, errBorder } from "./fields"

const HEAD = { color: "#64748B", fontSize: "13px", fontWeight: "bold", letterSpacing: "0.05em" } as const

/** Item pertanggungan inside the change dialog: every edit stays a draft until the dialog is saved. */
export function CoverageDraftEditor({ items, loading, onChange }: {
    items: DraftItem[]
    loading: boolean
    onChange: (items: DraftItem[]) => void
}) {
    // null = closed; { item: null } = adding.
    const [editing, setEditing] = useState<{ item: DraftItem | null } | null>(null)
    const totals = draftTotals(items)

    function save(next: DraftItem) {
        onChange(items.some((d) => d.key === next.key) ? items.map((d) => (d.key === next.key ? next : d)) : [...items, next])
    }

    function setRemoved(key: string, removed: boolean) {
        // An item added in this dialog simply disappears; a stored one stays visible so it can be restored.
        onChange(items.flatMap((d) => (d.key !== key ? [d] : !d.source && removed ? [] : [{ ...d, removed }])))
    }

    return (
        <Box>
            <Flex justify="space-between" align="center" mb="10px">
                <SectionTitle>Item Pertanggungan</SectionTitle>
                <Button size="xs" bg="#0D1B3E" color="white" fontSize="13px" gap="4px" borderRadius="6px" _hover={{ bg: "#1A2F5C" }}
                    disabled={loading} onClick={() => setEditing({ item: null })}>
                    <LuPlus size={10} /> Tambah Item
                </Button>
            </Flex>

            <Box borderRadius="8px" border="1px solid" borderColor="#E2E8F0" overflowX="auto">
                {loading ? (
                    <Flex px="12px" py="16px" justify="center"><Text color="#64748B" fontSize="14px">Memuat...</Text></Flex>
                ) : items.length === 0 ? (
                    <Flex px="12px" py="20px" align="center" flexDir="column" gap="6px">
                        <Text color="#64748B" fontSize="14px">Belum ada item pertanggungan.</Text>
                        <Text color="#64748B" fontSize="15px">Klik &quot;+ Tambah Item&quot; untuk menambahkan (bangunan, stok, mesin, dll).</Text>
                    </Flex>
                ) : (
                    <Box minW={{ base: 0, md: "520px" }}>
                        {/* Phones have no header row: name and buttons on top, labelled amounts below them. */}
                        <Flex display={{ base: "none", md: "flex" }} px="12px" py="6px" gap="8px" bg="#F8FAFC" borderBottom="1px solid" borderColor="#E2E8F0">
                            <Text flex="1.5" {...HEAD}>KATEGORI</Text>
                            <Text flex="1" textAlign="right" {...HEAD}>UP (IDR)</Text>
                            <Text w="60px" textAlign="right" {...HEAD}>RATE ‰</Text>
                            <Text w="90px" textAlign="right" {...HEAD}>PREMI</Text>
                            <Box w="74px" />
                        </Flex>
                        {items.map((d) => {
                            const tag = d.removed ? "Akan dihapus" : !d.source ? "Baru" : isEdited(d) ? "Diubah" : null
                            const struck = d.removed ? "line-through" : undefined
                            return (
                                <Flex key={d.key} px="12px" py="9px" gap={{ base: "4px 12px", md: "8px" }} flexWrap={{ base: "wrap", md: "nowrap" }} align="center" borderBottom="1px solid" borderColor="#F1F5F9"
                                    bg={d.removed ? "#FEF2F2" : tag ? "#EFF6FF" : "white"}>
                                    <Flex flexDir="column" flex={{ base: "1 1 calc(100% - 90px)", md: "1.5" }} minW={0} gap="1px">
                                        <Text color="#1C2833" fontSize="13px" textDecoration={struck}>{COVERAGE_TYPE_LABELS[d.coverage_type]}</Text>
                                        {d.coverage_label && <Text color="#64748B" fontSize="13px">{d.coverage_label}</Text>}
                                        {tag && <Text fontSize="13px" fontWeight="semibold" color={d.removed ? "#B91C1C" : "#1D4ED8"}>{tag}</Text>}
                                        {!d.count_in_tsi && (
                                            <Text fontSize="13px" fontWeight="semibold" color="#92400E" bg="#FEF3C7" px="5px" py="1px" borderRadius="4px" w="fit-content">
                                                UP tidak dihitung
                                            </Text>
                                        )}
                                    </Flex>
                                    <Text order={{ base: 3, md: 2 }} flex={{ md: 1 }} color="#64748B" fontSize="13px" fontFamily="mono" textAlign="right" textDecoration={struck}><Text as="span" display={{ md: "none" }} fontFamily="body" color="#64748B" fontWeight="normal">UP </Text>{fmtIDR(d.sum_insured)}</Text>
                                    <Text order={{ base: 4, md: 3 }} w={{ md: "60px" }} color="#64748B" fontSize="13px" textAlign="right" textDecoration={struck}>{d.rate_permille}‰</Text>
                                    <Text order={{ base: 5, md: 4 }} w={{ md: "90px" }} color="#1C2833" fontSize="13px" fontWeight="medium" textAlign="right" textDecoration={struck}>
                                        <Text as="span" display={{ md: "none" }} fontFamily="body" color="#64748B" fontWeight="normal">Premi </Text>
                                        {fmtIDR(itemPremium(d.sum_insured, d.rate_permille))}
                                    </Text>
                                    <Flex order={{ base: 2, md: 5 }} w="74px" justify="flex-end" gap="2px">
                                        {d.removed ? (
                                            <IconButton size="xs" variant="ghost" aria-label="Batalkan hapus" color="#64748B" onClick={() => setRemoved(d.key, false)}>
                                                <LuUndo2 size={11} />
                                            </IconButton>
                                        ) : (
                                            <>
                                                <IconButton size="xs" variant="ghost" aria-label="Ubah" color="#64748B" _hover={{ bg: "#EFF6FF", color: "#1D4ED8" }}
                                                    onClick={() => setEditing({ item: d })}>
                                                    <LuPencil size={11} />
                                                </IconButton>
                                                <IconButton size="xs" variant="ghost" aria-label="Hapus" color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }}
                                                    onClick={() => setRemoved(d.key, true)}>
                                                    <LuTrash2 size={11} />
                                                </IconButton>
                                            </>
                                        )}
                                    </Flex>
                                </Flex>
                            )
                        })}
                        <Flex px="12px" py="8px" gap="4px 12px" flexWrap="wrap" justify="space-between" bg="#F8FAFC">
                            <Text color="#64748B" fontSize="13px" fontWeight="semibold">Total UP: {fmtIDR(totals.sum_insured)}</Text>
                            <Text color="#1C2833" fontSize="13px" fontWeight="semibold">Total Premi: {fmtIDR(totals.premium)}</Text>
                        </Flex>
                    </Box>
                )}
            </Box>
            <Text fontSize="13px" color="#64748B" mt="6px">Perubahan item baru tersimpan saat Anda menyimpan jendela ini.</Text>

            {editing && <ItemDialog item={editing.item} onSave={save} onClose={() => setEditing(null)} />}
        </Box>
    )
}

function ItemDialog({ item, onSave, onClose }: { item: DraftItem | null; onSave: (d: DraftItem) => void; onClose: () => void }) {
    const { open, close } = useOpenOnMount()
    const [form, setForm] = useState(() => ({
        coverage_type: item?.coverage_type ?? ("bangunan" as ApiCoverageType),
        coverage_label: item?.coverage_label ?? "",
        sum_insured: item ? String(item.sum_insured) : "",
        rate_permille: item ? String(item.rate_permille) : "",
        count_in_tsi: item?.count_in_tsi ?? true,
    }))
    const [error, setError] = useState<FormError | null>(null)
    // Client-side validation messages, shown under their fields.
    const [fieldErr, setFieldErr] = useState<{ sum_insured?: string; rate_permille?: string }>({})
    const sum = Number(form.sum_insured)
    const rate = Number(form.rate_permille)

    function submit() {
        const errs: typeof fieldErr = {}
        if (!form.sum_insured || isNaN(sum)) errs.sum_insured = "Uang Pertanggungan wajib diisi"
        if (!form.rate_permille || isNaN(rate) || rate < 0) errs.rate_permille = "Rate wajib diisi"
        else if (rate > 1000) errs.rate_permille = "Rate paling besar 1000‰"
        if (Object.keys(errs).length > 0) { setFieldErr(errs); return }
        setFieldErr({})
        onSave({
            key: item?.key ?? `new-${crypto.randomUUID()}`,
            source: item?.source ?? null,
            removed: false,
            ...form,
            sum_insured: sum,
            rate_permille: rate,
        })
        close()
    }

    const toggle = () => setForm((f) => ({ ...f, count_in_tsi: !f.count_in_tsi }))

    return (
        <Dialog.Root open={open} lazyMount unmountOnExit onOpenChange={(d) => { if (!d.open) close() }} onExitComplete={onClose}>
            <Portal>
            <Dialog.Backdrop bg="rgba(0,0,0,0.25)" zIndex={1500} />
            <Dialog.Positioner zIndex={1501}>
                <Dialog.Content bg="white" borderRadius="12px" maxW="440px" w="90vw" shadow="xl">
                    <Dialog.Header px="24px" pt="24px" pb="0">
                        <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">{item ? "Ubah Item Pertanggungan" : "Tambah Item Pertanggungan"}</Dialog.Title>
                    </Dialog.Header>
                    <Dialog.Body px="24px" py="16px">
                        <Flex flexDir="column" gap="14px">
                            <Labeled label="Kategori" required>
                                <SearchSelect value={form.coverage_type} ariaLabel="Kategori item pertanggungan"
                                    onChange={(v) => setForm((f) => ({ ...f, coverage_type: v as ApiCoverageType }))}
                                    options={(Object.entries(COVERAGE_TYPE_LABELS) as [ApiCoverageType, string][]).map(([value, label]) => ({ value, label }))} />
                            </Labeled>
                            <Labeled label="Label (opsional)">
                                <Input {...INPUT} aria-label="Label" placeholder="Contoh: Stok 1, Bangunan Utama" value={form.coverage_label}
                                    onChange={(e) => setForm((f) => ({ ...f, coverage_label: e.target.value }))} />
                            </Labeled>
                            <Labeled label="Uang Pertanggungan (IDR)" required error={fieldErr.sum_insured}>
                                <Input {...INPUT} {...errBorder(fieldErr.sum_insured)} aria-label="Uang Pertanggungan" inputMode="numeric" placeholder="500.000.000" value={groupDigits(form.sum_insured)}
                                    onChange={(e) => { setFieldErr((x) => ({ ...x, sum_insured: undefined })); setForm((f) => ({ ...f, sum_insured: e.target.value.replace(/\D/g, "") })) }} />
                            </Labeled>
                            <Labeled label="Rate (‰)" required error={fieldErr.rate_permille}>
                                <Input {...INPUT} {...errBorder(fieldErr.rate_permille)} aria-label="Rate per mille" type="number" min={0} step="0.0001" placeholder="2.28" value={form.rate_permille}
                                    onChange={(e) => { setFieldErr((x) => ({ ...x, rate_permille: undefined })); setForm((f) => ({ ...f, rate_permille: e.target.value })) }} />
                                {sum > 0 && rate > 0 && <Text fontSize="13px" color="#1D4ED8" fontWeight="medium">Preview Premi: {fmtIDR(itemPremium(sum, rate))}</Text>}
                            </Labeled>
                            <Flex align="center" gap="10px" px="12px" py="10px" borderRadius="8px" border="1px solid" borderColor="#E2E8F0" cursor="pointer"
                                role="checkbox" aria-checked={form.count_in_tsi} tabIndex={0} onClick={toggle}
                                onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggle() } }}>
                                <Box w="16px" h="16px" borderRadius="4px" flexShrink={0} border="2px solid" borderColor={form.count_in_tsi ? "#0D1B3E" : "#CBD5E1"}
                                    bg={form.count_in_tsi ? "#0D1B3E" : "white"} display="flex" alignItems="center" justifyContent="center">
                                    {form.count_in_tsi && <Box w="8px" h="8px" borderRadius="2px" bg="white" />}
                                </Box>
                                <Flex flexDir="column">
                                    <Text fontSize="14px" color="#1C2833" fontWeight="medium">Hitung UP dalam Total TSI</Text>
                                    <Text fontSize="13px" color="#64748B">
                                        {form.count_in_tsi ? "UP item ini menambah total uang pertanggungan polis" : "Premi tetap dihitung, tapi UP tidak dihitung ganda (misal: klausula RSMD, OTHERS)"}
                                    </Text>
                                </Flex>
                            </Flex>
                            {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
                        </Flex>
                    </Dialog.Body>
                    <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
                        <Button flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151" fontSize="15px" borderRadius="8px" onClick={close}>Batal</Button>
                        <Button flex="1" bg="#0D1B3E" color="white" fontSize="15px" borderRadius="8px" _hover={{ bg: "#1A2F5C" }} onClick={submit}>Pakai</Button>
                    </Dialog.Footer>
                </Dialog.Content>
            </Dialog.Positioner>
            </Portal>
        </Dialog.Root>
    )
}

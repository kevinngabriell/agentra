"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Badge, Box, Button, Field, Flex, Skeleton, Table, Text } from "@chakra-ui/react"
import { LuLightbulb, LuUsers } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import { CardTable } from "@/components/ui/card-table"
import { FormDialog, type FormError } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { ErrorAlert } from "@/components/ui/error-alert"
import {
    getCustomerCrossSell, getCustomerGroups, getCustomerOverview, setCustomerGroup,
    type CrossSellSuggestion, type CustomerGroup, type CustomerOverview, type PolicyStanding,
} from "@/lib/api/customers"
import { fmtIDR, fmtDateID } from "@/lib/format"
import { SearchSelect } from "@/components/ui/search-select"

const STANDING: Record<PolicyStanding, { label: string; bg: string; color: string }> = {
    in_force:  { label: "Berlaku",         bg: "#DCFCE7", color: "#15803D" },
    upcoming:  { label: "Belum mulai",     bg: "#E0F2FE", color: "#0369A1" },
    expired:   { label: "Berakhir",        bg: "#F1F5F9", color: "#64748B" },
    cancelled: { label: "Dibatalkan",      bg: "#FEE2E2", color: "#DC2626" },
}

const TH = { color: "#64748B", fontSize: "15px", fontWeight: "bold", px: "16px", py: "8px" } as const
/**
 * Customer 360: every product the customer holds across insurers, the related-company group it belongs to,
 * and cross-sell suggestions from what is missing.
 */
export function Customer360Panel({ customerId }: { customerId: string }) {
    const router = useRouter()
    const [scope, setScope]         = useState<"customer" | "group">("customer")
    const [overview, setOverview]   = useState<CustomerOverview | null>(null)
    const [suggestions, setSuggestions] = useState<CrossSellSuggestion[]>([])
    const [groups, setGroups]       = useState<CustomerGroup[]>([])
    const [error, setError]         = useState<FormError | null>(null)
    const [groupDialog, setGroupDialog] = useState(false)
    const [saving, setSaving]       = useState(false)
    const [reload, setReload]       = useState(0)
    const [showAll, setShowAll]     = useState(false)

    useEffect(() => {
        let cancelled = false
        Promise.all([getCustomerOverview(customerId, scope), getCustomerCrossSell(customerId, scope)])
            .then(([o, s]) => { if (!cancelled) { setOverview(o); setSuggestions(s); setError(null) } })
            .catch((err) => { if (!cancelled) setError(errorInfo(err, "Data ringkasan nasabah belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")) })
        return () => { cancelled = true }
    }, [customerId, scope, reload])

    const openGroupDialog = useCallback(() => {
        setGroupDialog(true)
        getCustomerGroups().then(setGroups).catch(() => setGroups([]))
    }, [])

    const groupSaved = () => {
        setGroupDialog(false)
        setScope("customer")
        setReload((k) => k + 1)
    }

    async function removeFromGroup() {
        setSaving(true); setError(null)
        try {
            await setCustomerGroup(customerId, { group_id: null })
            groupSaved()
        } catch (err) {
            setError(errorInfo(err, "Gagal mengeluarkan nasabah dari grup"))
        } finally {
            setSaving(false)
        }
    }

    const group = overview?.customer.group_name
    const policies = overview ? (showAll ? overview.policies : overview.policies.filter((p) => p.standing === "in_force" || p.standing === "upcoming")) : []
    const hasHistory = overview ? overview.policies.length > policies.length || showAll : false

    return (
        <Box bg="white" borderRadius="12px" border="1px solid #E2E8F0" overflow="hidden">
            <Flex px="20px" py="14px" align="center" justify="space-between" gap="12px" flexWrap="wrap" borderBottom="1px solid #E2E8F0">
                <Box>
                    <Text color="#1C2833" fontSize="15px" fontWeight="bold">Ringkasan Nasabah</Text>
                    <Text color="#64748B" fontSize="15px">Semua produk yang dipegang nasabah di seluruh asuransi</Text>
                </Box>
                {group && (
                    <Flex bg="#F1F5F9" borderRadius="8px" p="2px">
                        {(["customer", "group"] as const).map((s) => (
                            <Button key={s} size="xs" fontSize="15px" borderRadius="6px" variant="ghost"
                                bg={scope === s ? "#0D1B3E" : "transparent"} color={scope === s ? "white" : "#475569"} _hover={{ bg: scope === s ? "#0D1B3E" : "#E2E8F0" }}
                                onClick={() => setScope(s)}>
                                {s === "customer" ? "Nasabah ini" : "Seluruh grup"}
                            </Button>
                        ))}
                    </Flex>
                )}
            </Flex>

            <Flex flexDir="column" gap="20px" p="20px">
                {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
                {!overview && !error && <Skeleton h="120px" borderRadius="8px" />}

                {/* Group */}
                <Flex align="center" justify="space-between" gap="10px" flexWrap="wrap">
                    <Flex align="center" gap="10px" flexWrap="wrap">
                        <LuUsers size={15} color="#64748B" aria-hidden="true" />
                        <Text fontSize="15px" color="#475569">
                            {group ? <>Grup: <b>{group}</b></> : "Belum masuk grup perusahaan terkait"}
                        </Text>
                    </Flex>
                    <Flex align="center" gap="8px" flexWrap="wrap">
                        {group && <Button size="xs" variant="ghost" color="#DC2626" fontSize="15px" disabled={saving} loading={saving} onClick={() => void removeFromGroup()}>Keluarkan dari grup</Button>}
                        <Button size="xs" variant="outline" fontSize="15px" onClick={openGroupDialog}>{group ? "Ubah grup" : "Atur grup"}</Button>
                    </Flex>
                </Flex>

                {overview && (
                    <>
                        {/* Totals */}
                        <Flex gap="12px" flexWrap="wrap">
                            {[
                                { label: "Polis berlaku", value: String(overview.held.policies) },
                                { label: "Total premi", value: fmtIDR(overview.held.premium) },
                                { label: "Total pertanggungan", value: fmtIDR(overview.held.sum_insured) },
                                { label: "Asuransi", value: String(overview.by_insurer.length) },
                            ].map((c) => (
                                <Box key={c.label} flex="1" minW="170px" bg="#F8FAFC" borderRadius="8px" px="14px" py="10px">
                                    <Text fontSize="15px" color="#64748B" fontWeight="bold">{c.label.toUpperCase()}</Text>
                                    <Text fontSize="15px" fontWeight="bold" color="#1C2833">{c.value}</Text>
                                </Box>
                            ))}
                        </Flex>

                        {/* Group members */}
                        {overview.scope === "group" && overview.members.length > 0 && (
                            <Flex gap="8px" flexWrap="wrap">
                                {overview.members.map((m) => (
                                    <Flex key={m.customer_id} as="button" align="center" gap="6px" px="10px" py="5px" borderRadius="full" border="1px solid #E2E8F0" fontSize="15px" color="#334155"
                                        onClick={() => router.push(`/agentra/customer/detail?id=${encodeURIComponent(m.customer_id)}`)}>
                                        {m.display_name}
                                        <Badge bg="#EFF6FF" color="#1D4ED8" fontSize="15px">{m.in_force_policies} polis</Badge>
                                    </Flex>
                                ))}
                            </Flex>
                        )}

                        {/* By product */}
                        <CardTable below={640} border="1px solid #E2E8F0" borderRadius="8px">
                            <Table.Root size="sm">
                                <Table.Header>
                                    <Table.Row bg="#F8FAFC">
                                        {["PRODUK", "POLIS", "ASURANSI", "PREMI", "PERTANGGUNGAN"].map((h) => <Table.ColumnHeader key={h} {...TH}>{h}</Table.ColumnHeader>)}
                                    </Table.Row>
                                </Table.Header>
                                <Table.Body>
                                    {overview.by_product.length === 0 && (
                                        <Table.Row><Table.Cell colSpan={5} px="16px" py="16px" color="#64748B" fontSize="15px" textAlign="center">Belum ada polis yang berlaku</Table.Cell></Table.Row>
                                    )}
                                    {overview.by_product.map((r) => (
                                        <Table.Row key={r.product_type}>
                                            <Table.Cell px="16px" py="8px" fontSize="15px" fontWeight="semibold" color="#1C2833">{r.product_name}</Table.Cell>
                                            <Table.Cell data-label="POLIS" px="16px" py="8px" fontSize="15px">{r.policies}</Table.Cell>
                                            <Table.Cell data-label="ASURANSI" px="16px" py="8px" fontSize="15px" color="#64748B">{r.insurers.join(", ") || "—"}</Table.Cell>
                                            <Table.Cell data-label="PREMI" px="16px" py="8px" fontSize="15px">{fmtIDR(r.premium)}</Table.Cell>
                                            <Table.Cell data-label="PERTANGGUNGAN" px="16px" py="8px" fontSize="15px">{fmtIDR(r.sum_insured)}</Table.Cell>
                                        </Table.Row>
                                    ))}
                                </Table.Body>
                            </Table.Root>
                        </CardTable>

                        {/* Policies */}
                        <Box>
                            <Flex justify="space-between" align="center" mb="8px">
                                <Text fontSize="15px" fontWeight="bold" color="#64748B" letterSpacing="0.05em">DAFTAR POLIS</Text>
                                {(hasHistory || overview.policies.some((p) => p.standing === "expired" || p.standing === "cancelled")) && (
                                    <Button size="xs" variant="ghost" fontSize="15px" onClick={() => setShowAll((v) => !v)}>{showAll ? "Hanya yang berlaku" : "Tampilkan riwayat"}</Button>
                                )}
                            </Flex>
                            <CardTable below={800} border="1px solid #E2E8F0" borderRadius="8px">
                                <Table.Root size="sm">
                                    <Table.Body>
                                        {policies.length === 0 && (
                                            <Table.Row><Table.Cell px="16px" py="16px" color="#64748B" fontSize="15px" textAlign="center">Tidak ada polis</Table.Cell></Table.Row>
                                        )}
                                        {policies.map((p) => {
                                            const st = STANDING[p.standing]
                                            return (
                                                <Table.Row key={p.policy_id} cursor="pointer" _hover={{ bg: "#F8FAFC" }} onClick={() => router.push(`/agentra/policies/${encodeURIComponent(p.policy_id)}`)}>
                                                    <Table.Cell px="16px" py="8px">
                                                        <Text fontSize="15px" fontWeight="semibold" color="#1C2833">{p.product_name}</Text>
                                                        <Text fontSize="15px" color="#64748B" fontFamily="mono">{p.policy_number}</Text>
                                                    </Table.Cell>
                                                    {overview.scope === "group" && <Table.Cell data-label="NASABAH" px="16px" py="8px" fontSize="15px" color="#64748B">{p.customer_name}</Table.Cell>}
                                                    <Table.Cell data-label="ASURANSI" px="16px" py="8px" fontSize="15px" color="#64748B">{p.insurer_name ?? "—"}</Table.Cell>
                                                    <Table.Cell data-label="BERLAKU" px="16px" py="8px" fontSize="15px" color="#64748B">s/d {fmtDateID(p.coverage_end)}</Table.Cell>
                                                    <Table.Cell data-label="PREMI" px="16px" py="8px" fontSize="15px">{fmtIDR(p.premium_amount)}</Table.Cell>
                                                    <Table.Cell data-label="STATUS" px="16px" py="8px"><Badge px="8px" borderRadius="full" bg={st.bg} color={st.color} fontSize="15px">{st.label}</Badge></Table.Cell>
                                                </Table.Row>
                                            )
                                        })}
                                    </Table.Body>
                                </Table.Root>
                            </CardTable>
                        </Box>

                        {/* Cross-sell */}
                        <Box>
                            <Flex align="center" gap="6px" mb="8px">
                                <LuLightbulb size={14} color="#D97706" aria-hidden="true" />
                                <Text fontSize="15px" fontWeight="bold" color="#64748B" letterSpacing="0.05em">PELUANG CROSS-SELL</Text>
                            </Flex>
                            {suggestions.length === 0 ? (
                                <Text fontSize="15px" color="#64748B">Tidak ada saran. Perlindungan nasabah sudah sesuai pola umum, atau belum ada polis berlaku.</Text>
                            ) : (
                                <Flex flexDir="column" gap="8px">
                                    {suggestions.map((s) => (
                                        <Flex key={s.family} bg="#FFFBEB" border="1px solid #FDE68A" borderRadius="8px" px="14px" py="10px" justify="space-between" align="center" gap="12px" flexWrap="wrap">
                                            <Box>
                                                <Text fontSize="15px" fontWeight="semibold" color="#92400E">{s.products.map((p) => p.product_name).join(" / ")}</Text>
                                                <Text fontSize="15px" color="#78716C">{s.reason}</Text>
                                            </Box>
                                            <Button size="xs" variant="outline" borderColor="#D97706" color="#B45309" fontSize="15px"
                                                onClick={() => router.push("/agentra/prospects")}>
                                                Buat prospek
                                            </Button>
                                        </Flex>
                                    ))}
                                </Flex>
                            )}
                        </Box>
                    </>
                )}
            </Flex>
            {groupDialog && (
                <GroupDialog customerId={customerId} currentGroup={group} groups={groups}
                    onClose={() => setGroupDialog(false)} onSaved={groupSaved} />
            )}
        </Box>
    )
}

// Option value for the group typed by the user, which does not exist yet.
const NEW_GROUP = "__new_group__"

/**
 * Puts the customer in a related-company group. One combobox: search an existing group, or type a
 * name that matches none and pick the "create" row to make it.
 */
function GroupDialog({ customerId, currentGroup, groups, onClose, onSaved }: {
    customerId: string; currentGroup: string | null | undefined; groups: CustomerGroup[]; onClose: () => void; onSaved: () => void
}) {
    const [picked, setPicked]   = useState("")  // a group_id, NEW_GROUP, or "" while nothing is chosen
    const [newName, setNewName] = useState("")  // the name for NEW_GROUP
    const [saving, setSaving]           = useState(false)
    const [error, setError]             = useState<FormError | null>(null)
    const [groupError, setGroupError]   = useState<string | undefined>()

    async function submit() {
        if (!picked) { setGroupError("Pilih grup yang ada atau buat grup baru"); return }
        setGroupError(undefined)
        setSaving(true); setError(null)
        try {
            await setCustomerGroup(customerId, picked === NEW_GROUP ? { group_name: newName } : { group_id: picked })
            onSaved()
        } catch (err) {
            setError(errorInfo(err, "Gagal menyimpan grup"))
            setSaving(false)
        }
    }

    return (
        <FormDialog title="Grup perusahaan terkait" saving={saving} error={error} submitLabel="Simpan" submitDisabled={!picked} onClose={onClose} onSubmit={submit}>
            <Text fontSize="14px" color="#64748B">
                {currentGroup ? <>Saat ini: <b>{currentGroup}</b>. </> : null}
                Nasabah dikelompokkan dengan perusahaan terkait agar ringkasan polis bisa dilihat per grup.
            </Text>
            <Field.Root required invalid={!!groupError}>
                <Field.Label {...FIELD_LABEL} mb={0}>Grup <Field.RequiredIndicator /></Field.Label>
                <SearchSelect value={picked}
                    onChange={(v) => { setPicked(v); if (v !== NEW_GROUP) setNewName(""); setGroupError(undefined) }}
                    onCreate={(name) => { setNewName(name.slice(0, 150)); setPicked(NEW_GROUP); setGroupError(undefined) }}
                    createLabel={(name) => `Buat grup baru "${name}"`}
                    placeholder="Cari grup atau ketik nama grup baru"
                    ariaLabel="Grup perusahaan terkait"
                    invalid={!!groupError}
                    options={[
                        ...(newName ? [{ value: NEW_GROUP, label: newName }] : []),
                        ...groups.map((g) => ({ value: g.group_id, label: g.name })),
                    ]} />
            </Field.Root>
            {groupError && <Text fontSize="14px" color="#B91C1C">{groupError}</Text>}
        </FormDialog>
    )
}

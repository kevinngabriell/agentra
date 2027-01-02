"use client"

import { useEffect, useMemo, useState } from "react"
import { Combobox, createListCollection, Portal, Spinner } from "@chakra-ui/react"
import { LuCheck, LuChevronDown } from "react-icons/lu"
import { getCustomers, type ApiCustomer } from "@/lib/api/customers"

const MIN_CHARS = 2

/**
 * Search-as-you-type nasabah picker, styled like SearchSelect (the Agentra dropdown).
 * `value` is the chosen customer_id; `selectedName` stays in the input until a new one is picked.
 */
export function CustomerPicker({ value, selectedName, onChange, hasPolicy = false }: {
    value: string
    selectedName: string
    onChange: (customer: { customer_id: string; display_name: string }) => void
    /** Only list nasabah that already have a policy. */
    hasPolicy?: boolean
}) {
    // null = the user is not typing; the input then shows the chosen customer's name.
    const [query, setQuery] = useState<string | null>(null)
    const [results, setResults] = useState<ApiCustomer[]>([])
    const [loading, setLoading] = useState(false)

    const q = (query ?? "").trim()
    const searching = q.length >= MIN_CHARS

    useEffect(() => {
        if (!searching) return
        const ctrl = new AbortController()
        const timer = window.setTimeout(() => {
            setLoading(true)
            getCustomers({ params: q, limit: 8, hasPolicy, signal: ctrl.signal })
                .then(r => setResults(r.data ?? []))
                .catch(() => { /* aborted or offline: keep the previous list */ })
                .finally(() => setLoading(false))
        }, 300)
        return () => { window.clearTimeout(timer); ctrl.abort() }
    }, [q, searching, hasPolicy])

    const collection = useMemo(() => createListCollection({
        items: (searching ? results : []).map(c => ({ label: c.display_name, value: c.customer_id })),
    }), [results, searching])

    return (
        <Combobox.Root
            w="100%"
            collection={collection}
            value={value ? [value] : []}
            inputValue={query ?? selectedName}
            onInputValueChange={({ inputValue, reason }) => { if (reason === "input-change") setQuery(inputValue) }}
            onValueChange={({ value: next }) => {
                const picked = results.find(c => c.customer_id === next[0])
                if (!picked) return
                onChange({ customer_id: picked.customer_id, display_name: picked.display_name })
                setQuery(null)
            }}
            onOpenChange={({ open }) => { if (!open) setQuery(null) }}
            openOnClick
            lazyMount
            unmountOnExit
            positioning={{ placement: "bottom-start", sameWidth: true, gutter: 4 }}
        >
            <Combobox.Control
                w="100%"
                bg="white"
                border="1px solid"
                borderColor="#94A3B8"
                borderRadius="10px"
                h="44px"
                transition="border-color 0.15s, box-shadow 0.15s"
                _hover={{ borderColor: "#475569" }}
                _focusWithin={{ borderColor: "#3B82F6", boxShadow: "0 0 0 3px rgba(59,130,246,0.15)" }}
                _invalid={{ borderColor: "#DC2626" }}
            >
                <Combobox.Input
                    autoComplete="off"
                    aria-label="Cari nasabah"
                    title={selectedName || undefined}
                    // Tabbing into a filled field then typing should replace the name, not append to it.
                    onFocus={(e) => e.currentTarget.select()}
                    placeholder="Ketik nama, NIK, atau NPWP"
                    fontSize="15px"
                    color="#111827"
                    h="100%"
                    px="12px"
                    border="none"
                    outline="none"
                    bg="transparent"
                    _focus={{ outline: "none", boxShadow: "none" }}
                    _placeholder={{ color: "#64748B" }}
                />
                <Combobox.IndicatorGroup pe="8px" gap="2px">
                    {loading ? (
                        <Spinner size="xs" color="#64748B" />
                    ) : (
                        <Combobox.Trigger color="#64748B" aria-label="Buka daftar">
                            <LuChevronDown size={20} />
                        </Combobox.Trigger>
                    )}
                </Combobox.IndicatorGroup>
            </Combobox.Control>

            <Portal>
                <Combobox.Positioner>
                    <Combobox.Content
                        bg="white"
                        border="1px solid"
                        borderColor="#E2E8F0"
                        borderRadius="10px"
                        shadow="lg"
                        p="4px"
                        w="max-content"
                        minW="var(--reference-width)"
                        maxW="min(420px, var(--available-width))"
                        maxH="320px"
                        overflowY="auto"
                        // Above the app's dialogs, which sit at 1500 (backdrop) / 1501 (positioner).
                        zIndex={1600}
                    >
                        {collection.items.map((item) => (
                            <Combobox.Item
                                key={item.value}
                                item={item}
                                px="12px"
                                py="12px"
                                borderRadius="8px"
                                cursor="pointer"
                                fontSize="15px"
                                color="#1C2833"
                                gap="8px"
                                _highlighted={{ bg: "#EFF6FF" }}
                                _selected={{ color: "#0D1B3E", fontWeight: "semibold" }}
                            >
                                <Combobox.ItemText flex="1">{item.label}</Combobox.ItemText>
                                <Combobox.ItemIndicator color="#1D4ED8">
                                    <LuCheck size={16} />
                                </Combobox.ItemIndicator>
                            </Combobox.Item>
                        ))}
                        <Combobox.Empty px="12px" py="10px" fontSize="15px" color="#475569">
                            {!searching
                                ? `Ketik minimal ${MIN_CHARS} huruf untuk mencari`
                                : loading ? "Mencari…" : "Tidak ada nasabah yang cocok"}
                        </Combobox.Empty>
                    </Combobox.Content>
                </Combobox.Positioner>
            </Portal>
        </Combobox.Root>
    )
}

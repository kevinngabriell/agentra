"use client"

import { Button, Combobox, createListCollection, Flex, Spinner, Text } from "@chakra-ui/react"
import { LuX } from "react-icons/lu"
import { getCustomers, getCustomerDetail, type ApiCustomer } from "@/lib/api/customers"
import { useState, useEffect, useMemo, useRef } from "react"
import { FField } from "./shared"

const CUSTOMER_PAGE_SIZE = 50

function mergeCustomers(prev: ApiCustomer[], incoming: ApiCustomer[]) {
  const known = new Set(prev.map(c => c.customer_id))
  const extra = incoming.filter(c => !known.has(c.customer_id))
  return extra.length ? [...prev, ...extra] : prev
}

/** Server-searched, page-by-page customer picker; once picked it shows as a card. */
export function CustomerField({ value, onChange, error }: { value: string; onChange: (customerId: string) => void; error?: string }) {
  // `customers` is a cache of every customer seen so far (so the selected card can show a name);
  // `customerResults` is the page-by-page list behind the dropdown for the current search.
  const [customers, setCustomers] = useState<ApiCustomer[]>([])
  const [customerResults, setCustomerResults] = useState<ApiCustomer[]>([])
  const [customerPage, setCustomerPage] = useState({ page: 0, totalPages: 1 })
  const [customerLoading, setCustomerLoading] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [comboKey, setComboKey] = useState(0)  // increment to remount combobox

  // The dropdown lists customers one page at a time: this effect loads page 1 for the current
  // search (debounced while typing); scrolling to the bottom of the list loads the next page.
  useEffect(() => {
    const q = customerSearch.trim()
    const controller = new AbortController()
    const t = setTimeout(() => {
      setCustomerLoading(true)
      getCustomers({ params: q || undefined, page: 1, limit: CUSTOMER_PAGE_SIZE, signal: controller.signal })
        .then((res) => {
          const found = res.data ?? []
          setCustomerResults(found)
          setCustomerPage({ page: 1, totalPages: res.pagination?.total_pages ?? 0 })
          setCustomers(prev => mergeCustomers(prev, found))
          setCustomerLoading(false)
        })
        .catch(() => { if (!controller.signal.aborted) setCustomerLoading(false) })
    }, q ? 300 : 0)
    return () => { clearTimeout(t); controller.abort() }
  }, [customerSearch])

  const latestSearch = useRef("")
  useEffect(() => { latestSearch.current = customerSearch.trim() }, [customerSearch])

  function loadMoreCustomers() {
    if (customerLoading || customerPage.page >= customerPage.totalPages) return
    const next = customerPage.page + 1
    const queryAtStart = customerSearch.trim()
    setCustomerLoading(true)
    getCustomers({ params: queryAtStart || undefined, page: next, limit: CUSTOMER_PAGE_SIZE })
      .then((res) => {
        // The user typed a new search while this page was loading: its rows belong to the old list (FF-15).
        if (latestSearch.current !== queryAtStart) return
        const found = res.data ?? []
        setCustomerResults(prev => mergeCustomers(prev, found))
        setCustomerPage({ page: next, totalPages: res.pagination?.total_pages ?? 0 })
        setCustomers(prev => mergeCustomers(prev, found))
      })
      .catch(() => { /* keep what is already listed; scrolling again retries */ })
      .finally(() => setCustomerLoading(false))
  }

  const customerCollection = useMemo(() => {
    // The server already matched the search (name, NIK, phone...); filtering by name again hid valid hits (FF-42).
    return createListCollection({
      items: customerResults.map(c => ({ label: c.display_name, value: c.customer_id, type: c.customer_type })),
    })
  }, [customerResults])

  const selectedCustomer = customers.find(c => c.customer_id === value)

  // A preselected customer (?customer_id=, quote) may not be on the first page: fetch it for its name.
  const missing = !!value && !selectedCustomer
  useEffect(() => {
    if (!missing) return
    let cancelled = false
    getCustomerDetail(value)
      .then((d) => { if (!cancelled) setCustomers(prev => mergeCustomers(prev, [d])) })
      .catch(() => { /* the card shows without a name; "Ganti" still works */ })
    return () => { cancelled = true }
  }, [value, missing])

  function clearCustomer() {
    onChange("")
    setCustomerSearch("")
    setComboKey(k => k + 1)
  }

  return (
    <FField block label="Nasabah" required error={error}>
      {value ? (
        <Flex
          align="center" justify="space-between" gap="12px" px="16px" py="14px"
          bg="#F0FDF4" border="1px solid" borderColor="#86EFAC" borderRadius="8px"
        >
          <Flex flexDir="column" gap="2px">
            <Text fontSize="17px" fontWeight="semibold" color="#14532D">
              {selectedCustomer?.display_name}
            </Text>
            <Text fontSize="15px" fontWeight="medium" color="#166534">
              {selectedCustomer?.customer_type === "company" ? "Korporat" : "Individu"}
            </Text>
          </Flex>
          <Button
            size="sm" variant="outline" gap="6px" flexShrink={0}
            bg="white" color="#DC2626" border="1px solid" borderColor="#DC2626"
            fontSize="15px" fontWeight="semibold"
            _hover={{ bg: "#FEE2E2", color: "#B91C1C", borderColor: "#B91C1C" }}
            onClick={clearCustomer}
          >
            <LuX size={16} /> Ganti
          </Button>
        </Flex>
      ) : (
        <Combobox.Root
          w="100%"
          key={comboKey}
          collection={customerCollection}
          value={[]}
          onValueChange={({ value: picked }) => {
            if (picked[0]) onChange(picked[0])
          }}
          onInputValueChange={({ inputValue }) => setCustomerSearch(inputValue)}
          openOnClick
        >
          <Combobox.Control
            bg="white" border="1px solid" borderColor={error ? "#DC2626" : "#E2E8F0"} borderRadius="8px"
            px="10px" h="40px" display="flex" alignItems="center"
          >
            <Combobox.Input
              placeholder="Ketik nama nasabah untuk mencari..."
              fontSize="14px" color="#1C2833"
              border="none" outline="none" bg="transparent" flex="1" h="100%"
            />
            <Combobox.IndicatorGroup>
              <Combobox.Trigger color="#64748B" />
            </Combobox.IndicatorGroup>
          </Combobox.Control>
          <Combobox.Positioner>
            <Combobox.Content
              bg="white" border="1px solid" borderColor="#E2E8F0"
              borderRadius="8px" shadow="lg" maxH="220px" overflowY="auto" zIndex={20}
              onScroll={(e: React.UIEvent<HTMLDivElement>) => {
                const el = e.currentTarget
                if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) loadMoreCustomers()
              }}
            >
              <Combobox.Empty px="12px" py="10px" fontSize="14px" color="#64748B">
                {customerLoading ? "Memuat…" : "Nasabah tidak ditemukan"}
              </Combobox.Empty>
              {customerCollection.items.map(item => (
                <Combobox.Item
                  key={item.value} item={item}
                  px="12px" py="9px" cursor="pointer"
                  _hover={{ bg: "#F8FAFC" }} _highlighted={{ bg: "#EFF6FF" }}
                >
                  <Flex align="center" justify="space-between" gap="8px">
                    <Combobox.ItemText fontSize="14px" color="#1C2833">{item.label}</Combobox.ItemText>
                    <Text
                      fontSize="13px" fontWeight="medium" px="6px" py="1px" borderRadius="4px"
                      bg={item.type === "company" ? "#F3E8FF" : "#E5EFF5"}
                      color={item.type === "company" ? "#7E22CE" : "#006397"}
                    >
                      {item.type === "company" ? "Korporat" : "Individu"}
                    </Text>
                  </Flex>
                  <Combobox.ItemIndicator color="#1D4ED8" />
                </Combobox.Item>
              ))}
              {customerLoading && customerCollection.items.length > 0 && (
                <Flex justify="center" py="8px"><Spinner size="sm" color="#64748B" /></Flex>
              )}
            </Combobox.Content>
          </Combobox.Positioner>
        </Combobox.Root>
      )}
    </FField>
  )
}

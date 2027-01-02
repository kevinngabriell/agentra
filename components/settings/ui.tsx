import { Box, Button, Flex, Table, Text } from "@chakra-ui/react"
import { LuCheck } from "react-icons/lu"
import { CardTable } from "@/components/ui/card-table"
import { ErrorAlert } from "@/components/ui/error-alert"

export const lbl = { color: "#111827", fontSize: "15px", fontWeight: "bold" } as const

// Shared table look: light header row, 16px cells, rows become cards when there is no room (CardTable).
export const TH = { px: "16px", py: "12px", fontSize: "14px", fontWeight: "bold", color: "#374151", bg: "#F1F5F9", textAlign: "start" } as const
export const TD = { px: "16px", py: "12px", fontSize: "15px", color: "#111827", borderColor: "#E2E8F0", verticalAlign: "middle" } as const
export const BTN_OUT = { variant: "outline", h: "40px", px: "12px", fontSize: "14px", color: "#111827", borderColor: "#94A3B8", gap: "6px" } as const
export const BTN_DEL = { variant: "outline", h: "40px", px: "12px", fontSize: "14px", color: "#B91C1C", borderColor: "#FCA5A5", gap: "6px" } as const

// Two equal columns on desktop, one on phone. `minmax(0, 1fr)` stops long content from stretching a column.
export const TWO_COL = { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" } as const

export function DataTable({ minW = "760px", children }: { minW?: string; children: React.ReactNode }) {
  return (
    <CardTable below={860} bg="white" border="1px solid" borderColor="#CBD5E1" borderRadius="12px">
      <Table.Root minW={minW} size="md">{children}</Table.Root>
    </CardTable>
  )
}

// Solid tint and dark text so the banner reads at a glance (the old light tint with mid-green text was faint).
export function Toast({ type, message, requestId }: { type: "success" | "error"; message: string; requestId?: string }) {
  const success = type === "success"
  // Errors use the shared box (message + copyable request ID), so every error looks the same app-wide.
  if (!success) return <ErrorAlert status="error" message={message} requestId={requestId} />
  return (
    <Flex
      role={success ? "status" : "alert"} align="center" gap="10px" px="16px" py="12px" borderRadius="8px" border="2px solid"
      bg={success ? "#DCFCE7" : "#FEE2E2"}
      borderColor={success ? "#15803D" : "#B91C1C"}
      shadow="sm"
    >
      <LuCheck size={18} color="#166534" aria-hidden />
      <Text fontSize="15px" fontWeight="semibold" color="#14532D">{message}</Text>
    </Flex>
  )
}

/**
 * A settings card: title, one-line explanation and one "Ubah" action that opens a dialog.
 * The body shows the saved values read-only, so the page is a summary and changes are deliberate.
 */
export function SettingsCard({ title, description, actionLabel, onAction, disabled = false, children }: {
  title: string
  description?: string
  actionLabel?: string
  onAction?: () => void
  disabled?: boolean
  children?: React.ReactNode
}) {
  return (
    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p={{ base: "16px", md: "24px" }}>
      <Flex justify="space-between" align="flex-start" gap="16px" flexWrap="wrap">
        <Box minW={0} flex="1">
          <Text color="#0F172A" fontSize="17px" fontWeight="bold">{title}</Text>
          {description && <Text color="#475569" fontSize="15px" mt="4px" lineHeight="1.5">{description}</Text>}
        </Box>
        {actionLabel && onAction && (
          <Button
            variant="outline" h="44px" px="18px" fontSize="15px" fontWeight="semibold" color="#0D1B3E" borderColor="#94A3B8"
            disabled={disabled} onClick={onAction} flexShrink={0}
          >
            {actionLabel}
          </Button>
        )}
      </Flex>
      {children && <Box mt="16px">{children}</Box>}
    </Box>
  )
}

/** Read-only label / value rows. Each row is a plain list item, so screen readers announce the pairs. */
export function InfoList({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <Flex as="dl" flexDir="column" m={0} borderTop="1px solid" borderColor="#E2E8F0">
      {items.map((it) => (
        <Flex key={it.label} as="div" gap="16px" py="12px" borderBottom="1px solid" borderColor="#E2E8F0"
          flexDir={{ base: "column", sm: "row" }} align={{ base: "flex-start", sm: "center" }}>
          <Text as="dt" w={{ base: "auto", sm: "220px" }} flexShrink={0} color="#475569" fontSize="15px">{it.label}</Text>
          <Text as="dd" m={0} color="#111827" fontSize="15px" fontWeight="semibold" minW={0} wordBreak="break-word">{it.value}</Text>
        </Flex>
      ))}
    </Flex>
  )
}

/** Shown when the value has not been filled in yet. */
export const EMPTY_VALUE = <Text as="span" color="#64748B" fontWeight="normal">Belum diisi</Text>

import { Box, Flex, Table, Text } from "@chakra-ui/react"
import { LuCheck, LuCircle } from "react-icons/lu"

export const lbl = { color: "#111827", fontSize: "15px", fontWeight: "bold" } as const

// Shared table look: light header row, 16px cells, horizontal scroll on narrow screens.
export const TH = { px: "16px", py: "12px", fontSize: "14px", fontWeight: "bold", color: "#374151", bg: "#F1F5F9", textAlign: "start" } as const
export const TD = { px: "16px", py: "12px", fontSize: "15px", color: "#111827", borderColor: "#E2E8F0", verticalAlign: "middle" } as const
export const BTN_OUT = { variant: "outline", h: "40px", px: "12px", fontSize: "14px", color: "#111827", borderColor: "#94A3B8", gap: "6px" } as const
export const BTN_DEL = { variant: "outline", h: "40px", px: "12px", fontSize: "14px", color: "#B91C1C", borderColor: "#FCA5A5", gap: "6px" } as const

// Two equal columns on desktop, one on phone. `minmax(0, 1fr)` stops long content from stretching a column.
export const TWO_COL = { base: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" } as const

export function DataTable({ minW = "760px", children }: { minW?: string; children: React.ReactNode }) {
  return (
    <Box bg="white" border="1px solid" borderColor="#CBD5E1" borderRadius="12px" overflowX="auto">
      <Table.Root minW={minW} size="md">{children}</Table.Root>
    </Box>
  )
}

export function Toast({ type, message }: { type: "success" | "error"; message: string }) {
  return (
    <Flex
      align="center" gap="8px" px="14px" py="10px" borderRadius="8px" border="1px solid"
      bg={type === "success" ? "#F0FDF4" : "#FEF2F2"}
      borderColor={type === "success" ? "#BBF7D0" : "#FECACA"}
    >
      {type === "success"
        ? <LuCheck size={14} color="#16A34A" />
        : <LuCircle size={14} color="#DC2626" />
      }
      <Text fontSize="15px" color={type === "success" ? "#16A34A" : "#DC2626"}>{message}</Text>
    </Flex>
  )
}

"use client"

import { Flex, Text } from "@chakra-ui/react"
import { usePathname } from "next/navigation"
import { FiHelpCircle } from "react-icons/fi"
import { PAGE_INFO, helpUrl } from "@/lib/glossary"

// URL segment (English) -> PAGE_INFO key; PAGE_INFO titles are Indonesian, so they can't be matched directly (FI-13).
const ROUTE_TOPIC: Record<string, string> = {
  dashboard: "Dashboard", customer: "Customer", policies: "Policies", renewals: "Renewals", prospects: "Prospects",
  claims: "Claims", payments: "Premium Billing", commissions: "Commissions", communications: "Communications",
  tasks: "Tasks", "sub-agents": "Sub Agents", my: "Sub Agents", documents: "Documents", reports: "Reports",
  import: "Import Data", settings: "Settings",
}

// Always-visible help for agents who would rather ask than search: opens WhatsApp when
// NEXT_PUBLIC_SUPPORT_WHATSAPP is set (with the current page named in the message), else /help.
export function HelpButton() {
  const pathname = usePathname()
  const segment = pathname.split("/")[2] ?? ""
  const topic = PAGE_INFO[ROUTE_TOPIC[segment] ?? ""]?.title ?? ""
  const href = helpUrl(topic)

  return (
    <Flex
      asChild
      className="no-print"
      position="fixed"
      right="16px"
      bottom={{ base: "84px", md: "24px" }}
      zIndex={25}
      align="center"
      gap="8px"
      minH="52px"
      px="18px"
      borderRadius="full"
      bg="#16A34A"
      color="white"
      boxShadow="0 4px 14px rgba(0,0,0,0.2)"
      _hover={{ bg: "#15803D" }}
    >
      <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer" aria-label="Butuh bantuan? Hubungi kami">
        <FiHelpCircle size={24} aria-hidden="true" />
        <Text fontSize="15px" fontWeight="semibold">Butuh Bantuan?</Text>
      </a>
    </Flex>
  )
}

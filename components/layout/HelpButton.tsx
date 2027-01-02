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
  settings: "Settings",
}

// Form pages with a sticky action bar. There the help button moves into the top-right header on desktop
// (HelpButtonInline) so it no longer floats over the buttons; below lg it floats just above the action bar.
const FORM_ROUTES = [/^\/agentra\/policies\/new\/?$/]

export function isFormPage(pathname: string): boolean {
  return FORM_ROUTES.some((route) => route.test(pathname))
}

function useHelpHref(): string {
  const pathname = usePathname()
  const segment = pathname.split("/")[2] ?? ""
  const topic = PAGE_INFO[ROUTE_TOPIC[segment] ?? ""]?.title ?? ""
  return helpUrl(topic)
}

const ARIA_LABEL = "Butuh bantuan? Hubungi kami"

// Always-visible help for agents who would rather ask than search: opens WhatsApp with the current page
// named in the message.
export function HelpButton() {
  const href = useHelpHref()
  const onForm = isFormPage(usePathname())

  return (
    <Flex
      asChild
      className="no-print"
      position="fixed"
      right="16px"
      bottom={{ base: onForm ? "150px" : "84px", lg: "24px" }}
      display={onForm ? { base: "flex", lg: "none" } : "flex"}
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
      <a href={href} target="_blank" rel="noopener noreferrer" aria-label={ARIA_LABEL}>
        <FiHelpCircle size={24} aria-hidden="true" />
        <Text fontSize="15px" fontWeight="semibold">Butuh Bantuan?</Text>
      </a>
    </Flex>
  )
}

// Header version of the help button, shown only on form pages at desktop width (rendered by TopBar).
export function HelpButtonInline() {
  const href = useHelpHref()
  if (!isFormPage(usePathname())) return null

  return (
    <Flex
      asChild
      className="no-print"
      display={{ base: "none", lg: "flex" }}
      align="center"
      gap="8px"
      h="40px"
      px="14px"
      borderRadius="full"
      bg="#16A34A"
      color="white"
      _hover={{ bg: "#15803D" }}
    >
      <a href={href} target="_blank" rel="noopener noreferrer" aria-label={ARIA_LABEL}>
        <FiHelpCircle size={20} aria-hidden="true" />
        <Text fontSize="14px" fontWeight="semibold">Butuh Bantuan?</Text>
      </a>
    </Flex>
  )
}

"use client"

import { Box } from "@chakra-ui/react"
import { usePathname, useSearchParams } from "next/navigation"
import { TopBar } from "./TopBar"

// First path segment under /agentra -> PAGE_INFO key (lib/glossary.ts). Routes not listed have no TopBar.
const SECTION_TITLE: Record<string, string> = {
  dashboard: "Dashboard", claims: "Claims", commissions: "Commissions", communications: "Communications",
  customer: "Customer", documents: "Documents", import: "Import Data", my: "Portal Sub-Agen",
  payments: "Premium Billing", policies: "Policies", prospects: "Prospects", renewals: "Renewals",
  reports: "Reports", settings: "Settings", "sub-agents": "Sub Agents", tasks: "Tasks",
}

function pageTitle(pathname: string, hasId: boolean): string | undefined {
  const [, , section = "", sub] = pathname.split("/")
  if (section === "policies" && sub) return sub === "new" ? "Tambah Polis Baru" : "Detail Polis"
  if (section === "customer" && sub === "detail") return hasId ? "Detail Nasabah" : "Tambah Nasabah"
  return SECTION_TITLE[section]
}

export function RouteTopBar() {
  const pathname = usePathname()
  const title = pageTitle(pathname, useSearchParams().has("id"))
  if (!title) return null
  return (
    <Box display={{ base: "none", md: "block" }} ml="250px">
      <TopBar title={title} />
    </Box>
  )
}

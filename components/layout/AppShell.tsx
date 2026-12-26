"use client"

import { Box } from "@chakra-ui/react"
import { usePathname } from "next/navigation"
import { Sidebar } from "./Sidebar"
import { MobileHeader } from "./MobileHeader"
import { MobileBottomNav } from "./MobileBottomNav"
import { RouteTopBar } from "./RouteTopBar"

// Printable documents (invoice) render without any navigation chrome.
const CHROMELESS = /\/invoice\/?$/

/**
 * Navigation chrome shared by every /agentra page (FI-09, FF-21). Lives in app/agentra/layout.tsx so it
 * mounts once: navigating between menu items no longer remounts the sidebar or re-fetches notifications.
 * The TopBar title follows the route; pages render only their content wrapper (ml 250px on md+).
 */
export function AppShell() {
  const pathname = usePathname()
  if (CHROMELESS.test(pathname)) return null
  return (
    <Box className="no-print">
      <Sidebar />
      <MobileHeader />
      <MobileBottomNav />
      <RouteTopBar />
    </Box>
  )
}

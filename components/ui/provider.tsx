"use client"

import { ChakraProvider, defaultSystem } from "@chakra-ui/react"
import type { ReactNode } from "react"

// The whole UI is styled with fixed light-theme hex colours, so the app is light-only and
// following the OS dark mode would render dark Chakra surfaces under light-theme text.
// This used to wrap next-themes, which injects an inline <script>; the nonce-based CSP
// (lib/security/csp.ts) blocks that, and it did nothing once the theme was forced to light.
export function Provider({ children }: { children: ReactNode }) {
  return <ChakraProvider value={defaultSystem}>{children}</ChakraProvider>
}

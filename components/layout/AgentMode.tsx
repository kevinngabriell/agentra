"use client"

import { createContext, useContext, useEffect, useState, type ReactNode } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Box, Button, Flex, Skeleton, Text } from "@chakra-ui/react"
import { ensureSession, errorStatus, isPlanLockedError } from "@/lib/api/client"
import { getSubAgent } from "@/lib/api/sub-agents"

export type AgentMode = "unknown" | "main" | "sub-agent"

const AgentModeContext = createContext<AgentMode>("unknown")

export const useAgentMode = () => useContext(AgentModeContext)

export const SUB_AGENT_HOME = "/agentra/my"

/**
 * Tells a sub-agent login from the main agent: /sub-agents/me answers 200 only for a sub-agent, 404 for
 * the main agent (403 ERR_PLAN_005 when the plan has no sub-agents). A sub-agent is kept on its read-only portal; the API enforces the same limit
 * (helpers/access.php), this just spares them pages that would only show 403s.
 *
 * Fails closed (FF-12): only a definitive 404 or plan refusal means "main agent". A timeout, 5xx or offline shows a
 * retry screen instead of briefly exposing the full app to a sub-agent. While the answer is pending a
 * skeleton is shown rather than a blank screen (FI-10).
 */
export function AgentModeProvider({ children }: { children: ReactNode }) {
    const router = useRouter()
    const pathname = usePathname()
    const [mode, setMode] = useState<AgentMode>("unknown")
    const [failed, setFailed] = useState(false)
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        let cancelled = false
        // Loads the access token before any page mounts (it lives in memory, FI-02) and redirects to
        // /login?from=<this page> when there is no session (FI-07, FI-08).
        ensureSession()
            .then(async (ok) => {
                if (!ok || cancelled) return
                await getSubAgent("me")
                if (!cancelled) { setFailed(false); setMode("sub-agent") }
            })
            .catch((err) => {
                if (cancelled) return
                // The API plan-checks this route only for logins that are NOT a sub-agent, so a plan
                // refusal (Starter/Pro company) means main agent too.
                if (errorStatus(err) === 404 || isPlanLockedError(err)) { setFailed(false); setMode("main") }
                else if (errorStatus(err) !== 401) setFailed(true)
            })
        return () => { cancelled = true }
    }, [attempt])

    useEffect(() => {
        if (mode === "sub-agent" && pathname !== SUB_AGENT_HOME) router.replace(SUB_AGENT_HOME)
    }, [mode, pathname, router])

    if (failed && mode === "unknown") {
        return (
            <Flex minH="100vh" align="center" justify="center" direction="column" gap="12px" px="24px" textAlign="center" role="alert">
                <Text fontSize="18px" fontWeight="bold" color="#0F172A">Tidak bisa memuat akun Anda</Text>
                <Text fontSize="15px" color="#475569">Periksa koneksi internet, lalu coba lagi.</Text>
                <Button bg="#0D1B3E" color="white" _hover={{ bg: "#1a2f5c" }} onClick={() => { setFailed(false); setAttempt((n) => n + 1) }}>
                    Coba lagi
                </Button>
            </Flex>
        )
    }

    if (mode === "unknown" || (mode === "sub-agent" && pathname !== SUB_AGENT_HOME)) {
        return (
            <Box minH="100vh" bg="#F4F6F9" aria-busy="true" aria-label="Memuat">
                <Box display={{ base: "none", md: "block" }} position="fixed" top={0} left={0} w="250px" h="100vh" bg="#F8FAFC" borderRight="1px solid" borderColor="#E2E8F0" />
                <Box ml={{ base: 0, md: "250px" }} p="24px">
                    <Skeleton h="32px" w="220px" borderRadius="md" mb="24px" />
                    <Skeleton h="120px" borderRadius="lg" mb="16px" />
                    <Skeleton h="260px" borderRadius="lg" />
                </Box>
            </Box>
        )
    }
    return <AgentModeContext.Provider value={mode}>{children}</AgentModeContext.Provider>
}

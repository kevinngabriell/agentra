"use client"

import { Box, Flex, Separator, Text, IconButton } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { FiSettings } from "react-icons/fi"
import { NotificationBell } from "./NotificationBell"
import { HelpButtonInline } from "./HelpButton"
import { getMyProfile } from "@/lib/api/user"
import { getInitials } from "@/lib/format"
import { PAGE_INFO } from "@/lib/glossary"

export function TopBar({ title }: { title: string }) {
  const pathname = usePathname()
  const info = PAGE_INFO[title]
  const [fetchedName, setFetchedName] = useState("")

  useEffect(() => {
    let active = true
    // An expired session is handled centrally by lib/api/client (redirect to /login);
    // any other failure just leaves the generic name in place.
    getMyProfile()
      .then((u) => { if (active) setFetchedName(u.first_name || u.username || "Agent") })
      .catch(() => {})
    return () => { active = false }
    // Re-read on navigation: the bar stays mounted, and the name may just have been edited (cached call).
  }, [pathname])

  const displayName = fetchedName || "Agent"
  const initials = getInitials(displayName)

  return (
    <Flex align="center" justify="space-between" gap="16px" minH="76px" paddingX="24px" paddingY="12px" borderBottom="1px solid" borderColor="#E2E8F0" bgColor="#FFFFFF">
      <Box minW={0} flex="1">
        <Text as="h1" color="#0F172A" fontSize="22px" fontWeight="bold" lineHeight="1.2">{info?.title ?? title}</Text>
        {info && <Text color="#475569" fontSize="15px" mt="2px">{info.hint}</Text>}
      </Box>
      <Flex align="center" gap="12px" flexShrink={0}>
        <HelpButtonInline />
        <NotificationBell />
        <IconButton
          asChild
          aria-label="Pengaturan"
          title="Pengaturan"
          variant="ghost"
          borderRadius="full"
          w="44px" h="44px"
          _hover={{ bg: "#F1F5F9" }}
        >
          <Link href="/agentra/settings">
            <FiSettings size={22} color="#475569" />
          </Link>
        </IconButton>
        <Separator orientation="vertical" h="24px" />
        <Box maxW={{ base: "140px", xl: "240px" }}>
          <Text color="#0F172A" fontSize="15px" fontWeight="semibold" lineHeight="1.2" truncate title={displayName}>{displayName}</Text>
          <Text color="#475569" fontSize="15px">Agen</Text>
        </Box>
        <Flex w="36px" h="36px" flexShrink={0} borderRadius="full" bg="#1D4ED8" align="center" justify="center" aria-hidden="true">
          <Text color="white" fontSize="15px" fontWeight="bold">{initials}</Text>
        </Flex>
      </Flex>
    </Flex>
  )
}

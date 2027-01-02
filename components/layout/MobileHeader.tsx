"use client"

import { Flex, IconButton } from "@chakra-ui/react"
import { FiLogOut } from "react-icons/fi"
import { Logo } from "@/components/Logo"
import { logout } from "@/lib/auth/logout"
import { NotificationBell } from "./NotificationBell"

export function MobileHeader() {
  // The Sidebar (and its logout) is hidden below lg, so mobile needs its own way out.
  async function handleLogout() {
    await logout()
    // Hard navigation drops every module-level cache of the previous account.
    window.location.replace("/login")
  }

  return (
    <Flex
      display={{ base: "flex", lg: "none" }}
      align="center"
      justify="space-between"
      px="16px"
      py="8px"
      bg="#FFFFFF"
      borderBottom="1px solid"
      borderColor="#E2E8F0"
      position="fixed"
      top={0}
      left={0}
      right={0}
      // Above the help button (25), so the notification panel opened from here is not covered by it.
      zIndex={26}
    >
      <Flex align="center">
        <Logo height={28} />
      </Flex>
      <Flex gap="4px" align="center">
        <NotificationBell />
        <IconButton
          aria-label="Keluar"
          w="44px" h="44px"
          variant="ghost"
          borderRadius="full"
          color="#EF4444"
          _hover={{ bg: "#FEE2E2" }}
          onClick={handleLogout}
        >
          <FiLogOut size={22} />
        </IconButton>
      </Flex>
    </Flex>
  )
}

"use client"

import { useState } from "react"
import { Drawer, IconButton, Portal, VStack } from "@chakra-ui/react"
import Link from "next/link"
import { FiMenu, FiX } from "react-icons/fi"

const LINKS = [
  { href: "/#features", label: "Fitur" },
  { href: "/#how", label: "Cara Kerja" },
  { href: "/#pricing", label: "Harga" },
  { href: "/#faq", label: "Tanya Jawab" },
  { href: "/help", label: "Bantuan" },
]

/** Hamburger menu for the landing header below the md breakpoint, where the inline nav is hidden (FI-34). */
export function MobileNav() {
  const [open, setOpen] = useState(false)
  return (
    <Drawer.Root open={open} onOpenChange={(e) => setOpen(e.open)} placement="end" size="xs">
      <Drawer.Trigger asChild>
        <IconButton aria-label="Buka menu" variant="ghost" size="sm" display={{ base: "inline-flex", md: "none" }} minH="40px" minW="40px">
          <FiMenu size={22} />
        </IconButton>
      </Drawer.Trigger>
      <Portal>
        <Drawer.Backdrop />
        <Drawer.Positioner>
          <Drawer.Content>
            <Drawer.Header justifyContent="space-between">
              <Drawer.Title fontSize="md">Menu</Drawer.Title>
              <Drawer.CloseTrigger asChild position="static">
                <IconButton aria-label="Tutup menu" variant="ghost" size="sm"><FiX size={22} /></IconButton>
              </Drawer.CloseTrigger>
            </Drawer.Header>
            <Drawer.Body>
              <VStack as="nav" aria-label="Navigasi utama" align="stretch" gap={1}>
                {LINKS.map((l) => (
                  <Link key={l.href} href={l.href} onClick={() => setOpen(false)}
                    style={{ padding: "12px 8px", fontSize: "16px", fontWeight: 500, color: "#1F2937", borderBottom: "1px solid #F1F5F9" }}>
                    {l.label}
                  </Link>
                ))}
              </VStack>
            </Drawer.Body>
          </Drawer.Content>
        </Drawer.Positioner>
      </Portal>
    </Drawer.Root>
  )
}

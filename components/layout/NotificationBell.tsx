"use client"

import { Box, Flex, Text } from "@chakra-ui/react"
import { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { FiBell } from "react-icons/fi"
import { getAccessToken } from "@/lib/auth/session"
import {
  getNotifications, markAllNotificationsRead, markNotificationRead,
  type AppNotification, type NotificationType,
} from "@/lib/api/notifications"

const POLL_MS = 60_000

const TYPE_STYLE: Record<NotificationType, { label: string; color: string }> = {
  expiring_today:      { label: "Berakhir hari ini", color: "#DC2626" },
  expiring_week:       { label: "Berakhir minggu ini", color: "#EA580C" },
  policy_lapsed:       { label: "Polis lapsed", color: "#7F1D1D" },
  premium_overdue:     { label: "Premi jatuh tempo", color: "#B45309" },
  commission_received: { label: "Komisi diterima", color: "#16A34A" },
  claim_status:        { label: "Status klaim", color: "#1D4ED8" },
  covernote_due:       { label: "Covernote", color: "#B45309" },
  claim_deadline:      { label: "Batas waktu klaim", color: "#DC2626" },
  endorsement_due:     { label: "Nota endosemen", color: "#B45309" },
  warranty_due:        { label: "Warranty / survei", color: "#C2410C" },
  party_proof_due:     { label: "Bank / leasing", color: "#6D28D9" },
  year_premium_due:    { label: "Premi multi-tahun", color: "#B45309" },
}

const FALLBACK_STYLE = { label: "Notifikasi", color: "#475569" }

/** Only in-app links are followed; a link from the API must never become an open redirect (FI-31). */
function safeLink(link: string | null | undefined): string | null {
  return link && /^\/agentra(\/|\?|$)/.test(link) && !link.includes("\\") ? link : null
}

function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso.replace(" ", "T")).getTime()) / 60_000))
  if (mins < 1) return "baru saja"
  if (mins < 60) return `${mins} mnt lalu`
  if (mins < 1440) return `${Math.round(mins / 60)} jam lalu`
  return `${Math.round(mins / 1440)} hari lalu`
}

export function NotificationBell() {
  const router = useRouter()
  const [open, setOpen]       = useState(false)
  const [items, setItems]     = useState<AppNotification[]>([])
  const [unread, setUnread]   = useState(0)
  const [failed, setFailed]   = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    const token = getAccessToken()
    if (!token) return
    try {
      const feed = await getNotifications(token)
      setItems(feed.items)
      setUnread(feed.unread_count)
      setFailed(false)
    } catch {
      // A session problem is handled centrally; a transient failure just keeps the last feed.
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    const first = setTimeout(load, 0)
    const timer = setInterval(() => { if (document.visibilityState === "visible") load() }, POLL_MS)
    return () => { clearTimeout(first); clearInterval(timer) }
  }, [load])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); buttonRef.current?.focus() } }
    // Move focus into the panel so keyboard and screen-reader users land on the list (FI-20).
    panelRef.current?.focus()
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey) }
  }, [open])

  async function openItem(n: AppNotification) {
    const token = getAccessToken()
    setOpen(false)
    if (token && !n.read_at) {
      setItems((prev) => prev.map((x) => x.notification_id === n.notification_id ? { ...x, read_at: new Date().toISOString() } : x))
      setUnread((c) => Math.max(0, c - 1))
      markNotificationRead(token, n.notification_id).catch(() => load())
    }
    const target = safeLink(n.link)
    if (target) router.push(target)
  }

  async function readAll() {
    const token = getAccessToken()
    if (!token) return
    setItems((prev) => prev.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })))
    setUnread(0)
    markAllNotificationsRead(token).catch(() => load())
  }

  return (
    <Box position="relative" ref={rootRef}>
      <Flex as="button" ref={buttonRef} w="36px" h="36px" align="center" justify="center" borderRadius="full" position="relative"
        aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"} aria-expanded={open} aria-haspopup="true"
        _hover={{ bg: "#F1F5F9" }} onClick={() => { setOpen((o) => !o); if (!open) load() }}>
        <FiBell size={16} color="#64748B" />
        {unread > 0 && (
          <Flex position="absolute" top="2px" right="2px" minW="18px" h="18px" px="4px" borderRadius="full" bg="#DC2626"
            align="center" justify="center" aria-hidden="true">
            <Text color="white" fontSize="11px" fontWeight="bold" lineHeight="1">{unread > 99 ? "99+" : unread}</Text>
          </Flex>
        )}
      </Flex>

      {open && (
        <Box position="absolute" right={0} top="42px" w="360px" maxW="calc(100vw - 32px)" bg="white" border="1px solid" borderColor="#E2E8F0"
          borderRadius="12px" boxShadow="0 10px 30px rgba(15,23,42,0.12)" zIndex={50} overflow="hidden" role="dialog" aria-label="Notifikasi" tabIndex={-1} ref={panelRef} outline="none">
          <Flex px="16px" py="12px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#E2E8F0">
            <Text fontSize="15px" fontWeight="bold" color="#0F172A">Notifikasi</Text>
            {unread > 0 && (
              <Box as="button" fontSize="15px" color="#1D4ED8" fontWeight="medium" onClick={readAll}>Tandai semua dibaca</Box>
            )}
          </Flex>
          <Box maxH="420px" overflowY="auto">
            {items.length === 0 ? (
              <Text px="16px" py="28px" textAlign="center" fontSize="15px" color="#64748B">
                {failed ? "Data notifikasi belum bisa dibuka. Periksa sinyal internet, lalu coba lagi." : "Belum ada notifikasi"}
              </Text>
            ) : items.map((n) => {
              const style = TYPE_STYLE[n.type as NotificationType] ?? FALLBACK_STYLE
              return (
                <Flex as="button" key={n.notification_id} w="100%" textAlign="left" gap="10px" px="16px" py="10px"
                  borderBottom="1px solid" borderColor="#F1F5F9" bg={n.read_at ? "white" : "#F8FAFF"} _hover={{ bg: "#F1F5F9" }}
                  onClick={() => openItem(n)}>
                  <Box mt="5px" w="8px" h="8px" borderRadius="full" flexShrink={0} bg={n.read_at ? "transparent" : style.color} />
                  <Flex flexDir="column" gap="2px" minW={0} flex="1">
                    <Text fontSize="13px" fontWeight="semibold" color={style.color}>{style.label}</Text>
                    <Text fontSize="15px" fontWeight={n.read_at ? "normal" : "semibold"} color="#1C2833">{n.title}</Text>
                    {n.body && <Text fontSize="15px" color="#64748B">{n.body}</Text>}
                    <Text fontSize="15px" color="#64748B">{timeAgo(n.created_at)}</Text>
                  </Flex>
                </Flex>
              )
            })}
          </Box>
        </Box>
      )}
    </Box>
  )
}

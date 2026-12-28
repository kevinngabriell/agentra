"use client"

import { TariffsTab } from "@/components/tariffs/TariffsTab"
import { Box, Button, Flex, Skeleton, Tabs, Text } from "@chakra-ui/react"
import { Fragment, useEffect, useState } from "react"
import { LuUser, LuLock, LuBell, LuBuilding2, LuPackage, LuLandmark, LuCrown } from "react-icons/lu"
import { errorInfo, errorStatus } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import { getMyProfile, type UserProfile } from "@/lib/api/user"
import { AgencyTab } from "@/components/settings/AgencyTab"
import { ProfileTab } from "@/components/settings/ProfileTab"
import { SecurityTab } from "@/components/settings/SecurityTab"
import { NotificationsTab } from "@/components/settings/NotificationsTab"
import { InsurersTab } from "@/components/settings/InsurersTab"
import { MasterProductsTab } from "@/components/settings/MasterProductsTab"
import { SubscriptionTab } from "@/components/settings/SubscriptionTab"

// Two groups: the first is what a new agent needs to start; the second can be filled in later.
const SECTION_GROUPS = [
  {
    title: "Mulai dari sini",
    items: [
      { value: "profile", label: "Data Diri", Icon: LuUser },
      { value: "notifications", label: "Pesan WhatsApp", Icon: LuBell },
      { value: "security", label: "Kata Sandi", Icon: LuLock },
      { value: "agency", label: "Agensi & Rekening", Icon: LuLandmark },
      { value: "subscription", label: "Paket Langganan", Icon: LuCrown },
    ],
  },
  {
    title: "Pengaturan lanjutan",
    items: [
      { value: "insurers", label: "Perusahaan Asuransi", Icon: LuBuilding2 },
      { value: "products", label: "Produk & Komisi", Icon: LuPackage },
      { value: "tariffs", label: "Tarif & Jenis Usaha", Icon: LuPackage },
    ],
  },
]
const ALL_SECTIONS = SECTION_GROUPS.flatMap((g) => g.items)

export default function SettingsPage() {
  const [user, setUser]       = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<{ message: string; requestId?: string } | null>(null)
  // ?tab=subscription (from the plan bar / upgrade dialog) opens that tab directly.
  const [tab, setTab] = useState(() => {
    const t = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab")
    return ALL_SECTIONS.some((x) => x.value === t) ? (t as string) : "profile"
  })

  useEffect(() => {
    // A 401 is handled by lib/api/client (redirect to /login); anything else is shown
    // here instead of logging the user out over e.g. a 500.
    getMyProfile()
      .then(setUser)
      .catch((err: unknown) => { if (errorStatus(err) !== 401) setLoadError(errorInfo(err, "Data profil belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")) })
      .finally(() => setLoading(false))
  }, [])

  return (
    <Box bg="#F4F6F9" minH="100vh">
      <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "96px" }}>
        <Flex p={{ base: "16px", md: "32px" }} flexDir="column" gap="20px">
          <Flex flexDir="column" gap="4px">
            <Text as="h1" color="#0F172A" fontSize={{ base: "22px", md: "26px" }} fontWeight="bold">Pengaturan Akun</Text>
            <Text color="#475569" fontSize="15px">
              Isi bagian &ldquo;Mulai dari sini&rdquo; dulu. Bagian lanjutan boleh dilewati dan diisi kapan saja.
            </Text>
          </Flex>

          {loading ? (
            <Flex flexDir="column" gap="16px">
              <Skeleton h="48px" w="100%" borderRadius="8px" />
              <Skeleton h="320px" borderRadius="12px" />
            </Flex>
          ) : user ? (
            <Tabs.Root
              value={tab}
              onValueChange={(e) => setTab(e.value)}
              variant="line"
              lazyMount
              unmountOnExit
              minW={0}
            >
              <Tabs.List
                gap="0"
                borderBottom="1px solid"
                borderColor="#CBD5E1"
                overflowX="auto"
                overflowY="hidden"
                css={{ scrollbarWidth: "none", "&::-webkit-scrollbar": { display: "none" } }}
              >
                {SECTION_GROUPS.map((group, gi) => (
                  <Fragment key={group.title}>
                    {gi > 0 && <Box w="1px" alignSelf="stretch" bg="#CBD5E1" mx="8px" my="10px" flexShrink={0} aria-hidden />}
                    {group.items.map(({ value, label, Icon }) => (
                      <Tabs.Trigger
                        key={value}
                        value={value}
                        h="48px"
                        px="16px"
                        gap="8px"
                        flexShrink={0}
                        whiteSpace="nowrap"
                        fontSize="15px"
                        fontWeight="semibold"
                        color="#475569"
                        _hover={{ color: "#0D1B3E" }}
                        _selected={{ color: "#0D1B3E", fontWeight: "bold" }}
                        _focusVisible={{ outline: "3px solid #1D4ED8", outlineOffset: "-3px", borderRadius: "8px" }}
                      >
                        <Icon size={18} aria-hidden />
                        {label}
                      </Tabs.Trigger>
                    ))}
                  </Fragment>
                ))}
                <Tabs.Indicator bg="#0D1B3E" h="3px" />
              </Tabs.List>

              <Box pt="24px" minW={0}>
                <Tabs.Content value="profile" p={0}><ProfileTab user={user} onUpdate={setUser} /></Tabs.Content>
                <Tabs.Content value="notifications" p={0}><NotificationsTab /></Tabs.Content>
                <Tabs.Content value="security" p={0}><SecurityTab /></Tabs.Content>
                <Tabs.Content value="agency" p={0}><AgencyTab /></Tabs.Content>
                <Tabs.Content value="subscription" p={0}><SubscriptionTab /></Tabs.Content>
                <Tabs.Content value="insurers" p={0}><InsurersTab /></Tabs.Content>
                <Tabs.Content value="products" p={0}><MasterProductsTab /></Tabs.Content>
                <Tabs.Content value="tariffs" p={0}><TariffsTab /></Tabs.Content>
              </Box>
            </Tabs.Root>
          ) : loadError ? (
            <Flex flexDir="column" gap="12px" align="flex-start">
              <ErrorAlert status="error" message={loadError.message} requestId={loadError.requestId} />
              <Button variant="outline" borderColor="#CBD5E1" onClick={() => window.location.reload()}>
                Coba Lagi
              </Button>
            </Flex>
          ) : null}
        </Flex>
      </Box>
    </Box>
  )
}

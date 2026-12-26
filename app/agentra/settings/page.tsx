"use client"

import { TariffsTab } from "@/components/tariffs/TariffsTab"
import { Box, Button, Flex, Skeleton, Text } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { LuUser, LuLock, LuBell, LuBuilding2, LuPackage, LuLandmark, LuCrown } from "react-icons/lu"
import { errorMessage, errorStatus } from "@/lib/api/client"
import { getMyProfile, type UserProfile } from "@/lib/api/user"
import { AgencyTab } from "@/components/settings/AgencyTab"
import { ProfileTab } from "@/components/settings/ProfileTab"
import { SecurityTab } from "@/components/settings/SecurityTab"
import { NotificationsTab } from "@/components/settings/NotificationsTab"
import { InsurersTab } from "@/components/settings/InsurersTab"
import { MasterProductsTab } from "@/components/settings/MasterProductsTab"
import { SubscriptionTab } from "@/components/settings/SubscriptionTab"

const SECTION_GROUPS = [
  {
    title: "Mulai dari sini",
    note: "Cukup bagian ini untuk mulai memakai Agentra.",
    items: [
      { value: "profile", label: "Data Diri", hint: "Nama dan nomor telepon", Icon: LuUser,
        help: "Isi nama dan nomor telepon Anda. Nama ini akan tampil di halaman Beranda. Setelah selesai, tekan tombol Simpan." },
      { value: "notifications", label: "Pesan WhatsApp", hint: "Pengingat polis akan habis", Icon: LuBell,
        help: "Agentra bisa mengirim pengingat ke WhatsApp Anda, misalnya daftar polis nasabah yang akan habis. Bagian ini boleh dikosongkan dulu, dan bisa diisi kapan saja." },
      { value: "security", label: "Kata Sandi", hint: "Ganti kata sandi masuk", Icon: LuLock,
        help: "Ganti kata sandi jika perlu. Pakai minimal 8 karakter, berisi huruf dan angka. Jika tidak ingin menggantinya, tidak perlu mengisi apa pun." },
      { value: "agency", label: "Agensi & Rekening", hint: "Tampil di invoice nasabah", Icon: LuLandmark,
        help: "Nama agensi dan rekening yang dicetak di invoice, supaya nasabah tahu harus transfer ke mana. Hanya pemilik akun yang bisa mengubahnya." },
      { value: "subscription", label: "Paket Langganan", hint: "Paket dan pembayaran", Icon: LuCrown,
        help: "Lihat paket yang sedang Anda pakai dan berapa polis yang sudah tercatat. Anda bisa pindah ke paket lain kapan saja." },
    ],
  },
  {
    title: "Pengaturan lanjutan",
    note: "Boleh dilewati dulu. Isi nanti jika sudah terbiasa.",
    items: [
      { value: "insurers", label: "Perusahaan Asuransi", hint: "Tempat Anda menjual polis", Icon: LuBuilding2,
        help: "Daftar perusahaan asuransi tempat Anda menjual polis. Cukup ditambahkan satu kali, lalu tinggal dipilih saat Anda mencatat polis baru." },
      { value: "products", label: "Produk & Komisi", hint: "Jenis asuransi dan persen komisi", Icon: LuPackage,
        help: "Daftar produk asuransi yang Anda jual dan persen komisinya. Saat mencatat polis baru, komisi akan terisi otomatis dari sini." },
      { value: "tariffs", label: "Tarif & Jenis Usaha", hint: "Untuk pengguna berpengalaman", Icon: LuPackage,
        help: "Bagian ini untuk pengguna berpengalaman dan boleh dilewati. Isinya daftar tarif resmi, supaya Agentra memberi peringatan jika tarif polis terlalu rendah atau tinggi." },
    ],
  },
]
const ALL_SECTIONS = SECTION_GROUPS.flatMap((g) => g.items)

export default function SettingsPage() {
  const router = useRouter()
  const [user, setUser]       = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  // ?tab=subscription (from the plan bar / upgrade dialog) opens that tab directly.
  const [tab, setTab] = useState(() => {
    const t = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("tab")
    return ALL_SECTIONS.some((x) => x.value === t) ? (t as string) : "profile"
  })
  const current = ALL_SECTIONS.find((x) => x.value === tab) ?? ALL_SECTIONS[0]

  useEffect(() => {

    // A 401 is handled by lib/api/client (redirect to /login); anything else is shown
    // here instead of logging the user out over e.g. a 500.
    getMyProfile()
      .then(setUser)
      .catch((err: unknown) => { if (errorStatus(err) !== 401) setLoadError(errorMessage(err, "Data profil belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")) })
      .finally(() => setLoading(false))
  }, [router])

  return (
    <Box bg="#F4F6F9">

      <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "96px" }}>

        <Flex p={{ base: "16px", md: "32px" }} flexDir="column" gap="24px">
          <Flex flexDir="column" gap="4px" display={{ base: "flex", md: "none" }}>
            <Text color="#1C2833" fontSize="22px" fontWeight="bold">Pengaturan Akun</Text>
            <Text color="#374151" fontSize="15px">Atur data diri, kata sandi, pesan WhatsApp, dan paket langganan Anda</Text>
          </Flex>

          {loading ? (
            <Flex flexDir="column" gap="16px">
              <Skeleton h="44px" w="360px" borderRadius="8px" />
              <Skeleton h="320px" borderRadius="12px" />
            </Flex>
          ) : user ? (
            <Flex flexDir="column" gap="20px" minW={0}>
              {/* Phone: one simple dropdown. Desktop: horizontal tabs above the content. */}
              <Box display={{ base: "block", md: "none" }}>
                <label htmlFor="settings-section" style={{ display: "block", marginBottom: 8, fontSize: 16, fontWeight: 700, color: "#111827" }}>Pilih bagian pengaturan</label>
                <select
                  id="settings-section" value={tab} onChange={(e) => setTab(e.target.value)}
                  style={{ width: "100%", height: 44, fontSize: 15, padding: "0 12px", borderRadius: 10, border: "1px solid #94A3B8", background: "white", color: "#111827" }}
                >
                  {SECTION_GROUPS.map((g) => (
                    <optgroup key={g.title} label={g.title}>
                      {g.items.map((it) => <option key={it.value} value={it.value}>{it.label}</option>)}
                    </optgroup>
                  ))}
                </select>
              </Box>
              <Flex
                as="nav" role="tablist" aria-label="Bagian pengaturan" display={{ base: "none", md: "flex" }}
                gap="4px" overflowX="auto" borderBottom="2px solid" borderColor="#CBD5E1"
              >
                {ALL_SECTIONS.map(({ value, label, Icon }) => {
                  const active = tab === value
                  return (
                    <Flex
                      key={value} as="button" role="tab" aria-selected={active} onClick={() => setTab(value)}
                      align="center" gap="8px" px="16px" h="48px" flexShrink={0} whiteSpace="nowrap"
                      fontSize="15px" fontWeight="bold" cursor="pointer" mb="-2px"
                      color={active ? "#0D1B3E" : "#475569"} bg={active ? "white" : "transparent"}
                      borderTopRadius="10px" border="2px solid" borderBottom="none"
                      borderColor={active ? "#CBD5E1" : "transparent"}
                      borderBottomWidth="2px" borderBottomStyle="solid" borderBottomColor={active ? "#0D1B3E" : "transparent"}
                      _hover={{ color: "#0D1B3E", bg: active ? "white" : "#E2E8F0" }}
                      _focusVisible={{ outline: "3px solid #1D4ED8", outlineOffset: "-3px" }}
                    >
                      <Icon size={18} />
                      {label}
                    </Flex>
                  )
                })}
              </Flex>

              <Box bg="#EFF6FF" border="1px solid" borderColor="#93C5FD" borderRadius="12px" p="16px">
                <Text color="#1E3A8A" fontSize="17px" fontWeight="bold">{current.label}</Text>
                <Text color="#1F2937" fontSize="15px" mt="4px" lineHeight="1.5">{current.help}</Text>
              </Box>

              <Box minW={0}>
                {tab === "profile" && <ProfileTab user={user} onUpdate={setUser} />}
                {tab === "security" && <SecurityTab />}
                {tab === "agency" && <AgencyTab />}
                {tab === "notifications" && <NotificationsTab />}
                {tab === "insurers" && <InsurersTab />}
                {tab === "products" && <MasterProductsTab />}
                {tab === "tariffs" && <TariffsTab />}
                {tab === "subscription" && <SubscriptionTab />}
              </Box>
            </Flex>
          ) : loadError ? (
            <Flex flexDir="column" gap="12px" align="flex-start">
              <Text color="#DC2626" fontSize="15px">{loadError}</Text>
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

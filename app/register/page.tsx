"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Box, Button, Card, Checkbox, Field, Flex, Grid, Heading, Input, InputGroup, SimpleGrid, Text } from "@chakra-ui/react"
import { RegistrationStepper } from "@/components/auth/RegistrationStepper"
import { Header } from "../../components/Header"
import { Logo } from "../../components/Logo"
import { ErrorAlert } from "@/components/ui/error-alert"
import { SearchSelect } from "@/components/ui/search-select"
import { PhoneInput } from "@/components/ui/phone-input"
import { localPhoneDigits, toApiPhone } from "@/lib/format"
import { FaShieldAlt } from "react-icons/fa"
import { FiCheck, FiEye, FiEyeOff, FiLock, FiShield, FiZap, FiMessageCircle } from "react-icons/fi"
import { MdSupportAgent } from "react-icons/md"
import { RegisterAgent } from "@/lib/auth/auth"
import { TERMS_VERSION } from "@/lib/legal"
import { SUPPORT_EMAIL } from "../seo"
import { getWilayahProvinces, getWilayahCities, type ApiWilayahProvince, type ApiWilayahCity } from "@/lib/api/master-wilayah"
import { getPlans, formatPlanPrice, formatBillingCycle, type Plan } from "@/lib/plans/plans"

const REGISTER_DRAFT_KEY = "agentra.register.draft"

// Isi draf di sessionStorage. Tidak berisi password.
type RegisterDraft = {
  currentStep: number
  formData: Record<string, string>
  acceptTerms: boolean
  planId: string | null
}


function TrustIndicators() {
  return (
    <Flex justify="space-between" px="8px" mt="24px">
      <Flex gap="12px" align="center">
        <Flex
          w="36px"
          h="36px"
          borderRadius="full"
          bg="#ECFDF5"
          align="center"
          justify="center"
        >
          <FaShieldAlt size={16} color="#10B981" />
        </Flex>
        <Flex flexDir="column">
          <Text color="#1C2833" fontSize="13px" fontWeight="semibold">Dibuat oleh Movira</Text>
          <Text color="#5D6D7E" fontSize="12px">Software house di Tangerang</Text>
        </Flex>
      </Flex>

      <Flex gap="12px" align="center">
        <Flex
          w="36px"
          h="36px"
          borderRadius="full"
          bg="#FFF7ED"
          align="center"
          justify="center"
        >
          <MdSupportAgent size={18} color="#F97316" />
        </Flex>
        <Flex flexDir="column">
          <Text color="#1C2833" fontSize="13px" fontWeight="semibold">Bantuan via WhatsApp</Text>
          <Text color="#5D6D7E" fontSize="12px">Tanya langsung saat mendaftar</Text>
        </Flex>
      </Flex>

      <Flex gap="12px" align="center">
        <Flex
          w="36px"
          h="36px"
          borderRadius="full"
          bg="#EFF6FF"
          align="center"
          justify="center"
        >
          <FiZap size={16} color="#3B82F6" />
        </Flex>
        <Flex flexDir="column">
          <Text color="#1C2833" fontSize="13px" fontWeight="semibold">3 Langkah</Text>
          <Text color="#5D6D7E" fontSize="12px">Akun, profil, lalu pilih paket</Text>
        </Flex>
      </Flex>
    </Flex>
  )
}

function FeatureCards() {
  return (
    <Grid templateColumns={{ base: "1fr", md: "1fr 1fr 1fr" }} gap="16px" mt="32px">
      {/* Dashboard card */}
      <Box
        borderRadius="16px"
        overflow="hidden"
        position="relative"
        minH="200px"
        bg="linear-gradient(135deg, #0D1B3E 0%, #1a3060 50%, #0f2448 100%)"
        p="24px"
        display="flex"
        flexDir="column"
        justifyContent="flex-end"
      >
        <Box
          position="absolute"
          top="0"
          left="0"
          right="0"
          bottom="0"
          opacity={0.15}
          bgImage="repeating-linear-gradient(0deg, transparent, transparent 30px, rgba(255,255,255,0.05) 30px, rgba(255,255,255,0.05) 31px), repeating-linear-gradient(90deg, transparent, transparent 30px, rgba(255,255,255,0.05) 30px, rgba(255,255,255,0.05) 31px)"
        />
        <Box position="absolute" top="20px" left="20px" right="20px">
          <Flex gap="8px" mb="8px">
            {[1, 2, 3].map((i) => (
              <Box key={i} h="8px" flex="1" bg="rgba(255,255,255,0.2)" borderRadius="4px" />
            ))}
          </Flex>
          <Flex gap="8px">
            <Box flex="2" h="40px" bg="rgba(59,130,246,0.4)" borderRadius="6px" />
            <Box flex="1" h="40px" bg="rgba(255,255,255,0.15)" borderRadius="6px" />
          </Flex>
        </Box>
        <Box position="relative" zIndex={1}>
          <Text fontWeight="bold" fontSize="16px" color="white" mb="4px">
            Dashboard Polis
          </Text>
          <Text fontSize="12px" color="rgba(255,255,255,0.75)">
            Lihat polis, nasabah, dan renewal yang perlu ditindaklanjuti dalam satu tampilan.
          </Text>
        </Box>
      </Box>

      {/* Komisi card */}
      <Box
        borderRadius="16px"
        bg="white"
        p="24px"
        border="1px solid"
        borderColor="#E5E7EB"
        display="flex"
        flexDir="column"
        gap="12px"
      >
        <Flex
          w="44px"
          h="44px"
          borderRadius="12px"
          bg="#ECFDF5"
          align="center"
          justify="center"
        >
          <FiZap size={20} color="#10B981" />
        </Flex>
        <Box>
          <Text fontWeight="bold" fontSize="15px" color="#0D1B3E" mb="6px">
            Catatan Komisi
          </Text>
          <Text fontSize="13px" color="#5D6D7E" lineHeight="1.6">
            Pantau komisi per polis: pending, diterima, atau ada selisih.
          </Text>
        </Box>
      </Box>

      {/* Integrasi WA card */}
      <Box
        borderRadius="16px"
        bg="white"
        p="24px"
        border="1px solid"
        borderColor="#E5E7EB"
        display="flex"
        flexDir="column"
        gap="12px"
      >
        <Flex
          w="44px"
          h="44px"
          borderRadius="12px"
          bg="#EFF6FF"
          align="center"
          justify="center"
        >
          <FiMessageCircle size={20} color="#3B82F6" />
        </Flex>
        <Box>
          <Text fontWeight="bold" fontSize="15px" color="#0D1B3E" mb="6px">
            Pesan WhatsApp
          </Text>
          <Text fontSize="13px" color="#5D6D7E" lineHeight="1.6">
            Kirim pesan renewal ke nasabah lewat WhatsApp dari daftar renewal.
          </Text>
        </Box>
      </Box>
    </Grid>
  )
}

function Step2Form({
  onBack,
  onNext,
  submitting,
  businessName,
  onBusinessNameChange,
  city,
  onCityChange,
  errors,
}: {
  onBack: () => void
  onNext: () => void
  submitting?: boolean
  businessName: string
  onBusinessNameChange: (v: string) => void
  city: string
  onCityChange: (v: string) => void
  errors: Record<string, string>
}) {
  const [provinces, setProvinces] = useState<ApiWilayahProvince[]>([])
  const [provinceCode, setProvinceCode] = useState("")
  const [cityLevel, setCityLevel] = useState<{ parent: string; list: ApiWilayahCity[] } | null>(null)

  useEffect(() => {
    let active = true
    getWilayahProvinces().then((l) => { if (active) setProvinces(l) }).catch(() => {})
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!provinceCode) return
    let active = true
    getWilayahCities(provinceCode)
      .then((list) => { if (active) setCityLevel({ parent: provinceCode, list }) })
      .catch(() => { if (active) setCityLevel({ parent: provinceCode, list: [] }) })
    return () => { active = false }
  }, [provinceCode])

  const cityReady = !!provinceCode && cityLevel?.parent === provinceCode
  const cities = cityReady ? cityLevel.list : []
  const cityLoading = !!provinceCode && !cityReady
  // No province picked, or no city data synced for it: keep a free-text field.
  const cityManual = !provinceCode || (cityReady && cities.length === 0)

  function handleProvince(code: string) {
    setProvinceCode(code)
    onCityChange("")
  }

  return (
    <Card.Root boxShadow="sm" border="1px solid" borderColor="#E5E7EB">
      <Card.Body gap="0" p="32px">
        <Flex gap="8px" flexDir="column" mb="28px">
          <Heading as="h1" color="#001F40" fontWeight="bold" fontSize="22px">
            Lengkapi Profil Agen
          </Heading>
          <Text color="#5D6D7E" fontSize="14px">
            Mohon masukkan rincian profesional Anda untuk proses validasi kemitraan.
          </Text>
        </Flex>

        <Flex flexDir="column" gap="16px" mb="28px">
          <Field.Root required invalid={!!errors.business_name}>
            <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
              Nama Bisnis / Agen <Field.RequiredIndicator />
            </Field.Label>
            <Input
              placeholder="Masukkan nama bisnis atau agensi Anda"
              fontSize="14px"
              value={businessName}
              onChange={(e) => onBusinessNameChange(e.target.value)}
            />
            {errors.business_name && (
              <Field.ErrorText fontSize="12px">{errors.business_name}</Field.ErrorText>
            )}
          </Field.Root>

          <SimpleGrid columns={{ base: 1, md: 2 }} gap="16px">
            <Field.Root>
              <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                Provinsi{" "}
                <Box as="span" fontWeight="normal" color="#9CA3AF">(Opsional)</Box>
              </Field.Label>
              <SearchSelect
                fontSize="14px"
                value={provinceCode}
                onChange={handleProvince}
                placeholder="Pilih Provinsi"
                options={provinces.map((p) => ({ value: p.province_code, label: p.province_name }))}
                clearable
              />
            </Field.Root>

            <Field.Root invalid={!!errors.city}>
              <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                Kota / Kabupaten{" "}
                <Box as="span" fontWeight="normal" color="#9CA3AF">(Opsional)</Box>
              </Field.Label>
              {cityManual ? (
                <Input
                  placeholder="Masukkan nama kota"
                  fontSize="14px"
                  value={city}
                  onChange={(e) => onCityChange(e.target.value)}
                />
              ) : (
                <SearchSelect
                  fontSize="14px"
                  value={cities.find((c) => c.city_name === city)?.city_code ?? ""}
                  onChange={(code) => onCityChange(cities.find((c) => c.city_code === code)?.city_name ?? "")}
                  placeholder="Pilih Kota / Kabupaten"
                  options={cities.map((c) => ({ value: c.city_code, label: c.city_name }))}
                  loading={cityLoading}
                  clearable
                />
              )}
              {errors.city && (
                <Field.ErrorText fontSize="12px">{errors.city}</Field.ErrorText>
              )}
            </Field.Root>
          </SimpleGrid>
        </Flex>

        <Flex justify="space-between" gap="12px">
          <Button
            variant="outline"
            color="#5D6D7E"
            borderColor="#D1D5DB"
            _hover={{ bg: "#F9FAFB" }}
            fontSize="14px"
            px="24px"
            onClick={onBack}
          >
            ← Kembali
          </Button>
          <Button
            backgroundColor="#0D1B3E"
            color="white"
            _hover={{ bg: "#1a2f5c" }}
            fontSize="14px"
            px="24px"
            onClick={onNext}
            disabled={submitting}
            loading={submitting}
            loadingText="Mendaftarkan..."
          >
            Daftar →
          </Button>
        </Flex>
      </Card.Body>
    </Card.Root>
  )
}

function Step2TrustIndicators() {
  return (
    <Flex justify="center" gap="32px" mt="24px">
      <Flex gap="8px" align="center">
        <FiLock size={14} color="#5D6D7E" />
        <Text fontSize="12px" color="#5D6D7E">Data Terenkripsi</Text>
      </Flex>
      <Flex gap="8px" align="center">
        <FiShield size={14} color="#5D6D7E" />
        <Text fontSize="12px" color="#5D6D7E">Dibuat oleh Movira</Text>
      </Flex>
    </Flex>
  )
}

function Step3Form({
  onNext,
  plans,
  loadingPlans,
  plansError,
  onRetryPlans,
  initialPlanId,
}: {
  onNext: (plan: Plan) => void
  plans: Plan[]
  loadingPlans: boolean
  /** True when the plan list could not be loaded (as opposed to loaded-but-empty). */
  plansError?: boolean
  onRetryPlans?: () => void
  /** Plan picked on the landing page's pricing section (?plan=…), preselected here. */
  initialPlanId?: string | null
}) {
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(initialPlanId ?? null)

  return (
    <>
      <Flex flexDir="column" align="center" textAlign="center" mb="32px">
        <Heading as="h1" color="#001F40" fontWeight="bold" fontSize="26px" mb="8px">
          Pilih Paket Langganan Anda
        </Heading>
        <Text color="#5D6D7E" fontSize="14px">
          Tingkatkan efisiensi pengelolaan nasabah dengan paket yang tepat
        </Text>
      </Flex>

      {loadingPlans ? (
        <Grid templateColumns={{ base: "1fr", md: "1fr 1fr 1fr" }} gap="20px" mb="32px">
          {[0, 1, 2].map((i) => (
            <Box key={i} border="2px solid" borderColor="#E5E7EB" borderRadius="16px" p="24px" bg="white" minH="300px">
              <Box w="40%" h="16px" bg="gray.100" borderRadius="md" mb={3} />
              <Box w="60%" h="28px" bg="gray.100" borderRadius="md" mb={4} />
              {[0, 1, 2, 3].map((j) => (
                <Box key={j} w="80%" h="12px" bg="gray.100" borderRadius="md" mb={3} />
              ))}
            </Box>
          ))}
        </Grid>
      ) : plans.length === 0 ? (
        <Flex direction="column" align="center" gap="12px" mb="32px" role={plansError ? "alert" : undefined}>
          <Text color={plansError ? "#B91C1C" : "gray.500"} fontSize="md" textAlign="center">
            {plansError ? "Paket belum bisa dimuat. Periksa koneksi internet Anda, lalu coba lagi." : "Paket tidak tersedia saat ini."}
          </Text>
          {onRetryPlans && <Button variant="outline" onClick={onRetryPlans}>Muat ulang paket</Button>}
        </Flex>
      ) : (
        <Grid templateColumns={{ base: "1fr", md: "1fr 1fr 1fr" }} gap="20px" mb="32px">
          {plans.map((plan, index) => {
            const isSelected = selectedPlanId === plan.plan_id
            const isFeatured = index === 1
            const price = formatPlanPrice(plan.price_idr)
            const period = plan.price_idr ? formatBillingCycle(plan.billing_cycle) : ""

            return (
              <Box
                key={plan.plan_id}
                position="relative"
                border="2px solid"
                borderColor={isFeatured || isSelected ? "#0D1B3E" : "#E5E7EB"}
                borderRadius="16px"
                p="24px"
                bg="white"
                cursor="pointer"
                role="radio" aria-checked={isSelected} tabIndex={0}
                onClick={() => setSelectedPlanId(plan.plan_id)}
                onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setSelectedPlanId(plan.plan_id) } }}
                _hover={{ borderColor: "#0D1B3E", boxShadow: "sm" }}
                transition="all 0.2s"
              >
                {/* No "TERPOPULER" label: there is no data to back that claim. */}
                <Text fontWeight="bold" fontSize="16px" color="#0D1B3E" mb="2px">
                  {plan.name}
                </Text>
                <Text fontSize="12px" color="#5D6D7E" mb="16px">
                  {plan.tagline}
                </Text>

                <Flex align="baseline" gap="4px" mb="20px">
                  <Text fontWeight="bold" fontSize="28px" color="#0D1B3E">
                    {price}
                  </Text>
                  {period && <Text fontSize="13px" color="#5D6D7E">{period}</Text>}
                </Flex>

                <Flex flexDir="column" gap="10px" mb="24px">
                  {plan.features.map((f) => (
                    <Flex key={f.label} gap="8px" align="center">
                      <Box color="#10B981" flexShrink={0}>
                        <FiCheck size={14} />
                      </Box>
                      <Text fontSize="13px" color="#374151">{f.label}</Text>
                    </Flex>
                  ))}
                </Flex>

                <Button
                  w="100%"
                  bg={isFeatured ? "#0D1B3E" : "transparent"}
                  color={isFeatured ? "white" : "#0D1B3E"}
                  border="1px solid"
                  borderColor="#0D1B3E"
                  _hover={{ bg: isFeatured ? "#1a2f5c" : "#EFF6FF" }}
                  fontSize="14px"
                  onClick={(e) => { e.stopPropagation(); setSelectedPlanId(plan.plan_id); onNext(plan) }}
                >
                  Pilih Paket
                </Button>
              </Box>
            )
          })}
        </Grid>
      )}
    </>
  )
}

function PageFooter() {
  return (
    <Box as="footer" bg="white" borderTop="1px solid" borderColor="#E5E7EB" mt="48px">
      <Grid
        templateColumns={{ base: "1fr", md: "2fr 1fr 1fr 1fr" }}
        gap="32px"
        maxW="1200px"
        mx="auto"
        px={{ base: 6, md: 12 }}
        py="48px"
      >
        <Box>
          <Box mb="12px"><Logo height={30} /></Box>
          <Text fontSize="13px" color="#5D6D7E" lineHeight="1.75" maxW="240px">
            CRM untuk agen asuransi umum di Indonesia, dibuat oleh Movira.
          </Text>
        </Box>

        <Box>
          <Text fontWeight="semibold" fontSize="13px" color="#0D1B3E" mb="16px">
            Perusahaan
          </Text>
          {["Tentang Kami", "Karir", "Blog"].map((item) => (
            <Text key={item} fontSize="13px" color="#5D6D7E" mb="10px">
              {item}
            </Text>
          ))}
        </Box>

        <Box>
          <Text fontWeight="semibold" fontSize="13px" color="#0D1B3E" mb="16px">
            Layanan
          </Text>
          {["Manajemen Polis", "CRM Nasabah", "Laporan Penjualan"].map((item) => (
            <Text key={item} fontSize="13px" color="#5D6D7E" mb="10px">
              {item}
            </Text>
          ))}
        </Box>

        <Box>
          <Text fontWeight="semibold" fontSize="13px" color="#0D1B3E" mb="16px">
            Hubungi Kami
          </Text>
          <Text fontSize="13px" color="#5D6D7E" mb="16px">
            {SUPPORT_EMAIL}
          </Text>
          <Flex gap="8px">
            <Button
              asChild
              variant="outline"
              size="sm"
              w="36px"
              h="36px"
              p={0}
              borderRadius="full"
              borderColor="#D1D5DB"
              color="#5D6D7E"
              _hover={{ borderColor: "#0D1B3E", color: "#0D1B3E" }}
            >
              <a href="https://getmovira.com/agentra" target="_blank" rel="noopener noreferrer" aria-label="Agentra di situs Movira">
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <line x1="2" y1="12" x2="22" y2="12" />
                <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
              </svg>
              </a>
            </Button>
            <Button
              asChild
              variant="outline"
              size="sm"
              w="36px"
              h="36px"
              p={0}
              borderRadius="full"
              borderColor="#D1D5DB"
              color="#5D6D7E"
              _hover={{ borderColor: "#0D1B3E", color: "#0D1B3E" }}
            >
              <a href={`mailto:${SUPPORT_EMAIL}`} aria-label={`Kirim email ke ${SUPPORT_EMAIL}`}>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
                <polyline points="22,6 12,13 2,6" />
              </svg>
              </a>
            </Button>
          </Flex>
        </Box>
      </Grid>

      <Box borderTop="1px solid" borderColor="#F3F4F6" py="16px">
        <Text textAlign="center" fontSize="12px" color="#9CA3AF">
          © {new Date().getFullYear()} Agentra. Seluruh Hak Cipta Dilindungi.
        </Text>
      </Box>
    </Box>
  )
}

// Bump when /terms or /privacy change materially; sent with the registration as proof of what was accepted.

export default function Register() {
  const router = useRouter()

  const [showPassword, setShowPassword] = useState(false)
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false)
  const [currentStep, setCurrentStep] = useState(0)
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [loadingPlans, setLoadingPlans] = useState(true)
  const [plansError, setPlansError] = useState(false)
  const [plansAttempt, setPlansAttempt] = useState(0)
  const [loading, setLoading] = useState(false)
  // Stays true after a successful registration so the plan buttons remain disabled until the redirect.
  const [registered, setRegistered] = useState(false)
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [alert, setAlert] = useState<{ status: "success" | "error"; message: string; requestId?: string } | null>(null)
  // Email/nomor sudah terdaftar (ERR_AUTH_010): akun dari percobaan sebelumnya masih bisa dilanjutkan di halaman OTP.
  const [existingAccountEmail, setExistingAccountEmail] = useState<string | null>(null)
  // Read once on mount (window, not useSearchParams, so the page needs no Suspense boundary).
  const [initialPlanId] = useState(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("plan"),
  )

  useEffect(() => {
    let active = true
    getPlans()
      .then((p) => { if (active) { setPlans(p); setPlansError(false) } })
      .catch(() => { if (active) setPlansError(true) })
      .finally(() => { if (active) setLoadingPlans(false) })
    return () => { active = false }
  }, [plansAttempt])

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    password_confirmation: "",
    phone: "",
    business_name: "",
    city: "",
  })

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  // Draf pendaftaran disimpan di sessionStorage supaya tidak hilang kalau halaman di-refresh atau ditutup sebelum
  // akun dibuat. Password tidak pernah disimpan. Draf dibersihkan saat akun berhasil dibuat atau saat Batal.
  const [draftReady, setDraftReady] = useState(false)
  const [draftPlanId, setDraftPlanId] = useState<string | null>(null)

  // Dibaca setelah mount (bukan saat render pertama), supaya hasil server dan klien tetap sama.
  // Memang perlu setState di effect: draf hanya ada di browser, jadi tidak bisa dibaca saat render server.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(REGISTER_DRAFT_KEY)
      if (raw) {
        const draft = JSON.parse(raw) as RegisterDraft
        setFormData((prev) => ({ ...prev, ...draft.formData, password: "", password_confirmation: "" }))
        setAcceptTerms(!!draft.acceptTerms)
        setDraftPlanId(draft.planId ?? null)
        // Langkah 0-2 saja: langkah setelah akun dibuat (OTP, pembayaran) tidak disimpan di sini.
        if (draft.currentStep >= 0 && draft.currentStep <= 2) setCurrentStep(draft.currentStep)
      }
    } catch {
      // Draf rusak: abaikan dan mulai dari awal.
    }
    setDraftReady(true)
  }, [])
  /* eslint-enable react-hooks/set-state-in-effect */

  // Paket aktif: pilihan di sesi ini, atau paket dari draf yang dicocokkan dengan daftar paket.
  const effectivePlan = selectedPlan ?? plans.find((p) => p.plan_id === draftPlanId) ?? null

  useEffect(() => {
    if (!draftReady || registered) return
    const draft: RegisterDraft = {
      currentStep,
      formData: { ...formData, password: "", password_confirmation: "" },
      acceptTerms,
      planId: effectivePlan?.plan_id ?? draftPlanId,
    }
    try {
      sessionStorage.setItem(REGISTER_DRAFT_KEY, JSON.stringify(draft))
    } catch {
      // Penyimpanan penuh atau diblokir browser: pendaftaran tetap bisa dilanjutkan tanpa draf.
    }
  }, [draftReady, registered, currentStep, formData, acceptTerms, effectivePlan, draftPlanId])

  function clearRegisterDraft() {
    try {
      sessionStorage.removeItem(REGISTER_DRAFT_KEY)
    } catch {
      // Tidak ada yang perlu dibersihkan.
    }
  }

  const setField = (field: keyof typeof formData) => (value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (fieldErrors[field]) {
      setFieldErrors((prev) => { const next = { ...prev }; delete next[field]; return next })
    }
  }

  function validateStep0(): boolean {
    const errs: Record<string, string> = {}
    if (!formData.name.trim()) errs.name = "Nama wajib diisi"
    if (!formData.email.trim()) {
      errs.email = "Email wajib diisi"
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errs.email = "Format email tidak valid"
    }
    if (!formData.password) {
      errs.password = "Password wajib diisi"
    } else if (formData.password.length < 8) {
      errs.password = "Min 8 karakter"
    } else if (!/[A-Za-z]/.test(formData.password) || !/[0-9]/.test(formData.password)) {
      errs.password = "Harus mengandung huruf dan angka"
    }
    if (!formData.password_confirmation) {
      errs.password_confirmation = "Konfirmasi password wajib diisi"
    } else if (formData.password !== formData.password_confirmation) {
      errs.password_confirmation = "Konfirmasi password tidak cocok"
    }
    if (!formData.phone.trim()) {
      errs.phone = "Nomor telepon wajib diisi"
    } else {
      if (!/^8\d{8,11}$/.test(localPhoneDigits(formData.phone))) {
        errs.phone = "Nomor telepon tidak valid. Contoh: 811-4411-307"
      }
    }
    if (!acceptTerms) errs.terms = "Anda harus menyetujui Syarat & Ketentuan dan Kebijakan Privasi"
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  function validateStep1(): boolean {
    const errs: Record<string, string> = {}
    if (!formData.business_name.trim()) errs.business_name = "Nama bisnis wajib diisi"
    setFieldErrors(errs)
    return Object.keys(errs).length === 0
  }

  const onRegister = async (planOverride?: Plan) => {
    const planToUse = planOverride ?? effectivePlan
    if (loading || registered) return
    try {
      setLoading(true)
      setAlert(null)
      setExistingAccountEmail(null)
      await RegisterAgent({
        name: formData.name.trim(),
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        password_confirmation: formData.password_confirmation,
        phone: toApiPhone(formData.phone),
        whatsapp_number: toApiPhone(formData.phone),
        business_name: formData.business_name.trim(),
        city: formData.city.trim(),
        plan: planToUse?.plan_id ?? "",
        terms_version: TERMS_VERSION,
      })
      setRegistered(true)
      clearRegisterDraft()
      const emailForOtp = formData.email.trim().toLowerCase()
      setAlert({
        status: "success",
        message: "Akun berhasil dibuat! Kode verifikasi telah dikirim ke WhatsApp Anda. Anda akan diarahkan ke halaman verifikasi...",
      })
      // amount: harga paket untuk ditampilkan di halaman verifikasi bila server tidak mengirim rincian transfer.
      const amount = planToUse?.price_idr ?? 0
      const amountQuery = amount > 0 ? `&amount=${amount}` : ""
      setTimeout(() => router.push(`/verify-account?email=${encodeURIComponent(emailForOtp)}${amountQuery}`), 2500)
    } catch (err: unknown) {
      const errors = (err as { errors?: Record<string, string> })?.errors
      if ((err as { code?: string })?.code === "ERR_AUTH_010") setExistingAccountEmail(formData.email.trim().toLowerCase())
      if (errors && Object.keys(errors).length > 0) {
        // The API names fields by its own keys; show them on the field that holds them (whatsapp_number is the phone input).
        const mapped: Record<string, string> = {}
        for (const [k, v] of Object.entries(errors)) mapped[k === "whatsapp_number" ? "phone" : k] = v
        setFieldErrors(mapped)
        // Urutan langkah: 0 Paket, 1 Akun, 2 Profil. Pindah ke langkah paling awal yang punya error.
        const stepOf = (k: string) => (k === "plan" ? 0 : ["business_name", "city"].includes(k) ? 2 : 1)
        setCurrentStep(Math.min(...Object.keys(mapped).map(stepOf)))
      }
      setAlert({
        status: "error",
        message: err instanceof Error && err.message ? err.message : "Pendaftaran gagal. Silakan coba lagi.",
        requestId: (err as { requestId?: string })?.requestId,
      })
    }
    setLoading(false)
  }

  return (
    <Box backgroundColor="#FAF9FC" minH="100vh">
      <Header />
      <Box py="48px">
        <Flex direction="column" maxW={currentStep === 0 ? "960px" : "640px"} mx="auto" px="16px" transition="max-width 0.3s">
          <RegistrationStepper currentStep={currentStep} />

          {alert && (
            <ErrorAlert status={alert.status} message={alert.message} requestId={alert.requestId} />
          )}

          {existingAccountEmail && (
            <Card.Root boxShadow="sm" border="1px solid" borderColor="#BFDBFE" bg="#F0F7FF" mb="20px">
              <Card.Body gap="12px" p="20px">
                <Text fontWeight="semibold" color="#001F40" fontSize="15px">Sudah pernah mendaftar?</Text>
                <Text fontSize="14px" color="#004B73" lineHeight="1.6">
                  Email atau nomor WhatsApp ini sudah terdaftar. Jika pendaftaran sebelumnya belum selesai, lanjutkan verifikasi dengan kode WhatsApp, tanpa mengisi ulang data.
                </Text>
                <Flex gap="12px" wrap="wrap">
                  <Button asChild backgroundColor="#0D1B3E" color="#FFFFFF" _hover={{ bg: "#1a2f5c" }} fontSize="14px" borderRadius="8px">
                    <Link href={`/verify-account?email=${encodeURIComponent(existingAccountEmail)}`}>Lanjutkan verifikasi</Link>
                  </Button>
                  <Button asChild variant="outline" borderColor="#D1D5DB" color="#0D1B3E" _hover={{ bg: "#F9FAFB" }} fontSize="14px" borderRadius="8px">
                    <Link href="/login">Masuk</Link>
                  </Button>
                </Flex>
              </Card.Body>
            </Card.Root>
          )}

          {currentStep === 1 && (
            <>
              <Card.Root boxShadow="sm" border="1px solid" borderColor="#E5E7EB">
                <Card.Body gap="0" p="32px">
                  <Flex gap="8px" flexDir="column" mb="28px">
                    <Heading as="h1" color="#001F40" fontWeight="bold" fontSize="22px">
                      Daftar Akun Agentra
                    </Heading>
                    <Text color="#5D6D7E" fontSize="14px">
                      Lengkapi detail akun untuk memulai CRM asuransi umum Anda. Pendaftaran dilakukan dalam tiga langkah.
                    </Text>
                  </Flex>

                  <SimpleGrid columns={{ base: 1, md: 2 }} gap="16px" mb="20px">
                    <Field.Root required invalid={!!fieldErrors.name}>
                      <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                        Nama Lengkap <Field.RequiredIndicator />
                      </Field.Label>
                      <Input
                        placeholder="Masukkan nama sesuai KTP"
                        fontSize="14px"
                        value={formData.name}
                        onChange={(e) => setField("name")(e.target.value)}
                      />
                      {fieldErrors.name && (
                        <Field.ErrorText fontSize="12px">{fieldErrors.name}</Field.ErrorText>
                      )}
                    </Field.Root>

                    <Field.Root required invalid={!!fieldErrors.email}>
                      <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                        Alamat Email <Field.RequiredIndicator />
                      </Field.Label>
                      <Input
                        type="email"
                        placeholder="contoh@email.com"
                        fontSize="14px"
                        value={formData.email}
                        onChange={(e) => setField("email")(e.target.value)}
                      />
                      {fieldErrors.email && (
                        <Field.ErrorText fontSize="12px">{fieldErrors.email}</Field.ErrorText>
                      )}
                    </Field.Root>

                    <Field.Root required invalid={!!fieldErrors.password}>
                      <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                        Kata Sandi <Field.RequiredIndicator />
                      </Field.Label>
                      <InputGroup
                        width="100%"
                        endElement={
                          <button
                            type="button"
                            aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                            aria-pressed={showPassword}
                            onClick={() => setShowPassword((v) => !v)}
                            style={{ color: "#9CA3AF", display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer" }}
                          >
                            {showPassword ? <FiEyeOff size={16} /> : <FiEye size={16} />}
                          </button>
                        }
                      >
                        <Input
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="Min. 8 karakter"
                          fontSize="14px"
                          value={formData.password}
                          onChange={(e) => setField("password")(e.target.value)}
                        />
                      </InputGroup>
                      {fieldErrors.password && (
                        <Field.ErrorText fontSize="12px">{fieldErrors.password}</Field.ErrorText>
                      )}
                    </Field.Root>

                    <Field.Root required invalid={!!fieldErrors.password_confirmation}>
                      <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                        Konfirmasi Kata Sandi <Field.RequiredIndicator />
                      </Field.Label>
                      <InputGroup
                        width="100%"
                        endElement={
                          <button
                            type="button"
                            aria-label={showPasswordConfirm ? "Sembunyikan password" : "Tampilkan password"}
                            aria-pressed={showPasswordConfirm}
                            onClick={() => setShowPasswordConfirm((v) => !v)}
                            style={{ color: "#9CA3AF", display: "flex", alignItems: "center", justifyContent: "center", background: "none", border: "none", cursor: "pointer" }}
                          >
                            {showPasswordConfirm ? <FiEyeOff size={16} /> : <FiEye size={16} />}
                          </button>
                        }
                      >
                        <Input
                          type={showPasswordConfirm ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="Ulangi kata sandi"
                          fontSize="14px"
                          value={formData.password_confirmation}
                          onChange={(e) => setField("password_confirmation")(e.target.value)}
                        />
                      </InputGroup>
                      {fieldErrors.password_confirmation && (
                        <Field.ErrorText fontSize="12px">{fieldErrors.password_confirmation}</Field.ErrorText>
                      )}
                    </Field.Root>

                    <Field.Root required invalid={!!fieldErrors.phone} gridColumn={{ md: "span 2" }}>
                      <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                        Nomor WhatsApp / Telepon <Field.RequiredIndicator />
                      </Field.Label>
                      <PhoneInput fontSize="14px" value={formData.phone} onChange={setField("phone")} />
                      {fieldErrors.phone && (
                        <Field.ErrorText fontSize="12px">{fieldErrors.phone}</Field.ErrorText>
                      )}
                    </Field.Root>
                  </SimpleGrid>

                  <Flex
                    backgroundColor="#F0F7FF"
                    p="16px"
                    borderRadius="8px"
                    borderColor="#CCE5FF"
                    border="1px solid"
                    alignItems="flex-start"
                    gap="12px"
                    mb="28px"
                  >
                    <Box mt="2px" color="#3B82F6" flexShrink={0}>
                      <FiShield size={16} />
                    </Box>
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" fontWeight="semibold" color="#004D77">
                        Keamanan Data
                      </Text>
                      <Text fontSize="13px" color="#004B73" lineHeight="1.6">
                        Data Anda dilindungi dengan enkripsi standar industri dan hanya digunakan untuk keperluan verifikasi akun Agentra.
                      </Text>
                    </Flex>
                  </Flex>

                  <Field.Root required invalid={!!fieldErrors.terms} mb="24px">
                    <Checkbox.Root
                      checked={acceptTerms}
                      onCheckedChange={(e) => {
                        setAcceptTerms(!!e.checked)
                        if (fieldErrors.terms) setFieldErrors((prev) => { const next = { ...prev }; delete next.terms; return next })
                      }}
                    >
                      <Checkbox.HiddenInput />
                      <Checkbox.Control />
                      <Checkbox.Label fontSize="14px" color="#1C2833" lineHeight="1.5">
                        Saya menyetujui{" "}
                        <Link href="/terms" target="_blank" style={{ color: "#006397", textDecoration: "underline" }}>Syarat &amp; Ketentuan</Link>
                        {" "}dan{" "}
                        <Link href="/privacy" target="_blank" style={{ color: "#006397", textDecoration: "underline" }}>Kebijakan Privasi</Link>
                        {" "}Agentra. <Field.RequiredIndicator />
                      </Checkbox.Label>
                    </Checkbox.Root>
                    {fieldErrors.terms && <Field.ErrorText fontSize="12px">{fieldErrors.terms}</Field.ErrorText>}
                  </Field.Root>

                  <Flex justify="flex-end" gap="12px">
                    <Button
                      variant="outline"
                      color="#5D6D7E"
                      borderColor="#D1D5DB"
                      _hover={{ bg: "#F9FAFB" }}
                      fontSize="14px"
                      px="24px"
                      onClick={() => { clearRegisterDraft(); router.push("/login") }}
                    >
                      Batal
                    </Button>
                    <Button
                      backgroundColor="#0D1B3E"
                      color="white"
                      _hover={{ bg: "#1a2f5c" }}
                      fontSize="14px"
                      px="24px"
                      onClick={() => { if (validateStep0()) setCurrentStep(2) }}
                    >
                      Lanjutkan →
                    </Button>
                  </Flex>
                </Card.Body>
              </Card.Root>

              <TrustIndicators />
              <FeatureCards />
            </>
          )}

          {currentStep === 0 && (
            <Step3Form
              onNext={(plan) => {
                setSelectedPlan(plan)
                setCurrentStep(1)
              }}
              plans={plans}
              loadingPlans={loadingPlans}
              plansError={plansError}
              onRetryPlans={() => { setLoadingPlans(true); setPlansAttempt((n) => n + 1) }}
              initialPlanId={selectedPlan?.plan_id ?? draftPlanId ?? initialPlanId}
            />
          )}

          {currentStep === 2 && (
            <>
              <Step2Form
                onBack={() => setCurrentStep(1)}
                onNext={() => { if (validateStep1()) onRegister() }}
                submitting={loading || registered}
                businessName={formData.business_name}
                onBusinessNameChange={setField("business_name")}
                city={formData.city}
                onCityChange={setField("city")}
                errors={fieldErrors}
              />
              <Step2TrustIndicators />
            </>
          )}
        </Flex>
      </Box>
      <PageFooter />
    </Box>
  )
}

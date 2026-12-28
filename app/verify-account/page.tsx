"use client"

import { Alert, Box, Button, Card, Field, Flex, Input, Text, chakra } from "@chakra-ui/react"
import { useEffect, useState, useSyncExternalStore } from "react"
import NextLink from "next/link"
import { useRouter } from "next/navigation"
import { FiCheck, FiCheckCircle, FiCopy, FiMessageCircle } from "react-icons/fi"
import { Header } from "@/components/Header"
import { OtpPinInput } from "@/components/auth/OtpPinInput"
import { RegistrationStepper } from "@/components/auth/RegistrationStepper"
import { ResendVerification, VerifyAccount } from "@/lib/auth/auth"
import type { ApiBankTransfer } from "@/lib/api/subscription"
import { formatPlanPrice } from "@/lib/plans/plans"
import { MOVIRA_BANK_ACCOUNT } from "@/lib/payment/movira-bank"

const RESEND_COOLDOWN_SECONDS = 60
const OTP_LENGTH = 6
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Langkah 4 (verifikasi) dan 5 (pembayaran) dari stepper pendaftaran.
const STEP_VERIFY = 3
const STEP_PAYMENT = 4

// Halaman OTP untuk akun baru (AC-31). Email dibaca dari ?email=, seperti halaman login membaca ?from=
// lewat window.location, supaya tidak perlu Suspense boundary.
export default function VerifyAccountPage() {
    const router = useRouter()
    // ?email= prefills the field until the user types. The server snapshot is empty, so hydration matches.
    const emailFromUrl = useSyncExternalStore(
        () => () => {},
        () => (new URLSearchParams(window.location.search).get("email") ?? "").trim(),
        () => "",
    )
    const [typedEmail, setEmail] = useState<string | null>(null)
    const email = typedEmail ?? emailFromUrl
    const [otp, setOtp] = useState<string[]>(() => Array(OTP_LENGTH).fill(""))
    const otpCode = otp.join("")
    const [loading, setLoading] = useState(false)
    const [resending, setResending] = useState(false)
    const [cooldown, setCooldown] = useState(0)
    const [alert, setAlert] = useState<{ status: "success" | "error"; message: string } | null>(null)
    const [emailError, setEmailError] = useState<string | undefined>()
    const [otpError, setOtpError] = useState<string | undefined>()
    // Kode ditolak server: kotak OTP ditandai merah sampai pengguna mengubah isinya.
    const [codeRejected, setCodeRejected] = useState(false)
    const [payment, setPayment] = useState<ApiBankTransfer | null>(null)
    // Paket berbayar tapi server tidak mengirim rincian transfer: tampilkan rekening default Movira.
    const [paymentFallback, setPaymentFallback] = useState(false)
    // Harga paket dari ?amount= (diisi halaman daftar). Hanya untuk tampilan; nominal resmi ada di server.
    const [fallbackAmount] = useState(() =>
        typeof window === "undefined" ? 0 : Number(new URLSearchParams(window.location.search).get("amount")) || 0,
    )

    useEffect(() => {
        if (cooldown <= 0) return
        const t = setTimeout(() => setCooldown((s) => s - 1), 1000)
        return () => clearTimeout(t)
    }, [cooldown])

    function validate(): boolean {
        let ok = true
        if (!email.trim() || !EMAIL_PATTERN.test(email.trim())) {
            setEmailError("Format email tidak valid")
            ok = false
        } else setEmailError(undefined)
        if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(otpCode)) {
            setOtpError(`Kode terdiri dari ${OTP_LENGTH} digit`)
            ok = false
        } else setOtpError(undefined)
        return ok
    }

    async function handleVerify(e: React.SyntheticEvent) {
        e.preventDefault()
        setAlert(null)
        if (!validate()) return
        setLoading(true)
        try {
            const result = await VerifyAccount({ email: email.trim(), otp: otpCode })
            if (result.payment) {
                // Paid plan: stay here so the transfer details can be read and copied.
                setPayment(result.payment)
                setLoading(false)
                return
            }
            if (result.account_status !== "verified") {
                setPaymentFallback(true)
                setLoading(false)
                return
            }
            if (result.account_status === "verified") {
                setAlert({ status: "success", message: "Kode benar. Silakan masuk untuk melanjutkan." })
                setTimeout(() => router.replace("/login"), 3000)
                return
            }
            setAlert({ status: "success", message: "Kode benar. Akun aktif setelah pembayaran dikonfirmasi. Hubungi kami untuk instruksi pembayaran." })
            setLoading(false)
        } catch (err: unknown) {
            setCodeRejected(true)
            setAlert({ status: "error", message: err instanceof Error && err.message ? err.message : "Verifikasi gagal. Silakan coba lagi." })
            setLoading(false)
        }
    }

    async function handleResend() {
        setAlert(null)
        if (!email.trim() || !EMAIL_PATTERN.test(email.trim())) {
            setEmailError("Isi email akun Anda terlebih dahulu")
            return
        }
        setEmailError(undefined)
        setResending(true)
        try {
            await ResendVerification(email.trim())
            setAlert({ status: "success", message: "Jika akun ini menunggu verifikasi, kode baru telah dikirim ke WhatsApp Anda." })
            setCooldown(RESEND_COOLDOWN_SECONDS)
        } catch (err: unknown) {
            setAlert({ status: "error", message: err instanceof Error && err.message ? err.message : "Gagal mengirim ulang kode." })
        } finally {
            setResending(false)
        }
    }

    const isPaymentStep = !!payment || paymentFallback

    return (
        <Box backgroundColor="#FAF9FC" minH="100vh">
            <Header />
            <Box py="48px">
                <Flex direction="column" maxW="640px" mx="auto" px="16px">
                    <RegistrationStepper currentStep={isPaymentStep ? STEP_PAYMENT : STEP_VERIFY} />

                    {alert && (
                        <Alert.Root status={alert.status} mb="20px" borderRadius="8px" w="100%"
                            backgroundColor={alert.status === "error" ? "#FEE2E2" : "#DCFCE7"}
                            color={alert.status === "error" ? "#991B1B" : "#166534"}>
                            <Alert.Indicator />
                            <Alert.Description fontSize="14px">{alert.message}</Alert.Description>
                        </Alert.Root>
                    )}

                    <Card.Root boxShadow="sm" border="1px solid" borderColor="#E5E7EB">
                        <Card.Body gap="0" p={{ base: "24px", md: "32px" }}>
                            {payment ? (
                                <PaymentDetails
                                    bankName={payment.bank_name}
                                    accountNumber={payment.account_number}
                                    accountName={payment.account_name}
                                    amount={formatPlanPrice(payment.amount)}
                                    transferNote={payment.transfer_note}
                                    footnote="Instruksi ini juga kami kirim ke WhatsApp Anda. Akun aktif setelah pembayaran dikonfirmasi."
                                />
                            ) : paymentFallback ? (
                                <PaymentDetails
                                    bankName={MOVIRA_BANK_ACCOUNT.bankName}
                                    accountNumber={MOVIRA_BANK_ACCOUNT.accountNumber}
                                    accountName={MOVIRA_BANK_ACCOUNT.accountHolder}
                                    amount={fallbackAmount > 0 ? formatPlanPrice(fallbackAmount) : undefined}
                                    footnote="Berita transfer belum tersedia di halaman ini. Hubungi tim Movira sebelum transfer."
                                />
                            ) : (
                                <>
                                    <Flex direction="column" align="center" gap="8px" mb="24px" textAlign="center">
                                        <Flex w="56px" h="56px" borderRadius="full" bg="#ECFDF5" align="center" justify="center" mb="4px">
                                            <FiMessageCircle size={26} color="#10B981" />
                                        </Flex>
                                        <Text as="h1" color="#001F40" fontSize="19px" fontWeight="bold">Verifikasi nomor WhatsApp Anda</Text>
                                        <Text color="#5D6D7E" fontSize="13px" lineHeight="1.6">
                                            Masukkan kode {OTP_LENGTH} digit yang kami kirim ke WhatsApp Anda.
                                        </Text>
                                        <Box px="14px" py="5px" bg="#F0FDF4" borderRadius="full" border="1px solid" borderColor="#D1FAE5">
                                            <Text fontSize="12px" color="#065F46" fontWeight="medium">Kode berlaku 10 menit</Text>
                                        </Box>
                                    </Flex>

                                    <chakra.form display="flex" gap="20px" flexDir="column" w="100%" onSubmit={handleVerify} noValidate>
                                        <Field.Root invalid={!!emailError}>
                                            <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">Email akun</Field.Label>
                                            <Input type="email" autoComplete="email" value={email}
                                                onChange={(e) => setEmail(e.target.value)}
                                                h="44px" bg="white" borderRadius="6px" borderColor="#D1D5DB"
                                                _focus={{ borderColor: "#0D1B3E", boxShadow: "0 0 0 1px #0D1B3E" }} />
                                            {emailError && <Field.ErrorText>{emailError}</Field.ErrorText>}
                                        </Field.Root>

                                        <Field.Root invalid={!!otpError || codeRejected}>
                                            <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">Kode verifikasi</Field.Label>
                                            <OtpPinInput
                                                label="Kode verifikasi"
                                                value={otp}
                                                invalid={!!otpError || codeRejected}
                                                disabled={loading}
                                                autoFocus
                                                onChange={(next) => {
                                                    setOtp(next)
                                                    setOtpError(undefined)
                                                    setCodeRejected(false)
                                                }}
                                            />
                                            {otpError && <Field.ErrorText>{otpError}</Field.ErrorText>}
                                        </Field.Root>

                                        <Button type="submit" loading={loading} disabled={loading || resending}
                                            h="48px" w="100%" borderRadius="8px" backgroundColor="#0D1B3E" color="#FFFFFF"
                                            _hover={{ bg: "#1a2f5c" }} fontSize="14px">
                                            Verifikasi
                                        </Button>
                                    </chakra.form>

                                    <Flex mt="24px" pt="20px" borderTop="1px solid" borderColor="#E5E7EB"
                                        direction="column" align="center" gap="12px">
                                        <Text fontSize="13px" color="#5D6D7E">Belum menerima kode?</Text>
                                        <Button variant="outline" borderRadius="full" borderColor="#0D1B3E" color="#0D1B3E"
                                            _hover={{ bg: "#F3F4F6" }} h="44px" px="18px" fontSize="14px"
                                            onClick={handleResend} loading={resending} disabled={cooldown > 0 || loading}>
                                            {cooldown > 0 ? `Kirim ulang kode dalam ${cooldown} dtk` : "Kirim ulang kode"}
                                        </Button>
                                        <NextLink href="/login" style={{ color: "#006397", fontSize: "13px" }}>
                                            ← Kembali ke halaman masuk
                                        </NextLink>
                                    </Flex>
                                </>
                            )}
                        </Card.Body>
                    </Card.Root>
                </Flex>
            </Box>
        </Box>
    )
}

function PaymentDetails({
    bankName,
    accountNumber,
    accountName,
    amount,
    transferNote,
    footnote,
}: {
    bankName: string
    accountNumber: string
    accountName: string
    amount?: string
    transferNote?: string
    footnote: string
}) {
    return (
        <>
            <Flex direction="column" align="center" gap="8px" mb="24px" textAlign="center">
                <Flex w="56px" h="56px" borderRadius="full" bg="#ECFDF5" align="center" justify="center" mb="4px">
                    <FiCheckCircle size={26} color="#10B981" />
                </Flex>
                <Text as="h1" color="#001F40" fontSize="19px" fontWeight="bold">Kode benar</Text>
                <Text color="#5D6D7E" fontSize="13px" lineHeight="1.6">
                    Selesaikan pembayaran paket Anda ke rekening berikut.
                </Text>
            </Flex>

            <Flex direction="column" gap="16px" border="1px solid" borderColor="#E5E7EB" borderRadius="12px" bg="#F9FAFB" p="20px">
                <DetailRow label="Bank" value={bankName} />
                <DetailRow label="No. rekening" value={accountNumber} copyable />
                <DetailRow label="Atas nama" value={accountName} />
                {amount && <DetailRow label="Nominal" value={amount} emphasis />}
                {transferNote && <DetailRow label="Berita transfer" value={transferNote} copyable />}
            </Flex>

            <Box mt="16px" p="14px" bg="#F0F7FF" border="1px solid" borderColor="#BFDBFE" borderRadius="10px">
                <Text fontSize="13px" color="#004B73" lineHeight="1.6">{footnote}</Text>
            </Box>

            <Button asChild w="100%" h="48px" mt="24px" borderRadius="8px" backgroundColor="#0D1B3E" color="#FFFFFF"
                _hover={{ bg: "#1a2f5c" }} fontSize="14px">
                <NextLink href="/login">Kembali ke halaman masuk</NextLink>
            </Button>
        </>
    )
}

function DetailRow({ label, value, copyable = false, emphasis = false }: {
    label: string
    value: string
    copyable?: boolean
    emphasis?: boolean
}) {
    const [copied, setCopied] = useState(false)

    async function copy() {
        try {
            await navigator.clipboard.writeText(value)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
        } catch {
            // Clipboard ditolak browser: nilai tetap terlihat dan bisa disalin manual.
        }
    }

    return (
        <Flex justify="space-between" align="center" gap="12px">
            <Text fontSize="13px" color="#5D6D7E">{label}</Text>
            <Flex align="center" gap="8px" minW="0">
                <Text fontSize={emphasis ? "18px" : "15px"} fontWeight={emphasis || copyable ? "bold" : "semibold"}
                    color="#1C2833" textAlign="right" wordBreak="break-word">
                    {value}
                </Text>
                {copyable && (
                    <Button size="xs" variant="outline" borderColor="#D1D5DB" color="#0D1B3E" borderRadius="full"
                        _hover={{ bg: "#F3F4F6" }} onClick={copy} aria-label={`Salin ${label.toLowerCase()}`}>
                        {copied ? <FiCheck /> : <FiCopy />}
                        {copied ? "Tersalin" : "Salin"}
                    </Button>
                )}
            </Flex>
        </Flex>
    )
}

"use client"

import { Alert, Button, Card, Field, Flex, Input, Text, chakra } from "@chakra-ui/react"
import { useEffect, useState, useSyncExternalStore } from "react"
import NextLink from "next/link"
import { useRouter } from "next/navigation"
import { ResendVerification, VerifyAccount } from "@/lib/auth/auth"
import type { ApiBankTransfer } from "@/lib/api/subscription"
import { formatPlanPrice } from "@/lib/plans/plans"
import { Logo } from "@/components/Logo"

const RESEND_COOLDOWN_SECONDS = 60
const OTP_LENGTH = 6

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
    const [otp, setOtp] = useState("")
    const [loading, setLoading] = useState(false)
    const [resending, setResending] = useState(false)
    const [cooldown, setCooldown] = useState(0)
    const [alert, setAlert] = useState<{ status: "success" | "error"; message: string } | null>(null)
    const [emailError, setEmailError] = useState<string | undefined>()
    const [otpError, setOtpError] = useState<string | undefined>()
    const [payment, setPayment] = useState<ApiBankTransfer | null>(null)

    useEffect(() => {
        if (cooldown <= 0) return
        const t = setTimeout(() => setCooldown((s) => s - 1), 1000)
        return () => clearTimeout(t)
    }, [cooldown])

    function validate(): boolean {
        let ok = true
        if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            setEmailError("Format email tidak valid")
            ok = false
        } else setEmailError(undefined)
        if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(otp.trim())) {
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
            const result = await VerifyAccount({ email: email.trim(), otp: otp.trim() })
            if (result.payment) {
                // Paid plan: stay here so the transfer details can be read and copied.
                setPayment(result.payment)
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
            setAlert({ status: "error", message: err instanceof Error && err.message ? err.message : "Verifikasi gagal. Silakan coba lagi." })
            setLoading(false)
        }
    }

    async function handleResend() {
        setAlert(null)
        if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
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

    return (
        <Flex backgroundColor="#0D1B3E" p={{ base: 4, md: 16 }} gap="31.18px" flexDir="column" minH="100vh" alignItems="center" justifyContent="center">
            <Card.Root backgroundColor="#FFFFFF" p={{ base: "20px", md: "32px" }} w="100%" maxW={{ base: "450px", md: "500px" }}>
                <Card.Body alignItems="center" w="100%">
                    <Flex pb="24px" flexDir="column" alignItems="center" gap="4px">
                        <Text as="h1" m={0}><Logo height={48} priority /></Text>
                        <Text color="#1C2833" fontWeight="semibold" fontSize="18px" textAlign="center">Verifikasi nomor WhatsApp Anda</Text>
                        <Text color="#5D6D7E" fontSize="14px" textAlign="center">
                            Masukkan kode {OTP_LENGTH} digit yang kami kirim ke WhatsApp. Kode berlaku 10 menit.
                        </Text>
                    </Flex>

                    {alert && (
                        <Alert.Root status={alert.status} mb="20px" borderRadius="8px" w="100%"
                            backgroundColor={alert.status === "error" ? "#FEE2E2" : "#DCFCE7"}
                            color={alert.status === "error" ? "#991B1B" : "#166534"}>
                            <Alert.Indicator />
                            <Alert.Description fontSize="14px">{alert.message}</Alert.Description>
                        </Alert.Root>
                    )}

                    {payment ? (
                        <Flex flexDir="column" gap="8px" w="100%" color="#1C2833" fontSize="15px">
                            <Text fontWeight="semibold">Kode benar. Selesaikan pembayaran paket Anda:</Text>
                            <Text>{payment.bank_name} · <b>{payment.account_number}</b></Text>
                            <Text>a.n. {payment.account_name}</Text>
                            <Text>Nominal: <b>{formatPlanPrice(payment.amount)}</b></Text>
                            <Text>Berita transfer: <b>{payment.transfer_note}</b></Text>
                            <Text color="#5D6D7E" fontSize="14px">Instruksi ini juga kami kirim ke WhatsApp Anda. Akun aktif setelah pembayaran dikonfirmasi.</Text>
                            <NextLink href="/login" style={{ color: "#0D1B3E", fontSize: "14px", fontWeight: 600 }}>Kembali ke halaman masuk</NextLink>
                        </Flex>
                    ) : (<>
                    <chakra.form display="flex" gap="20px" flexDir="column" w="100%" onSubmit={handleVerify} noValidate>
                        <Field.Root invalid={!!emailError}>
                            <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">Email akun</Field.Label>
                            <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                            {emailError && <Field.ErrorText>{emailError}</Field.ErrorText>}
                        </Field.Root>

                        <Field.Root invalid={!!otpError}>
                            <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">Kode verifikasi</Field.Label>
                            <Input inputMode="numeric" autoComplete="one-time-code" maxLength={OTP_LENGTH} value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH))}
                                letterSpacing="0.4em" fontSize="18px" textAlign="center" />
                            {otpError && <Field.ErrorText>{otpError}</Field.ErrorText>}
                        </Field.Root>

                        <Button type="submit" loading={loading} disabled={loading || resending} backgroundColor="#0D1B3E" color="#FFFFFF" h="48px" w="100%">
                            Verifikasi
                        </Button>
                    </chakra.form>

                    <Flex mt="16px" flexDir="column" alignItems="center" gap="8px">
                        <Button variant="ghost" onClick={handleResend} loading={resending} disabled={cooldown > 0 || loading} color="#0D1B3E" fontSize="14px">
                            {cooldown > 0 ? `Kirim ulang kode (${cooldown} dtk)` : "Kirim ulang kode"}
                        </Button>
                        <NextLink href="/login" style={{ color: "#5D6D7E", fontSize: "14px" }}>Kembali ke halaman masuk</NextLink>
                    </Flex>
                    </>)}
                </Card.Body>
            </Card.Root>
        </Flex>
    )
}

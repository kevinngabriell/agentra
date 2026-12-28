"use client"

import { useState, useRef, useEffect } from "react"
import { Alert, Box, Button, Card, Field, Flex, Input, Text } from "@chakra-ui/react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { FiLock, FiMessageCircle } from "react-icons/fi"
import { PasswordInput, PasswordStrengthMeter } from "@/components/ui/password-input"
import { ForgotPassword, ResetPassword } from "@/lib/auth/auth"
import { Header } from "@/components/Header"
import { OtpPinInput } from "@/components/auth/OtpPinInput"

type Step = 1 | 2 | 3

// The API has no verify-OTP endpoint, so a wrong code is only detected when the reset
// is submitted. After this many rejected codes the user must request a fresh one.
// (Client-side only: real brute-force protection must be enforced by the API.)
const MAX_OTP_ATTEMPTS = 5

// The "code" is the 32-character lowercase hex token the API sends via WhatsApp (16 random bytes),
// not a 6-digit OTP. Spaces are stripped because codes are often copied with them.
const RESET_CODE_LENGTH = 32
const RESET_CODE_PATTERN = /^[0-9a-f]{32}$/

function normalizeResetCode(raw: string): string {
    return raw.replace(/\s+/g, "").toLowerCase()
}

function StepDots({ current }: { current: Step }) {
    return (
        <Flex gap="6px" justify="center" mb="28px">
            {([1, 2, 3] as Step[]).map((s) => (
                <Box
                    key={s}
                    w="28px"
                    h="4px"
                    borderRadius="2px"
                    bg={s < current ? "#0D1B3E" : s === current ? "#3B82F6" : "#D1D5DB"}
                    transition="background 0.3s"
                />
            ))}
        </Flex>
    )
}

function calcStrength(pwd: string): number {
    let score = 0
    // Mirrors the validation rule (8+ characters, letters and digits); the 4th point rewards length.
    if (pwd.length >= 8) score++
    if (/[A-Za-z]/.test(pwd)) score++
    if (/[0-9]/.test(pwd)) score++
    if (pwd.length >= 12) score++
    return score
}

export default function ForgotPasswordPage() {
    const router = useRouter()

    const [step, setStep] = useState<Step>(1)
    const [email, setEmail] = useState("")
    // Satu entri per kotak (PinInput). Kode gabungan dipakai untuk validasi dan pengiriman.
    const [codeDigits, setCodeDigits] = useState<string[]>(() => Array(RESET_CODE_LENGTH).fill(""))
    const code = codeDigits.join("")
    const setCode = (value: string) =>
        setCodeDigits(Array.from({ length: RESET_CODE_LENGTH }, (_, i) => value[i] ?? ""))
    const [newPassword, setNewPassword] = useState("")
    const [confirmPassword, setConfirmPassword] = useState("")
    const [loading, setLoading] = useState(false)
    const [countdown, setCountdown] = useState(0)
    const [canResend, setCanResend] = useState(false)
    const [alert, setAlert] = useState<{ status: "success" | "error"; message: string } | null>(null)
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
    const [otpAttempts, setOtpAttempts] = useState(0)

    const codeRef = useRef<HTMLDivElement | null>(null)
    const focusCode = () => codeRef.current?.querySelector<HTMLInputElement>("input")?.focus()
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

    useEffect(() => () => { if (timerRef.current) clearInterval(timerRef.current) }, [])

    function startCountdown() {
        if (timerRef.current) clearInterval(timerRef.current)
        setCountdown(60)
        setCanResend(false)
        timerRef.current = setInterval(() => {
            setCountdown((prev) => {
                if (prev <= 1) {
                    clearInterval(timerRef.current!)
                    setCanResend(true)
                    return 0
                }
                return prev - 1
            })
        }, 1000)
    }

    // ── Step 1 ───────────────────────────────────────────────────────────────
    function validateEmail(): boolean {
        const value = email.trim()
        if (!value) { setFieldErrors({ email: "Email atau nomor WhatsApp wajib diisi" }); return false }
        if (value.includes("@")) {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) { setFieldErrors({ email: "Format email tidak valid" }); return false }
        } else if (!/^(\+?62|0)8\d{7,11}$/.test(value.replace(/[\s-]/g, ""))) {
            setFieldErrors({ email: "Masukkan email atau nomor WhatsApp yang valid, contoh 0812xxxxxxx" }); return false
        }
        setFieldErrors({})
        return true
    }

    async function handleSendOtp() {
        setAlert(null)
        if (!validateEmail()) return
        setLoading(true)
        try {
            await ForgotPassword(email.trim())
            setCode("")
            setOtpAttempts(0)
            startCountdown()
            setStep(2)
            // Same wording whether or not the email exists, so the form can't enumerate accounts.
            setAlert({ status: "success", message: "Jika akun terdaftar, kode reset telah dikirim via WhatsApp." })
            setTimeout(focusCode, 120)
        } catch (err: unknown) {
            setAlert({ status: "error", message: err instanceof Error && err.message ? err.message : "Gagal mengirim kode reset." })
        } finally {
            setLoading(false)
        }
    }

    async function handleResend() {
        setAlert(null)
        setLoading(true)
        try {
            await ForgotPassword(email.trim())
            setCode("")
            setOtpAttempts(0)
            startCountdown()
            setTimeout(focusCode, 120)
        } catch (err: unknown) {
            setAlert({ status: "error", message: err instanceof Error && err.message ? err.message : "Gagal mengirim ulang kode reset." })
        } finally {
            setLoading(false)
        }
    }

    // ── Step 2 ───────────────────────────────────────────────────────────────
    // One text field for the whole code: the old six single-digit boxes could not hold a hex code.
    function handleVerifyCode() {
        const normalized = normalizeResetCode(code)
        if (!RESET_CODE_PATTERN.test(normalized)) {
            setAlert({ status: "error", message: "Kode reset harus 32 karakter (huruf a–f dan angka 0–9). Salin ulang dari pesan WhatsApp." })
            return
        }
        setCode(normalized)
        setAlert(null)
        setNewPassword("")
        setConfirmPassword("")
        setFieldErrors({})
        setStep(3)
    }

    // ── Step 3 ───────────────────────────────────────────────────────────────
    function validatePasswords(): boolean {
        const errs: Record<string, string> = {}
        if (!newPassword) { errs.newPassword = "Password wajib diisi" }
        else if (newPassword.length < 8) { errs.newPassword = "Password minimal 8 karakter" }
        // Same rule as registration.
        else if (!/[A-Za-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) { errs.newPassword = "Password harus mengandung huruf dan angka" }
        if (!confirmPassword) { errs.confirmPassword = "Konfirmasi password wajib diisi" }
        else if (newPassword !== confirmPassword) { errs.confirmPassword = "Konfirmasi password tidak cocok" }
        setFieldErrors(errs)
        return Object.keys(errs).length === 0
    }

    async function handleResetPassword() {
        setAlert(null)
        if (!validatePasswords()) return
        setLoading(true)
        try {
            await ResetPassword({
                identifier: email.trim(),
                token: normalizeResetCode(code),
                password: newPassword,
                password_confirmation: confirmPassword,
            })
            setAlert({ status: "success", message: "Password berhasil diubah! Mengarahkan ke halaman login..." })
            setTimeout(() => router.replace("/login"), 2000)
        } catch (err: unknown) {
            const status = (err as { status?: number })?.status
            const message = err instanceof Error && err.message ? err.message : "Gagal mengatur ulang password."
            // 4xx (other than rate limiting) means the code was rejected: send the user back to re-enter it.
            if (status && status >= 400 && status < 500 && status !== 429) {
                const attempts = otpAttempts + 1
                setOtpAttempts(attempts)
                setCode("")
                if (attempts >= MAX_OTP_ATTEMPTS) {
                    setStep(1)
                    setAlert({ status: "error", message: "Terlalu banyak kode salah. Silakan minta kode reset baru." })
                } else {
                    setStep(2)
                    setAlert({ status: "error", message })
                    setTimeout(focusCode, 120)
                }
            } else {
                setAlert({ status: "error", message })
            }
        } finally {
            setLoading(false)
        }
    }

    function goBackToStart() {
        setStep(1)
        setCode("")
        setAlert(null)
        setFieldErrors({})
    }

    const codeComplete = RESET_CODE_PATTERN.test(normalizeResetCode(code))
    const strength = calcStrength(newPassword)

    return (
        <Box backgroundColor="#FAF9FC" minH="100vh">
        <Header />
        <Flex
            flexDir="column"
            minH="calc(100vh - 85px)"
            alignItems="center"
            justifyContent="center"
            p={{ base: 4, md: 12 }}
            gap="24px"
        >
            <Card.Root boxShadow="sm" border="1px solid" borderColor="#E5E7EB" w="100%" maxW="480px">
                <Card.Body alignItems="center" w="100%" p="32px">
                    <StepDots current={step} />

                    {/* ── STEP 1: Email ───────────────────────────────────── */}
                    {step === 1 && (
                        <>
                            <Flex flexDir="column" alignItems="center" mb="28px" gap="6px">
                                <Text as="h1" color="#001F40" fontSize="22px" fontWeight="bold" mt="8px">Lupa Password?</Text>
                                <Text color="#5D6D7E" fontSize="13px" textAlign="center" lineHeight="1.6">
                                    Masukkan email atau nomor WhatsApp yang terdaftar. Kode reset kami kirim ke WhatsApp akun Anda.
                                </Text>
                            </Flex>

                            {alert && (
                                <Alert.Root status={alert.status} mb="16px" borderRadius="8px" w="100%">
                                    <Alert.Indicator />
                                    <Alert.Description fontSize="13px">{alert.message}</Alert.Description>
                                </Alert.Root>
                            )}

                            <Flex flexDir="column" gap="16px" w="100%">
                                <Field.Root required invalid={!!fieldErrors.email}>
                                    <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                                        Email atau Nomor WhatsApp <Field.RequiredIndicator />
                                    </Field.Label>
                                    <Input
                                        type="text"
                                        autoComplete="username"
                                        placeholder="nama@perusahaan.com atau 08xxxxxxxxxx"
                                        fontSize="14px"
                                        color="#1C2833"
                                        borderColor="#DDE1E7"
                                        borderRadius="8px"
                                        value={email}
                                        onChange={(e) => { setEmail(e.target.value); setFieldErrors({}) }}
                                        onKeyDown={(e) => e.key === "Enter" && handleSendOtp()}
                                        disabled={loading}
                                    />
                                    <Field.HelperText fontSize="12px" color="#5D6D7E">
                                        Email yang terdaftar, atau nomor WhatsApp yang dipakai saat mendaftar.
                                    </Field.HelperText>
                                    {fieldErrors.email && <Field.ErrorText fontSize="12px">{fieldErrors.email}</Field.ErrorText>}
                                </Field.Root>

                                <Button
                                    onClick={handleSendOtp}
                                    backgroundColor="#0D1B3E"
                                    color="white"
                                    fontSize="15px"
                                    borderRadius="8px"
                                    loading={loading}
                                    loadingText="Mengirim..."
                                    _hover={{ bg: "#0a2d5a" }}
                                    disabled={loading}
                                >
                                    Kirim Kode Reset
                                </Button>

                                <Flex justify="center">
                                    <Link href="/login">
                                        <Text fontSize="13px" color="#006397">← Kembali ke Masuk</Text>
                                    </Link>
                                </Flex>
                            </Flex>

                            <Text color="#AEB6BF" fontSize="11px" pt="24px">Agent Portal — Secured by Movira</Text>
                        </>
                    )}

                    {/* ── STEP 2: OTP ─────────────────────────────────────── */}
                    {step === 2 && (
                        <>
                            <Flex flexDir="column" alignItems="center" mb="24px" gap="8px">
                                <Flex w="56px" h="56px" borderRadius="full" bg="#ECFDF5" align="center" justify="center" mb="4px">
                                    <FiMessageCircle size={26} color="#10B981" />
                                </Flex>
                                <Text color="#001F40" fontSize="19px" fontWeight="bold">Verifikasi WhatsApp</Text>
                                <Text color="#5D6D7E" fontSize="13px" textAlign="center" lineHeight="1.6">
                                    Masukkan kode reset yang kami kirim via WhatsApp ke nomor terkait{" "}
                                    <Text as="span" fontWeight="bold" color="#1C2833">{email}</Text>.
                                </Text>
                                <Box px="14px" py="5px" bg="#F0FDF4" borderRadius="full" border="1px solid" borderColor="#D1FAE5">
                                    <Text fontSize="12px" color="#065F46" fontWeight="medium">Dikirim via WhatsApp</Text>
                                </Box>
                            </Flex>

                            {alert && (
                                <Alert.Root status={alert.status} mb="16px" borderRadius="8px" w="100%">
                                    <Alert.Indicator />
                                    <Alert.Description fontSize="13px">{alert.message}</Alert.Description>
                                </Alert.Root>
                            )}

                            <Box ref={codeRef} mb="12px">
                                <OtpPinInput
                                    label="Kode reset password"
                                    type="alphanumeric"
                                    size="md"
                                    columns={8}
                                    value={codeDigits}
                                    disabled={loading}
                                    autoFocus
                                    onChange={(next) => setCodeDigits(next.map((d) => d.toLowerCase()))}
                                    onKeyDown={(e) => { if (e.key === "Enter") handleVerifyCode() }}
                                />
                            </Box>

                            <Text fontSize="12px" color="#5D6D7E" mb="20px" textAlign="center">
                                Kode berlaku selama 1 jam. Jangan bagikan kepada siapapun.
                            </Text>

                            <Button
                                w="100%"
                                onClick={handleVerifyCode}
                                backgroundColor={codeComplete ? "#001F40" : "#D1D5DB"}
                                color={codeComplete ? "white" : "#9CA3AF"}
                                fontSize="15px"
                                borderRadius="8px"
                                disabled={!codeComplete || loading}
                                _hover={{ bg: codeComplete ? "#0a2d5a" : "#D1D5DB" }}
                                mb="16px"
                            >
                                Verifikasi Kode
                            </Button>

                            <Text fontSize="13px" color="#5D6D7E" textAlign="center" mb="8px">
                                Tidak menerima kode?{" "}
                                {canResend ? (
                                    <Button
                                        type="button" variant="plain" h="auto" minW="0" p="0"
                                        color="#006397"
                                        fontWeight="semibold"
                                        cursor="pointer"
                                        disabled={loading}
                                        onClick={!loading ? handleResend : undefined}
                                        opacity={loading ? 0.5 : 1}
                                    >
                                        {loading ? "Mengirim..." : "Kirim ulang"}
                                    </Button>
                                ) : (
                                    <Text as="span">
                                        Kirim ulang dalam <Text as="span" fontWeight="bold" color="#001F40">{countdown}s</Text>
                                    </Text>
                                )}
                            </Text>

                            <Flex justify="center" mt="4px">
                                <Button type="button" variant="plain" h="auto" minW="0" p="0" fontWeight="normal" fontSize="13px" color="#006397" cursor="pointer" onClick={goBackToStart}>
                                    ← Gunakan email lain
                                </Button>
                            </Flex>

                            <Text color="#AEB6BF" fontSize="11px" pt="20px" textAlign="center" w="100%">Agent Portal — Secured by Movira</Text>
                        </>
                    )}

                    {/* ── STEP 3: New Password ─────────────────────────────── */}
                    {step === 3 && (
                        <>
                            <Flex flexDir="column" alignItems="center" mb="24px" gap="8px">
                                <Flex w="56px" h="56px" borderRadius="full" bg="#EFF6FF" align="center" justify="center" mb="4px">
                                    <FiLock size={24} color="#3B82F6" />
                                </Flex>
                                <Text color="#001F40" fontSize="19px" fontWeight="bold">Atur Ulang Password</Text>
                                <Text color="#5D6D7E" fontSize="13px" textAlign="center" lineHeight="1.6">
                                    Kode terverifikasi. Buat password baru untuk{" "}
                                    <Text as="span" fontWeight="bold" color="#1C2833">{email}</Text>.
                                    {" "}Minimal 8 karakter.
                                </Text>
                            </Flex>

                            {alert && (
                                <Alert.Root status={alert.status} mb="16px" borderRadius="8px" w="100%">
                                    <Alert.Indicator />
                                    <Alert.Description fontSize="13px">{alert.message}</Alert.Description>
                                </Alert.Root>
                            )}

                            <Flex flexDir="column" gap="16px" w="100%">
                                <Field.Root required invalid={!!fieldErrors.newPassword}>
                                    <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">Password Baru <Field.RequiredIndicator /></Field.Label>
                                    <PasswordInput
                                        placeholder="Minimal 8 karakter"
                                        fontSize="14px"
                                        rounded="lg"
                                        value={newPassword}
                                        onChange={(e) => {
                                            setNewPassword(e.target.value)
                                            if (fieldErrors.newPassword) setFieldErrors((p) => { const n = { ...p }; delete n.newPassword; return n })
                                        }}
                                        disabled={loading}
                                    />
                                    {newPassword.length > 0 && (
                                        <PasswordStrengthMeter value={strength} max={4} w="100%" mt="6px" />
                                    )}
                                    {fieldErrors.newPassword && <Field.ErrorText fontSize="12px">{fieldErrors.newPassword}</Field.ErrorText>}
                                </Field.Root>

                                <Field.Root required invalid={!!fieldErrors.confirmPassword}>
                                    <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">Konfirmasi Password <Field.RequiredIndicator /></Field.Label>
                                    <PasswordInput
                                        placeholder="Ulangi password baru"
                                        fontSize="14px"
                                        rounded="lg"
                                        value={confirmPassword}
                                        onChange={(e) => {
                                            setConfirmPassword(e.target.value)
                                            if (fieldErrors.confirmPassword) setFieldErrors((p) => { const n = { ...p }; delete n.confirmPassword; return n })
                                        }}
                                        disabled={loading}
                                    />
                                    <Field.HelperText fontSize="12px" color="#5D6D7E">Ketik ulang untuk konfirmasi.</Field.HelperText>
                                    {fieldErrors.confirmPassword && <Field.ErrorText fontSize="12px">{fieldErrors.confirmPassword}</Field.ErrorText>}
                                </Field.Root>

                                <Button
                                    onClick={handleResetPassword}
                                    backgroundColor={newPassword && confirmPassword ? "#001F40" : "#D1D5DB"}
                                    color={newPassword && confirmPassword ? "white" : "#9CA3AF"}
                                    fontSize="15px"
                                    borderRadius="8px"
                                    loading={loading}
                                    loadingText="Menyimpan..."
                                    disabled={!newPassword || !confirmPassword || loading}
                                    _hover={{ bg: newPassword && confirmPassword ? "#0a2d5a" : "#D1D5DB" }}
                                >
                                    Simpan Password Baru
                                </Button>

                                <Flex justify="center">
                                    <Button type="button" variant="plain" h="auto" minW="0" p="0" fontWeight="normal" fontSize="13px" color="#006397" cursor="pointer" onClick={goBackToStart}>
                                        Kode kedaluwarsa? Minta kode baru
                                    </Button>
                                </Flex>
                            </Flex>

                            <Text color="#AEB6BF" fontSize="11px" pt="20px" textAlign="center" w="100%">Agent Portal — Secured by Movira</Text>
                        </>
                    )}
                </Card.Body>

                <Card.Footer px="32px" py="20px" justifyContent="center" bg="#F9FAFB" borderTop="1px solid" borderColor="#E5E7EB" borderBottomRadius="inherit">
                    {step === 1 ? (
                        <Text color="#5D6D7E" fontSize="13px">
                            Sudah ingat password?{" "}
                            <Link href="/login">
                                <Text as="span" color="#006397" fontWeight="semibold">Masuk di sini</Text>
                            </Link>
                        </Text>
                    ) : (
                        <Text color="#5D6D7E" fontSize="13px">
                            Butuh bantuan?{" "}
                            <Link href="/contact">
                                <Text as="span" color="#006397" fontWeight="semibold">Hubungi dukungan</Text>
                            </Link>
                        </Text>
                    )}
                </Card.Footer>
            </Card.Root>

            <Flex flexDir="column" gap="12px" alignItems="center">
                <Text color="#859EC6" fontSize="11px" textAlign="center">
                    © {new Date().getFullYear()} Agentra. Seluruh hak cipta dilindungi undang-undang.
                </Text>
                <Flex gap="16px">
                    <Text color="#859EC6" fontSize="11px">Syarat &amp; Ketentuan</Text>
                    <Text color="#859EC6" fontSize="11px">Kebijakan Privasi</Text>
                    <Text color="#859EC6" fontSize="11px">Bantuan</Text>
                </Flex>
            </Flex>
        </Flex>
        </Box>
    )
}

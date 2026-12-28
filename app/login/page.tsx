"use client"

import { Alert, Box, Button, Card, Checkbox, Field, Flex, Input, Link, Text, chakra } from "@chakra-ui/react"
import { PasswordInput } from "../../components/ui/password-input"
import { useEffect, useState, useSyncExternalStore } from "react"
import NextLink from "next/link"
import { useRouter } from "next/navigation"
import { ERR_ACCOUNT_PENDING, LoginAgent } from "@/lib/auth/auth"
import { getRememberedEmail, restoreAuthCookie, saveBrowserCredential, setRememberedEmail, startSession } from "@/lib/auth/session"
import { restoreSession } from "@/lib/api/client"
import { Header } from "@/components/Header"

// Where to go after login: the protected page proxy.ts bounced the user from, if any.
// Only same-app /agentra paths are accepted so ?from= can't become an open redirect.
function redirectTarget(): string {
    const fallback = "/agentra/dashboard"
    const from = new URLSearchParams(window.location.search).get("from")
    if (!from) return fallback
    try {
        // Resolve against our own origin: anything that ends up elsewhere (//host, /\\host, https://…) is refused.
        const u = new URL(from, window.location.origin)
        const inApp = u.pathname === "/agentra" || u.pathname.startsWith("/agentra/")
        return u.origin === window.location.origin && inApp ? u.pathname + u.search : fallback
    } catch {
        return fallback
    }
}

function subscribeToStorage(onChange: () => void) {
    window.addEventListener("storage", onChange)
    return () => window.removeEventListener("storage", onChange)
}

export default function Login() {
    const router = useRouter()

    // Read via useSyncExternalStore so SSR/hydration render the empty form first, then the saved email.
    const rememberedEmail = useSyncExternalStore(subscribeToStorage, getRememberedEmail, () => null)
    const [emailInput, setEmail] = useState<string | null>(null)
    const [rememberInput, setRememberMe] = useState<boolean | null>(null)
    const email = emailInput ?? rememberedEmail ?? ""
    const rememberMe = rememberInput ?? rememberedEmail !== null
    const [password, setPassword] = useState("")
    const [loading, setLoading] = useState(false)
    const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({})
    const [alert, setAlert] = useState<{ status: "success" | "error"; message: string } | null>(null)

    // Already signed in (the refresh cookie is still valid, e.g. a new tab): continue instead of
    // asking for the password again.
    useEffect(() => {
        let cancelled = false
        void restoreSession().then((ok) => {
            if (!ok || cancelled) return
            restoreAuthCookie()
            router.replace(redirectTarget())
        })
        return () => { cancelled = true }
    }, [router])

    function clearFieldError(field: "email" | "password") {
        setFieldErrors((prev) => { const next = { ...prev }; delete next[field]; return next })
    }

    function validate(): boolean {
        const errs: { email?: string; password?: string } = {}
        if (!email.trim()) {
            errs.email = "Email wajib diisi"
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            errs.email = "Format email tidak valid"
        }
        if (!password) {
            errs.password = "Password wajib diisi"
        }
        setFieldErrors(errs)
        return Object.keys(errs).length === 0
    }

    async function handleLogin(e: React.SyntheticEvent) {
        e.preventDefault()
        setAlert(null)
        if (!validate()) return

        setLoading(true)
        try {
            const trimmedEmail = email.trim()
            setEmail(trimmedEmail) // pin it, so clearing the remembered email below doesn't blank the field
            const tokens = await LoginAgent({ email: trimmedEmail, password })
            await startSession(tokens.access_token, tokens.refresh_token, rememberMe)
            setRememberedEmail(rememberMe ? trimmedEmail : null)
            if (rememberMe) void saveBrowserCredential(trimmedEmail, password)
            setAlert({ status: "success", message: "Login berhasil! Mengarahkan..." })
            // Stay "loading" until the page changes, so the button can't be pressed again meanwhile.
            router.replace(redirectTarget())
        } catch (err: unknown) {
            // Password benar tetapi akun belum diverifikasi (AC-31): lanjut ke halaman OTP.
            if ((err as { code?: string } | null)?.code === ERR_ACCOUNT_PENDING) {
                router.replace(`/verify-account?email=${encodeURIComponent(email.trim())}`)
                return
            }
            setAlert({ status: "error", message: err instanceof Error && err.message ? err.message : "Email atau password salah. Silakan coba lagi." })
            setLoading(false)
        }
    }

    return (
        <Box backgroundColor="#FAF9FC" minH="100vh">
        <Header />
        <Flex
            minH="calc(100vh - 85px)"
            p={{ base: 4, md: 12 }}
            gap="24px"
            flexDir="column"
            alignItems="center"
            justifyContent="center"
        >
            <Card.Root boxShadow="sm" border="1px solid" borderColor="#E5E7EB" w="100%" maxW="480px">
                <Card.Body alignItems="stretch" w="100%" p="32px">
                    <Flex pb="28px" flexDir="column" gap="8px">
                        <Text as="h1" color="#001F40" fontWeight="bold" fontSize="22px">Masuk ke Agentra</Text>
                        <Text color="#5D6D7E" fontSize="14px" lineHeight="1.6">
                            Masuk ke Agentra CRM untuk mengelola polis dan nasabah Anda.
                        </Text>
                    </Flex>

                    {alert && (
                        <Alert.Root
                            status={alert.status}
                            mb="20px"
                            borderRadius="8px"
                            w="100%"
                            backgroundColor={alert.status === "error" ? "#FEE2E2" : "#DCFCE7"}
                            color={alert.status === "error" ? "#991B1B" : "#166534"}
                        >
                            <Alert.Indicator />
                            <Alert.Description fontSize="14px">{alert.message}</Alert.Description>
                        </Alert.Root>
                    )}

                    <chakra.form display="flex" gap="20px" flexDir="column" w="100%" onSubmit={handleLogin} noValidate>
                        <Field.Root required invalid={!!fieldErrors.email}>
                            <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px">
                                Email <Field.RequiredIndicator />
                            </Field.Label>
                            <Input
                                type="email"
                                name="email"
                                autoComplete="username"
                                placeholder="nama@perusahaan.com"
                                borderColor={fieldErrors.email ? "border.error" : "#DDE1E7"}
                                borderRadius={8}
                                fontSize="14px"
                                color="#1C2833"
                                value={email}
                                onChange={(e) => { setEmail(e.target.value); clearFieldError("email") }}
                                disabled={loading}
                            />
                            {fieldErrors.email && (
                                <Field.ErrorText fontSize="12px">{fieldErrors.email}</Field.ErrorText>
                            )}
                        </Field.Root>

                        <Field.Root required invalid={!!fieldErrors.password}>
                            <Flex justify="space-between" align="center" w="100%" mb="4px">
                                <Field.Label color="#1C2833" fontWeight="semibold" fontSize="14px" mb={0}>
                                    Password <Field.RequiredIndicator />
                                </Field.Label>
                                <Link asChild style={{ fontSize: "12px", color: "#006397", textDecoration: "none" }}><NextLink href="/forgot-password">
                                    Lupa password?
                                </NextLink></Link>
                            </Flex>
                            <PasswordInput
                                name="password"
                                autoComplete="current-password"
                                placeholder="Masukkan password"
                                size="md"
                                rounded="lg"
                                fontSize="14px"
                                color="#1C2833"
                                value={password}
                                onChange={(e) => { setPassword(e.target.value); clearFieldError("password") }}
                                disabled={loading}
                            />
                            {fieldErrors.password && (
                                <Field.ErrorText fontSize="12px">{fieldErrors.password}</Field.ErrorText>
                            )}
                        </Field.Root>

                        <Checkbox.Root
                            checked={rememberMe}
                            onCheckedChange={(v) => setRememberMe(!!v.checked)}
                            disabled={loading}
                        >
                            <Checkbox.HiddenInput />
                            <Checkbox.Control />
                            <Checkbox.Label fontSize="13px" color="#5D6D7E">
                                Ingat Saya
                            </Checkbox.Label>
                        </Checkbox.Root>

                        <Button
                            type="submit"
                            backgroundColor="#0D1B3E"
                            color="#FFFFFF"
                            fontSize="16px"
                            borderRadius="8px"
                            loading={loading}
                            loadingText="Memproses..."
                            _hover={{ bg: "#1a2f5c" }}
                            disabled={loading}
                        >
                            Masuk
                        </Button>
                    </chakra.form>

                    <Text color="#AEB6BF" fontSize={12} pt="28px" textAlign="center" w="100%">
                        Agent Portal — Secured by Movira
                    </Text>
                </Card.Body>

                <Card.Footer px="32px" py="20px" justifyContent="center" bg="#F9FAFB" borderTop="1px solid" borderColor="#E5E7EB" borderBottomRadius="inherit">
                    <Text color="#5D6D7E" fontSize="14px" fontWeight="semibold">
                        Belum punya akun?{" "}
                        <Link asChild style={{ color: "#006397" }}><NextLink href="/register">
                            Daftar Disini
                        </NextLink></Link>
                    </Text>
                </Card.Footer>
            </Card.Root>

            <Flex flexDir="column" gap="16px" alignItems="center">
                <Text color="#859EC6" fontSize={12} textAlign="center">
                    © {new Date().getFullYear()} Agentra. Seluruh hak cipta dilindungi undang-undang.
                </Text>
                <Flex justifyContent="space-between" width="max-content" gap="16px">
                    <Link asChild color="#859EC6" fontSize={12}><NextLink href="/terms">Syarat &amp; Ketentuan</NextLink></Link>
                    <Link asChild color="#859EC6" fontSize={12}><NextLink href="/privacy">Kebijakan Privasi</NextLink></Link>
                    <Link asChild color="#859EC6" fontSize={12}><NextLink href="/help">Bantuan</NextLink></Link>
                </Flex>
            </Flex>
        </Flex>
        </Box>
    )
}

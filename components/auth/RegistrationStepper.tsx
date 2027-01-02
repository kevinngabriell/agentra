"use client"

import type { CSSProperties } from "react"
import { Steps } from "@chakra-ui/react"

// Satu stepper untuk seluruh alur daftar: pilih paket → akun → profil → verifikasi OTP → pembayaran.
export const REGISTRATION_STEPS = ["Paket", "Akun", "Profil", "Verifikasi", "Pembayaran"] as const

export function RegistrationStepper({ currentStep }: { currentStep: number }) {
    return (
        <Steps.Root
            count={REGISTRATION_STEPS.length}
            step={currentStep}
            mb="32px"
            size="sm"
            colorPalette="blue"
            css={{
                "--chakra-colors-color-palette-solid": "#0D1B3E",
                "--chakra-colors-color-palette-contrast": "#FFFFFF",
                "--chakra-colors-color-palette-fg": "#0D1B3E",
                "--chakra-colors-color-palette-muted": "#F3F4F6",
            } as CSSProperties}
        >
            <Steps.List>
                {REGISTRATION_STEPS.map((label, index) => (
                    <Steps.Item key={label} index={index} minW={0}>
                        <Steps.Trigger flexDir={{ base: "column", md: "row" }} gap={{ base: "4px", md: "12px" }}>
                            <Steps.Indicator />
                            <Steps.Title fontSize={{ base: "11px", sm: "12px" }} whiteSpace="nowrap">{label}</Steps.Title>
                        </Steps.Trigger>
                        <Steps.Separator mx={{ base: "4px", md: "12px" }} mb={{ base: "20px", md: 0 }} />
                    </Steps.Item>
                ))}
            </Steps.List>
        </Steps.Root>
    )
}

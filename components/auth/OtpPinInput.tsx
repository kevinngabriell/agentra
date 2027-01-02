"use client"

import type { KeyboardEvent } from "react"
import { PinInput } from "@chakra-ui/react"

type OtpPinInputProps = {
    /** Satu entri per kotak; "" untuk kotak kosong. Panjang array menentukan jumlah kotak. */
    value: string[]
    onChange: (next: string[]) => void
    /** Jumlah kolom grid. Default: satu baris penuh. */
    columns?: number
    type?: "numeric" | "alphanumeric"
    size?: "lg" | "md"
    invalid?: boolean
    disabled?: boolean
    autoFocus?: boolean
    /** Nama untuk pembaca layar, mis. "Kode verifikasi" menjadi "Kode verifikasi 1 dari 6". */
    label: string
    onKeyDown?: (e: KeyboardEvent<HTMLDivElement>) => void
}

const BRAND = "#0D1B3E"
const BORDER = "#DDE1E7"
const DANGER = "#DC2626"

// Kode verifikasi memakai Chakra UI v3 PinInput: satu kotak per karakter. Paste (termasuk OTP
// autofill dari WhatsApp/SMS) langsung mengisi semua kotak. Kotak terisi diberi border navy,
// kotak salah diberi border merah.
export function OtpPinInput({
    value,
    onChange,
    columns,
    type = "numeric",
    size = "lg",
    invalid = false,
    disabled = false,
    autoFocus = false,
    label,
    onKeyDown,
}: OtpPinInputProps) {
    const count = value.length
    const cols = columns ?? count
    const lg = size === "lg"

    return (
        <PinInput.Root
            count={count}
            type={type}
            otp
            value={value}
            onValueChange={({ value: next }) => onChange(next)}
            invalid={invalid}
            disabled={disabled}
            autoFocus={autoFocus}
            onKeyDown={onKeyDown}
            w="100%"
        >
            <PinInput.HiddenInput />
            <PinInput.Control
                display="grid"
                gridTemplateColumns={`repeat(${cols}, minmax(0, 1fr))`}
                gap={lg ? "10px" : "6px"}
                w="100%"
            >
                {value.map((digit, i) => (
                    <PinInput.Input
                        key={i}
                        index={i}
                        aria-label={`${label} ${i + 1} dari ${count}`}
                        w="100%"
                        minW="0"
                        h={lg ? "56px" : "40px"}
                        p="0"
                        textAlign="center"
                        fontSize={lg ? "22px" : "16px"}
                        fontWeight="700"
                        fontFamily={type === "alphanumeric" ? "monospace" : "inherit"}
                        lineHeight="1"
                        color={BRAND}
                        bg="#FFFFFF"
                        border="1.5px solid"
                        borderColor={invalid ? DANGER : digit ? BRAND : BORDER}
                        borderRadius={lg ? "10px" : "8px"}
                        appearance="none"
                        transition="border-color .15s, box-shadow .15s"
                        _focus={{ borderColor: invalid ? DANGER : BRAND, boxShadow: "0 0 0 3px rgba(13,27,62,0.15)", outline: "none" }}
                        _focusVisible={{ borderColor: invalid ? DANGER : BRAND, boxShadow: "0 0 0 3px rgba(13,27,62,0.15)", outline: "none" }}
                        _disabled={{ opacity: 0.6, cursor: "not-allowed" }}
                    />
                ))}
            </PinInput.Control>
        </PinInput.Root>
    )
}

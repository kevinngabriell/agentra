"use client"

import { Input, Text, type InputProps } from "@chakra-ui/react"
import { fmtNumberID } from "@/lib/format"

export { FIELD_LABEL as CLAIM_LABEL } from "@/components/ui/styles"
// _invalid: the explicit borderColor above would otherwise override the red border of an invalid Field.Root.
export const CLAIM_INPUT = { fontSize: "15px", h: "44px", borderColor: "#94A3B8", borderRadius: "10px", _invalid: { borderColor: "#DC2626" } } as const

export function Required() {
    return <Text as="span" color="#B91C1C">*</Text>
}

/** "1500000" → "1.500.000" for display; the state keeps plain digits. */
export function groupDigits(digits: string): string {
    return digits ? fmtNumberID(Number(digits)) : ""
}

/** Rupiah input that holds plain digits in state and shows them grouped. */
export function MoneyInput({ value, onChange, ...rest }: { value: string; onChange: (digits: string) => void } & Omit<InputProps, "value" | "onChange">) {
    return (
        <Input {...CLAIM_INPUT} inputMode="numeric" placeholder="0" maxLength={17} {...rest}
            value={groupDigits(value)}
            onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 13))} />
    )
}

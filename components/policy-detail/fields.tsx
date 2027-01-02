import type { ReactNode } from "react"
import { Field, Flex, Text } from "@chakra-ui/react"
import { FIELD_LABEL } from "@/components/ui/styles"

export const INPUT = { bg: "white", border: "1px solid", borderColor: "#E2E8F0", borderRadius: "8px", fontSize: "14px", color: "#1C2833" } as const

export function Labeled({ label, required, error, children, ...rest }: { label: string; required?: boolean; error?: string; children: ReactNode; flex?: string; w?: string }) {
    return (
        <Flex flexDir="column" gap="4px" {...rest}>
            <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                {label}{required && <Text as="span" color="#DC2626"> *</Text>}
            </Text>
            {children}
            {error && <Text fontSize="13px" color="#DC2626">{error}</Text>}
        </Flex>
    )
}

export function SectionTitle({ children }: { children: ReactNode }) {
    return <Text fontSize="14px" fontWeight="semibold" color="#1C2833" mb="12px">{children}</Text>
}

/** Red border for an input that has a validation error; spread it after the input's own style. */
export const errBorder = (error?: string) => (error ? { borderColor: "#DC2626" } : {})

/**
 * Same look and label as FormField (components/ui/form-dialog), plus a validation message under the
 * field (`invalid` on Field.Root gives the red state). Use it for client-side checks; API errors stay
 * in the dialog's error box.
 */
export function CheckedField({ label, hint, error, required, children }: { label: string; hint?: string; error?: string; required?: boolean; children: ReactNode }) {
    return (
        <Field.Root invalid={!!error}>
            <Flex flexDir="column" gap="6px" w="100%">
                <Field.Label {...FIELD_LABEL} mb={0}>{label}{required && <Text as="span" color="#DC2626"> *</Text>}</Field.Label>
                {children}
                {error
                    ? <Field.ErrorText fontSize="14px">{error}</Field.ErrorText>
                    : hint && <Field.HelperText fontSize="15px" color="#475569">{hint}</Field.HelperText>}
            </Flex>
        </Field.Root>
    )
}

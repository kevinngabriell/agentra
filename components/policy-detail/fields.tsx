import type { ReactNode } from "react"
import { Flex, Text } from "@chakra-ui/react"

export const INPUT = { bg: "white", border: "1px solid", borderColor: "#E2E8F0", borderRadius: "8px", fontSize: "14px", color: "#1C2833" } as const

export function Labeled({ label, required, children, ...rest }: { label: string; required?: boolean; children: ReactNode; flex?: string; w?: string }) {
    return (
        <Flex flexDir="column" gap="4px" {...rest}>
            <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                {label}{required && <Text as="span" color="#DC2626"> *</Text>}
            </Text>
            {children}
        </Flex>
    )
}

export function SectionTitle({ children }: { children: ReactNode }) {
    return <Text fontSize="14px" fontWeight="semibold" color="#1C2833" mb="12px">{children}</Text>
}

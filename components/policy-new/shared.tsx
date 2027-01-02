import { Box, Collapsible, Field, Flex, Text } from "@chakra-ui/react"
import { LuChevronDown } from "react-icons/lu"
import { type ApiCoverageType } from "@/lib/api/policies"
import { fmtNumberID } from "@/lib/format"

export const uid = (): string => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

export const INPUT = {
  bg: "white", border: "1px solid", borderColor: "#E2E8F0",
  borderRadius: "8px", fontSize: "14px", color: "#1C2833", h: "40px",
} as const

export const INPUT_LG = { ...INPUT, fontSize: "15px" } as const

/** Red border for an input that has a validation error; spread it after INPUT. */
export const errBorder = (error?: string) => (error ? { borderColor: "#DC2626" } : {})

export const LBL = { color: "#5D6D7E", fontSize: "13px", fontWeight: "semibold", letterSpacing: "0.04em" } as const

// Format raw digit string → "400.000.000" (dots as thousand separator)
export function toIDR(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  return digits ? fmtNumberID(Number(digits)) : ""
}

// Parse formatted IDR string → raw number
export function rawIDR(formatted: string): number {
  return parseInt(formatted.replace(/\./g, "").replace(/,/g, "") || "0", 10) || 0
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p={{ base: "16px", md: "24px" }}>
      <Box borderLeft="3px solid #0D1B3E" pl="10px" mb="20px">
        <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">{title}</Text>
      </Box>
      {children}
    </Box>
  )
}

/**
 * Optional block that starts collapsed (or open when it already holds data), so the
 * form's required fields are not buried under sections the user may never use.
 */
export function OptionalSection({ title, summary, defaultOpen = false, children }: {
  title: string; summary?: string; defaultOpen?: boolean; children: React.ReactNode
}) {
  return (
    <Collapsible.Root defaultOpen={defaultOpen} bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
      <Collapsible.Trigger
        type="button" w="100%" px="24px" py="16px" gap="12px"
        display="flex" alignItems="center" justifyContent="space-between" textAlign="left"
        cursor="pointer" bg="white" _hover={{ bg: "#F8FAFC" }}
      >
        <Flex flexDir="column" gap="2px" minW="0">
          <Box borderLeft="3px solid #0D1B3E" pl="10px">
            <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">{title}</Text>
          </Box>
          {summary && <Text fontSize="13px" color="#64748B" pl="13px">{summary}</Text>}
        </Flex>
        <Collapsible.Indicator transition="transform 0.2s" _open={{ transform: "rotate(180deg)" }} color="#64748B" flexShrink={0}>
          <LuChevronDown size={18} />
        </Collapsible.Indicator>
      </Collapsible.Trigger>
      <Collapsible.Content>
        <Box px="24px" pb="24px">{children}</Box>
      </Collapsible.Content>
    </Collapsible.Root>
  )
}

export function FField({ label, required, hint, error, block, labelMinH, children }: {
  label: string; required?: boolean; hint?: string; error?: string
  /** Fill the width of its container (use in stacked/column layouts). Default keeps the field's own size. */
  block?: boolean
  /** Reserve height for the label so inputs in a row line up even when one label wraps to two lines. */
  labelMinH?: string
  children: React.ReactNode
}) {
  return (
    // Field.Root is 100% wide by default; keep the field's own size unless `block` is set.
    <Field.Root invalid={!!error} flexDir="column" w={block ? "100%" : "auto"}>
      {/* The inner column must fill the field too, or its children shrink to their content width. */}
      <Flex flexDir="column" gap="5px" w={block ? "100%" : undefined}>
        <Box minH={labelMinH} display="flex" alignItems="flex-start">
          <Text {...LBL}>
            {label.toUpperCase()}
            {required && <Text as="span" color="#DC2626"> *</Text>}
          </Text>
        </Box>
        {children}
        {error
          ? <Field.ErrorText fontSize="13px">{error}</Field.ErrorText>
          : hint && <Text fontSize="13px" color="#64748B">{hint}</Text>}
      </Flex>
    </Field.Root>
  )
}

export interface LocalCoverage {
  _id:            string
  coverage_type:  ApiCoverageType
  coverage_label: string
  sum_insured:    number
  rate_permille:  number
  premium_amount: number
  count_in_tsi:   boolean
}

export interface LocalCoassurance {
  _id:               string
  co_insurer_name:   string
  is_leader:         boolean
  share_percent:     string
  sum_insured_share: string
  premium_share:     string
  commission_rate:   string
}

export const EMPTY_CA: LocalCoassurance = {
  _id: "", co_insurer_name: "", is_leader: false,
  share_percent: "", sum_insured_share: "", premium_share: "", commission_rate: "",
}

export const EMPTY_COV_FORM = {
  coverage_type:  "bangunan" as ApiCoverageType,
  coverage_label: "",
  sum_insured:    "",   // formatted IDR string e.g. "400.000.000"
  rate_permille:  "",
  count_in_tsi:   true,
}

export const FALLBACK_PRODUCTS = [
  { product_code: "fire",       product_name: "Kebakaran" },
  { product_code: "motorcycle", product_name: "Kendaraan Motor" },
  { product_code: "car",        product_name: "Kendaraan Mobil" },
  { product_code: "travel",     product_name: "Perjalanan" },
  { product_code: "cargo",      product_name: "Kargo" },
  { product_code: "kecelakaan", product_name: "Kecelakaan Diri" },
  { product_code: "aep",        product_name: "AEP" },
  { product_code: "other",      product_name: "Lainnya" },
]


export const EMPTY = {
  insurer_id: "", customer_id: "", policy_number: "", product_type: "",
  coverage_start: "", coverage_end: "",
  sum_insured: "",        // formatted IDR string
  premium_amount: "",     // formatted IDR string
  materai_amount: "",     // formatted IDR string
  biaya_polis: "",        // formatted IDR string
  diskon: "",             // formatted IDR string
  commission_rate: "",
  commission_tax_rate: "2.5",  // displayed as %, stored as decimal on submit
  construction_class: "",
  risk_address: "", risk_village: "", risk_district: "", risk_city: "", risk_province: "",
  risk_postal_code: "", risk_latitude: "", risk_longitude: "",
  policy_year: "1", object_insured: "", insured_name: "", coverage_notes: "", notes: "",
  issuing_agent_id: "",   // sub-agent; "" = main agent directly
  // v2.1.0: foreign currency, covernote, per-policy renewal lead time
  currency: "IDR", exchange_rate: "", sum_insured_fc: "", premium_fc: "",
  covernote_number: "", covernote_date: "", covernote_expiry: "", renewal_lead_days: "",
}

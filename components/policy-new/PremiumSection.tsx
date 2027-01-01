"use client"

import { Box, Flex, Grid, Input, Text } from "@chakra-ui/react"
import { LuZap } from "react-icons/lu"
import { fmtIDR } from "@/lib/format"
import { INPUT, INPUT_LG, toIDR, Section, FField, errBorder } from "./shared"
import { type PolicyForm } from "./usePolicyForm"

/** Period, premium, fees and the commission preview. */
/** `part` renders only the period block or only the premium block, so the page can place coverage items between them. */
export function PremiumSection({ m, part }: { m: PolicyForm; part?: "period" | "premium" }) {
  const { form, masterProducts, commissionSource, setCommissionSource, hasAutoFill, displaySI, displayPremium, commissionAmount, commissionTaxAmount, netCommissionAmount, customerPremiumAmount, duration, set, handleStartDate, handleEndDate, fieldErrors } = m

  return (
    <>
      {/* Periode */}
      {part !== "premium" && (
      <Section title="Periode Pertanggungan">
        <Flex flexDir="column" gap="12px">
          <Grid templateColumns={{ base: "1fr", sm: "1fr auto 1fr" }} gap="12px" alignItems="end">
            <FField block label="Mulai" required error={fieldErrors.coverage_start}>
              <Input
                {...INPUT} {...errBorder(fieldErrors.coverage_start)} w="100%" type="date"
                value={form.coverage_start}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleStartDate(e.target.value)}
                required
              />
            </FField>
            <Flex display={{ base: "none", sm: "flex" }} h="40px" align="center" justify="center" color="#64748B" fontSize="15px" aria-hidden>
              →
            </Flex>
            <FField block label="Selesai" required error={fieldErrors.coverage_end}>
              <Input
                {...INPUT} {...errBorder(fieldErrors.coverage_end)} w="100%" type="date"
                value={form.coverage_end}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleEndDate(e.target.value)}
                required
              />
            </FField>
          </Grid>
          {duration && (
            <Flex>
              <Box px="12px" py="4px" borderRadius="20px" bg="#DBEAFE">
                <Text fontSize="13px" fontWeight="semibold" color="#1D4ED8">Durasi {duration}</Text>
              </Box>
            </Flex>
          )}
        </Flex>
      </Section>
      )}

      {/* Premi & Komisi */}
      {part !== "period" && (
      <Section title="Premi & Komisi">
        <Flex flexDir="column" gap="16px">

          <Grid templateColumns={{ base: "1fr", sm: "repeat(2, minmax(0, 1fr))" }} gap="16px" alignItems="start">
            <FField
              block labelMinH="40px"
              label="Nilai Pertanggungan / TSI (IDR)" required
              hint={hasAutoFill ? "Auto dari item coverage" : "Isi item coverage dulu"}
            >
              <Input
                {...INPUT_LG} w="100%"
                inputMode="numeric" placeholder="0"
                value={displaySI}
                disabled={!hasAutoFill}
                readOnly={hasAutoFill}
                bg="#F8FAFC"
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("sum_insured", toIDR(e.target.value))
                }
              />
            </FField>
            <FField
              block labelMinH="40px"
              label="Premi Nett (IDR)" required
              hint={hasAutoFill ? "Auto dari item coverage" : "Isi item coverage dulu"}
            >
              <Input
                {...INPUT_LG} w="100%"
                inputMode="numeric" placeholder="0"
                value={displayPremium}
                disabled={!hasAutoFill}
                readOnly={hasAutoFill}
                bg="#F8FAFC"
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("premium_amount", toIDR(e.target.value))
                }
              />
            </FField>
          </Grid>

          <Grid templateColumns={{ base: "1fr", sm: "repeat(3, minmax(0, 1fr))" }} gap="16px" alignItems="start">
            <FField block label="Materai (IDR)">
              <Input
                {...INPUT_LG} w="100%"
                inputMode="numeric" placeholder="0"
                value={form.materai_amount}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("materai_amount", toIDR(e.target.value))
                }
              />
            </FField>
            <FField block label="Biaya Polis (IDR)">
              <Input
                {...INPUT_LG} w="100%"
                inputMode="numeric" placeholder="0"
                value={form.biaya_polis}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("biaya_polis", toIDR(e.target.value))
                }
              />
            </FField>
            <FField block label="Diskon (IDR)" error={fieldErrors.diskon}>
              <Input
                {...INPUT_LG} {...errBorder(fieldErrors.diskon)} w="100%"
                inputMode="numeric" placeholder="0"
                value={form.diskon}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("diskon", toIDR(e.target.value))
                }
              />
            </FField>
          </Grid>

          <Flex
            align="center" justify="space-between" gap="16px"
            px="16px" py="12px" borderRadius="8px"
            bg="#EFF6FF" border="1px solid" borderColor="#BFDBFE"
          >
            <Text fontSize="14px" color="#1D4ED8" fontWeight="semibold">Tagihan Nasabah (perkiraan)</Text>
            <Text fontSize="16px" color="#1D4ED8" fontWeight="bold">
              {fmtIDR(customerPremiumAmount)}
            </Text>
          </Flex>

          {/* Commission */}
          <Box bg="#F8FAFC" borderRadius="10px" border="1px solid" borderColor="#E2E8F0" p="14px">
            <Flex align="center" gap="8px" mb="10px" flexWrap="wrap">
              <Text fontSize="14px" fontWeight="semibold" color="#1C2833">Komisi</Text>
              {commissionSource?.kind === "product" && (
                <Flex align="center" gap="4px" px="8px" py="2px" borderRadius="20px" bg="#DBEAFE">
                  <LuZap size={10} color="#1D4ED8" />
                  <Text fontSize="13px" color="#1D4ED8" fontWeight="semibold">Auto: {commissionSource.name}</Text>
                </Flex>
              )}
              {commissionSource?.kind === "manual" && (
                <Box px="8px" py="2px" borderRadius="20px" bg="#F1F5F9">
                  <Text fontSize="13px" color="#64748B">Custom</Text>
                </Box>
              )}
              {!commissionSource && masterProducts.length > 0 && (
                <Text fontSize="13px" color="#64748B">Pilih produk untuk auto-isi</Text>
              )}
            </Flex>
            <Grid templateColumns="repeat(auto-fit, minmax(min(100%, 150px), 1fr))" gap="16px">
              {/* Rate inputs */}
              <Flex flexDir="column" gap="4px">
                <Text fontSize="13px" color="#64748B">Rate Komisi</Text>
                <Flex align="center" gap="6px">
                  <Input
                    bg="white" border="1px solid" borderColor="#E2E8F0"
                    borderRadius="8px" fontSize="15px" fontWeight="semibold" color="#1C2833"
                    h="40px" flex="1" minW="0" type="number" min={0} max={100} step="0.01"
                    placeholder="0"
                    value={form.commission_rate}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      set("commission_rate", e.target.value)
                      setCommissionSource({ kind: "manual" })
                    }}
                  />
                  <Text fontSize="15px" color="#64748B">%</Text>
                </Flex>
              </Flex>
              <Flex flexDir="column" gap="4px">
                <Text fontSize="13px" color="#64748B">PPh / Pajak</Text>
                <Flex align="center" gap="6px">
                  <Input
                    bg="white" border="1px solid" borderColor="#E2E8F0"
                    borderRadius="8px" fontSize="15px" fontWeight="semibold" color="#1C2833"
                    h="40px" flex="1" minW="0" type="number" min={0} max={100} step="0.01"
                    placeholder="2.5"
                    value={form.commission_tax_rate}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      set("commission_tax_rate", e.target.value)
                    }
                  />
                  <Text fontSize="15px" color="#64748B">%</Text>
                </Flex>
              </Flex>

              {/* Breakdown preview */}
              {commissionAmount > 0 && (
                <Box gridColumn="1 / -1" px="14px" py="10px" borderRadius="10px" bg="#F0FDF4" border="1px solid" borderColor="#BBF7D0">
                  <Text fontSize="13px" color="#64748B" mb="6px" fontWeight="semibold">ESTIMASI KOMISI</Text>
                  <Flex justify="space-between" align="center" mb="2px">
                    <Text fontSize="13px" color="#64748B">Gross</Text>
                    <Text fontSize="14px" fontWeight="semibold" color="#16A34A">{fmtIDR(commissionAmount)}</Text>
                  </Flex>
                  {commissionTaxAmount > 0 && (
                    <Flex justify="space-between" align="center" mb="2px">
                      <Text fontSize="13px" color="#64748B">PPh ({form.commission_tax_rate}%)</Text>
                      <Text fontSize="13px" color="#DC2626">−{fmtIDR(commissionTaxAmount)}</Text>
                    </Flex>
                  )}
                  <Box borderTop="1px solid" borderColor="#BBF7D0" pt="4px" mt="4px">
                    <Flex justify="space-between" align="center">
                      <Text fontSize="13px" color="#15803D" fontWeight="semibold">Net</Text>
                      <Text fontSize="15px" fontWeight="bold" color="#15803D">{fmtIDR(netCommissionAmount)}</Text>
                    </Flex>
                  </Box>
                </Box>
              )}
            </Grid>
          </Box>

        </Flex>
      </Section>
      )}
    </>
  )
}

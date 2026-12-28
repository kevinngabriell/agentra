"use client"

import { Box, Flex, Grid, Input, Text } from "@chakra-ui/react"
import { LuZap } from "react-icons/lu"
import { fmtIDR } from "@/lib/format"
import { INPUT, INPUT_LG, toIDR, Section, FField, errBorder } from "./shared"
import { type PolicyForm } from "./usePolicyForm"

/** Period, premium, fees and the commission preview. */
export function PremiumSection({ m }: { m: PolicyForm }) {
  const { form, masterProducts, commissionSource, setCommissionSource, hasAutoFill, displaySI, displayPremium, commissionAmount, commissionTaxAmount, netCommissionAmount, customerPremiumAmount, duration, set, handleStartDate, handleEndDate, fieldErrors } = m

  return (
    <>
      {/* Periode */}
      <Section title="Periode Pertanggungan">
        <Flex gap="12px" align="center" flexWrap="wrap">
          <FField label="Mulai" required error={fieldErrors.coverage_start}>
            <Input
              {...INPUT} {...errBorder(fieldErrors.coverage_start)} w="160px" type="date"
              value={form.coverage_start}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleStartDate(e.target.value)}
              required
            />
          </FField>
          <Text color="#64748B" fontSize="15px">→</Text>
          <FField label="Selesai" required error={fieldErrors.coverage_end}>
            <Input
              {...INPUT} {...errBorder(fieldErrors.coverage_end)} w="160px" type="date"
              value={form.coverage_end}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleEndDate(e.target.value)}
              required
            />
          </FField>
          {duration && (
            <Box px="12px" py="5px" borderRadius="20px" bg="#DBEAFE">
              <Text fontSize="13px" fontWeight="semibold" color="#1D4ED8">{duration}</Text>
            </Box>
          )}
        </Flex>
      </Section>

      {/* Premi & Komisi */}
      <Section title="Premi & Komisi">
        <Flex flexDir="column" gap="16px">

          <Grid templateColumns="repeat(auto-fit, minmax(min(100%, 200px), 1fr))" gap="16px">
            <FField
              label="Nilai Pertanggungan / TSI (IDR)" required
              hint={hasAutoFill ? "Auto dari item coverage" : undefined}
            >
              <Input
                {...INPUT_LG} w="100%"
                inputMode="numeric" placeholder="0"
                value={displaySI}
                readOnly={hasAutoFill}
                bg={hasAutoFill ? "#F8FAFC" : "white"}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("sum_insured", toIDR(e.target.value))
                }
              />
            </FField>
            <FField
              label="Premi Nett (IDR)" required
              hint={hasAutoFill ? "Auto dari item coverage" : undefined}
            >
              <Input
                {...INPUT_LG} w="100%"
                inputMode="numeric" placeholder="0"
                value={displayPremium}
                readOnly={hasAutoFill}
                bg={hasAutoFill ? "#F8FAFC" : "white"}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("premium_amount", toIDR(e.target.value))
                }
              />
            </FField>
          </Grid>

          <Grid templateColumns="repeat(auto-fit, minmax(min(100%, 130px), 1fr))" gap="16px">
            <FField label="Materai (IDR)">
              <Input
                {...INPUT_LG} w="100%"
                inputMode="numeric" placeholder="0"
                value={form.materai_amount}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("materai_amount", toIDR(e.target.value))
                }
              />
            </FField>
            <FField label="Biaya Polis (IDR)">
              <Input
                {...INPUT_LG} w="100%"
                inputMode="numeric" placeholder="0"
                value={form.biaya_polis}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("biaya_polis", toIDR(e.target.value))
                }
              />
            </FField>
            <FField label="Diskon (IDR)" error={fieldErrors.diskon}>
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

          <Flex justify="flex-end">
            <Flex
              align="center" justify="space-between"
              px="14px" py="8px" borderRadius="8px"
              bg="#EFF6FF" border="1px solid" borderColor="#BFDBFE"
              w={{ base: "100%", sm: "auto" }} minW={{ sm: "240px" }} gap="16px"
            >
              <Text fontSize="14px" color="#1D4ED8" fontWeight="semibold">Tagihan Nasabah (perkiraan)</Text>
              <Text fontSize="15px" color="#1D4ED8" fontWeight="bold">
                {fmtIDR(customerPremiumAmount)}
              </Text>
            </Flex>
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
    </>
  )
}

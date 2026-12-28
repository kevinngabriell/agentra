"use client"

import { Box, Flex, Input, Text, Textarea } from "@chakra-ui/react"
import { SearchSelect } from "@/components/ui/search-select"
import { localISODate } from "@/lib/format"
import { CURRENCIES } from "@/lib/api/schedules"
import { Section, FField, errBorder } from "./shared"
import { type PolicyForm } from "./usePolicyForm"

/** Foreign currency, covernote, renewal reminder and notes. */
export function ExtraSections({ m }: { m: PolicyForm }) {
  const { form, riskGroup, set, fieldErrors } = m

  return (
    <>
      {/* v2.1.0: currency, covernote, renewal lead time */}
      <Section title="Mata Uang, Covernote & Pengingat (Opsional)">
        <Flex flexDir="column" gap="12px">
          {riskGroup === "travel" && form.coverage_start && form.coverage_start <= localISODate() && (
            <Box px="12px" py="8px" bg="#FFFBEB" border="1px solid" borderColor="#FDE68A" borderRadius="8px">
              <Text fontSize="13px" color="#92400E">Polis perjalanan mulai hari ini atau sebelumnya. Pastikan sertifikat terbit sebelum keberangkatan; penanggung bisa menolak polis yang dibuat setelah perjalanan dimulai.</Text>
            </Box>
          )}
          <Flex gap="12px" flexDir={{ base: "column", md: "row" }}>
            <FField label="Mata uang polis">
              <SearchSelect value={form.currency} onChange={(v) => set("currency", v || "IDR")} options={CURRENCIES.map(c => ({ value: c, label: c }))} />
            </FField>
            {form.currency !== "IDR" && (
              <>
                <FField label={`Kurs 1 ${form.currency} (Rp)`} hint="Nilai rupiah di atas memakai kurs ini" error={fieldErrors.exchange_rate}>
                  <Input bg="white" border="1px solid" borderColor="#E2E8F0" {...errBorder(fieldErrors.exchange_rate)} borderRadius="8px" fontSize="14px" inputMode="decimal"
                    value={form.exchange_rate} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("exchange_rate", e.target.value.replace(/[^\d.,]/g, ""))} />
                </FField>
                <FField label={`TSI (${form.currency})`}>
                  <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" inputMode="decimal"
                    value={form.sum_insured_fc} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("sum_insured_fc", e.target.value.replace(/[^\d.]/g, ""))} />
                </FField>
                <FField label={`Premi (${form.currency})`}>
                  <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" inputMode="decimal"
                    value={form.premium_fc} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("premium_fc", e.target.value.replace(/[^\d.]/g, ""))} />
                </FField>
              </>
            )}
          </Flex>
          <Flex gap="12px" flexDir={{ base: "column", md: "row" }}>
            <FField label="No. covernote">
              <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" maxLength={60}
                value={form.covernote_number} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("covernote_number", e.target.value)} />
            </FField>
            <FField label="Tanggal covernote">
              <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" type="date"
                value={form.covernote_date} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("covernote_date", e.target.value)} />
            </FField>
            <FField label="Covernote berlaku s/d" hint="Diingatkan bila polis asli belum diterima">
              <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" type="date"
                value={form.covernote_expiry} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("covernote_expiry", e.target.value)} />
            </FField>
            <FField label="Ingatkan perpanjangan (hari)" hint="Kosong = pengaturan umum">
              <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" inputMode="numeric" maxLength={3} placeholder="90"
                value={form.renewal_lead_days} onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("renewal_lead_days", e.target.value.replace(/\D/g, ""))} />
            </FField>
          </Flex>
        </Flex>
      </Section>

      {/* Notes */}
      <Section title="Catatan (Opsional)">
        <Flex flexDir="column" gap="12px">
          <FField label="Catatan Coverage">
            <Textarea
              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
              fontSize="14px" color="#1C2833" rows={3}
              placeholder="Klausul khusus, pengecualian, ekstensi coverage..."
              value={form.coverage_notes}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => set("coverage_notes", e.target.value)}
            />
          </FField>
          <FField label="Catatan Internal">
            <Textarea
              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
              fontSize="14px" color="#1C2833" rows={3}
              placeholder="Catatan untuk agen, tidak terlihat oleh nasabah..."
              value={form.notes}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => set("notes", e.target.value)}
            />
          </FField>
        </Flex>
      </Section>
    </>
  )
}

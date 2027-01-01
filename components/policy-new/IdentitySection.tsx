"use client"

import { Box, Flex, Input, Text } from "@chakra-ui/react"
import { LuZap } from "react-icons/lu"
import { SearchSelect } from "@/components/ui/search-select"
import { SubAgentSelect } from "@/components/sub-agents"
import { INPUT, Section, FField, errBorder } from "./shared"
import { type PolicyForm } from "./usePolicyForm"
import { CustomerField } from "./CustomerField"

/** Customer, insurer, policy number and product. */
export function IdentitySection({ m }: { m: PolicyForm }) {
  const { form, insurers, prefixHint, productOptions, typeInfo, isFireProduct, set, handleProductChange, handleInsurerChange, handlePolicyNumber, applyPrefixHint, fieldErrors } = m

  return (
    <Section title="Identitas Polis">
      <Flex flexDir="column" gap="16px">

        <CustomerField value={form.customer_id} onChange={(v) => set("customer_id", v)} error={fieldErrors.customer_id} />

        <FField block label="Sub-Agen" hint="Opsional — terisi otomatis dari sub-agen yang merujuk nasabah ini">
          <SubAgentSelect value={form.issuing_agent_id} onChange={(v) => set("issuing_agent_id", v)} />
        </FField>

        <FField block label="Perusahaan Asuransi" required error={fieldErrors.insurer_id}>
          <SearchSelect
            w="100%"
            invalid={!!fieldErrors.insurer_id}
            value={form.insurer_id}
            onChange={v => handleInsurerChange(v)}
            placeholder="Pilih insurer"
            options={insurers.map(i => ({ value: i.insurer_id, label: i.name }))}
            clearable
          />
        </FField>

        <FField block label="Nomor Polis" required error={fieldErrors.policy_number}>
          <Input
            {...INPUT} w="100%" {...errBorder(fieldErrors.policy_number)}
            placeholder="Contoh: 01/001/2024/00001"
            value={form.policy_number}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => handlePolicyNumber(e.target.value)}
            required
          />
          {prefixHint && (
            <Flex
              align="center" gap="6px" mt="2px" px="10px" py="7px"
              bg="#FFFBEB" border="1px solid" borderColor="#FDE68A" borderRadius="6px"
              cursor="pointer" onClick={applyPrefixHint} _hover={{ bg: "#FEF3C7" }}
              role="button" tabIndex={0}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); applyPrefixHint() } }}
            >
              <LuZap size={11} color="#D97706" />
              <Text fontSize="13px" color="#92400E">
                Prefiks &ldquo;{form.policy_number.slice(0, 2)}&rdquo; → <Text as="strong">{prefixHint.product_name}</Text>{" "}
                ({parseFloat(prefixHint.commission_rate).toFixed(0)}%) — Klik terapkan
              </Text>
            </Flex>
          )}
        </FField>

        <Flex gap="12px" w="100%">
          <Box flex="1" minW="0">
            <FField block label="Jenis Produk" required error={fieldErrors.product_type}>
              <SearchSelect
                w="100%"
                invalid={!!fieldErrors.product_type}
                disabled={!form.insurer_id}
                value={form.product_type}
                onChange={handleProductChange}
                placeholder={form.insurer_id ? "Pilih produk" : "Pilih insurer dulu"}
                options={productOptions.map(p => ({ value: p.product_code, label: p.product_name }))}
                clearable
              />
            </FField>
          </Box>
          <Box w="72px" flexShrink={0}>
            <FField block label="Tahun">
              <Input
                {...INPUT} w="100%" type="number" min={1} max={10}
                value={form.policy_year}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("policy_year", e.target.value)}
              />
            </FField>
          </Box>
        </Flex>

        {isFireProduct && (
          <FField block label="Kelas Konstruksi Bangunan" hint="Wajib untuk produk kebakaran">
            <SearchSelect
              w="100%"
              value={form.construction_class}
              onChange={v => set("construction_class", v)}
              placeholder="Pilih kelas konstruksi"
              options={(typeInfo?.options.construction_class ?? []).map(value => ({ value, label: typeInfo?.option_labels?.construction_class?.[value] ?? value }))}
              clearable
            />
          </FField>
        )}

        {!isFireProduct && (
          <FField block label="Objek Pertanggungan">
            <Input
              {...INPUT} w="100%"
              placeholder="Mis: Honda Civic 2020 B 1234 ABC"
              value={form.object_insured}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("object_insured", e.target.value)}
            />
          </FField>
        )}

        <FField block label="Nama Tertanggung" hint="Opsional — kosongkan untuk memakai nama nasabah">
          <Input
            {...INPUT} w="100%"
            placeholder="Kosongkan untuk memakai nama nasabah"
            value={form.insured_name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("insured_name", e.target.value)}
          />
        </FField>

      </Flex>
    </Section>
  )
}

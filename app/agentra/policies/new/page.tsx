"use client"

import { Box, Button, Flex, Text } from "@chakra-ui/react"
import { LuArrowLeft, LuFileText } from "react-icons/lu"
import { RISK_GROUP_LABELS } from "@/lib/api/risk-details"
import { DraftTermsEditor } from "@/components/policy-terms"
import { RiskDetailsFields } from "@/components/risk-details"
import { CoverageItemsSection } from "@/components/policy-new/CoverageItemsSection"
import { CoassuranceDraftSection } from "@/components/policy-new/CoassuranceDraftSection"
import { IdentitySection } from "@/components/policy-new/IdentitySection"
import { RiskLocationSection } from "@/components/policy-new/RiskLocationSection"
import { PremiumSection } from "@/components/policy-new/PremiumSection"
import { ExtraSections } from "@/components/policy-new/ExtraSections"
import { usePolicyForm } from "@/components/policy-new/usePolicyForm"
import { Section } from "@/components/policy-new/shared"
import { ErrorAlert } from "@/components/ui/error-alert"

const FORM_ID = "policy-new-form"

export default function NewPolicy() {
  const m = usePolicyForm()
  const {
    router, form, riskGroup, riskForm, setRiskForm, riskMembers, setRiskMembers, isFireProduct, loadError, submit,
    error, submitting, localCoverages, setLocalCoverages, covTotalSI, covTotalPremium, draftTerms, setDraftTerms,
    isCoassurance, setIsCoassurance, coassurances, setCoassurances, fieldErrors, clearFieldErrors,
  } = m

  return (
    <Box bg="#F4F6F9">

      <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "32px" }}>

        <Flex flexDir="column" gap="20px" p={{ base: "16px", md: "32px" }}>

          {/* Header */}
          <Flex align="center" gap="12px">
            <Button size="sm" variant="ghost" color="#64748B" onClick={() => router.back()} px="0" aria-label="Kembali">
              <LuArrowLeft size={16} />
            </Button>
            <Box p="8px" bg="#EFF6FF" borderRadius="10px" color="#1D4ED8">
              <LuFileText size={20} />
            </Box>
            <Flex flexDir="column">
              <Text color="#1C2833" fontSize="17px" fontWeight="bold">Tambah Polis Baru</Text>
              <Text color="#64748B" fontSize="13px">Lengkapi semua informasi polis</Text>
            </Flex>
          </Flex>

          {loadError && <ErrorAlert status="error" message={loadError.message} requestId={loadError.requestId} />}

          <form id={FORM_ID} onSubmit={submit} noValidate>
            <Flex gap="16px" align="flex-start" flexWrap="wrap">

              {/* LEFT: identitas polis, detail risiko, co-asuransi, data tambahan */}
              <Flex flexDir="column" gap="16px" flex="1" minW="340px">
                <IdentitySection m={m} />

                {riskGroup && (
                  <Section title={RISK_GROUP_LABELS[riskGroup]}>
                    <RiskDetailsFields
                      group={riskGroup}
                      form={riskForm} onChange={(p) => { setRiskForm(f => ({ ...f, ...p })); clearFieldErrors("risk_details") }}
                      members={riskMembers} onMembersChange={(v) => { setRiskMembers(v); clearFieldErrors("risk_details") }}
                      coverage={{ start: form.coverage_start, end: form.coverage_end }}
                      error={fieldErrors.risk_details}
                    />
                  </Section>
                )}

                {isFireProduct && <RiskLocationSection m={m} />}

                <CoassuranceDraftSection enabled={isCoassurance} onEnabledChange={setIsCoassurance} items={coassurances} onChange={(v) => { setCoassurances(v); clearFieldErrors("coassurance") }} error={fieldErrors.coassurance} />

                <ExtraSections m={m} />
              </Flex>

              {/* RIGHT: periode, premi, coverage, ketentuan */}
              <Flex flexDir="column" gap="16px" flex="1" minW="320px">
                <PremiumSection m={m} />

                <CoverageItemsSection items={localCoverages} onChange={setLocalCoverages} totalSumInsured={covTotalSI} totalPremium={covTotalPremium} />

                <DraftTermsEditor
                  terms={draftTerms}
                  onChange={setDraftTerms}
                  coverages={localCoverages.map(c => ({ coverage_id: c._id, coverage_type: c.coverage_type, coverage_label: c.coverage_label || null }))}
                />
              </Flex>

            </Flex>

            {error && <Box mt="16px"><ErrorAlert status="error" message={error.message} requestId={error.requestId} /></Box>}
          </form>

        </Flex>

        {/* Action bar: stays visible while the long form is scrolled */}
        <Flex
          position="sticky" bottom="0" zIndex={10}
          bg="white" borderTop="1px solid" borderColor="#E2E8F0"
          /* Right padding keeps the buttons clear of the fixed "Butuh Bantuan?" button (components/layout/HelpButton.tsx). */
          pl={{ base: "16px", md: "32px" }} pr={{ base: "16px", md: "220px" }} py="12px"
          justify="flex-end" align="center" gap="12px"
        >
          <Button
            variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="14px"
            onClick={() => router.back()} type="button"
          >
            Batal
          </Button>
          <Button
            type="submit" form={FORM_ID}
            bg="#0D1B3E" color="white" fontSize="14px" fontWeight="semibold"
            loading={submitting} _hover={{ bg: "#1A2F5C" }}
          >
            Simpan Polis
          </Button>
        </Flex>

      </Box>

    </Box>
  )
}

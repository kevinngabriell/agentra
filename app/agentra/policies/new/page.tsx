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
import { MOBILE_NAV_HEIGHT } from "@/components/layout/MobileBottomNav"

const FORM_ID = "policy-new-form"
/** Height of the desktop TopBar (components/layout/TopBar.tsx); the form area fills the rest of the viewport. */
const TOPBAR_HEIGHT = "76px"

export default function NewPolicy() {
  const m = usePolicyForm()
  const {
    router, form, riskGroup, riskForm, setRiskForm, riskMembers, setRiskMembers, isFireProduct, loadError, submit,
    error, submitting, localCoverages, setLocalCoverages, covTotalSI, covTotalPremium, draftTerms, setDraftTerms,
    isCoassurance, setIsCoassurance, coassurances, setCoassurances, fieldErrors, clearFieldErrors,
  } = m

  return (
    // Desktop: the page is pinned to the visible area below the TopBar and beside the sidebar, and the form area
    // is the scroll container, so the action bar (sticky inside it) stays at the bottom of the screen.
    // Pinning to top/bottom instead of using 100vh keeps it correct regardless of browser chrome.
    // Below lg the document scrolls, and the action bar sticks just above the bottom nav.
    <Box
      bg="#F4F6F9"
      position={{ lg: "fixed" }} top={{ lg: TOPBAR_HEIGHT }} left={{ lg: "250px" }} right={{ lg: 0 }} bottom={{ lg: 0 }}
      overflow={{ lg: "hidden" }} display={{ lg: "flex" }} flexDir="column" pb={{ base: MOBILE_NAV_HEIGHT, lg: 0 }}
    >

      <Box
        pt={{ base: "56px", lg: 0 }} pb={{ base: "72px", lg: "32px" }}
        flex={{ lg: "1" }} minH={{ lg: 0 }} overflowY={{ lg: "auto" }}
      >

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
              <Flex flexDir="column" gap="16px" flex="1" minW={{ base: "100%", md: "320px" }}>
                <IdentitySection m={m} />

                {riskGroup && (
                  <Section title={RISK_GROUP_LABELS[riskGroup]}>
                    <RiskDetailsFields
                      group={riskGroup}
                      form={riskForm} onChange={(p) => { setRiskForm(f => ({ ...f, ...p })); clearFieldErrors("risk_details", "pa_passenger_seats") }}
                      members={riskMembers} onMembersChange={(v) => { setRiskMembers(v); clearFieldErrors("risk_details") }}
                      coverage={{ start: form.coverage_start, end: form.coverage_end }}
                      error={fieldErrors.risk_details}
                      seatsError={fieldErrors.pa_passenger_seats}
                    />
                  </Section>
                )}

                {isFireProduct && <RiskLocationSection m={m} />}

                <CoassuranceDraftSection enabled={isCoassurance} onEnabledChange={setIsCoassurance} items={coassurances} onChange={(v) => { setCoassurances(v); clearFieldErrors("coassurance") }} error={fieldErrors.coassurance} />

                <ExtraSections m={m} />
              </Flex>

              {/* RIGHT: periode, premi, coverage, ketentuan */}
              <Flex flexDir="column" gap="16px" flex="1" minW={{ base: "100%", md: "320px" }}>
                <PremiumSection m={m} part="period" />

                <CoverageItemsSection items={localCoverages} onChange={(v) => { setLocalCoverages(v); clearFieldErrors("coverage") }} totalSumInsured={covTotalSI} totalPremium={covTotalPremium} error={fieldErrors.coverage} />

                <PremiumSection m={m} part="premium" />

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

      </Box>

      {/* Action bar: desktop = footer tetap di bawah area scroll (tidak menimpa field); di bawah lg = sticky tepat di atas navigasi bawah */}
      <Flex
        position={{ base: "sticky", lg: "static" }} bottom={{ base: MOBILE_NAV_HEIGHT, lg: 0 }} zIndex={10} flexShrink={0}
        bg="white" borderTop="1px solid" borderColor="#E2E8F0"
        px={{ base: "16px", md: "32px" }} py="12px"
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
  )
}

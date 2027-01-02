"use client"

import { Badge, Box, Button, Flex, Skeleton, Text } from "@chakra-ui/react"
import { useParams, useRouter } from "next/navigation"
import { useCallback, useEffect, useState } from "react"
import { LuArrowLeft, LuFileText } from "react-icons/lu"
import { ClaimsPanel } from "@/components/claims"
import { PolicyMessagesPanel } from "@/components/communications"
import { DocumentsPanel } from "@/components/documents"
import { BillingPanel } from "@/components/endorsements/BillingPanel"
import { PaymentsPanel } from "@/components/payments"
import { CoassuranceSection } from "@/components/policy-detail/CoassuranceSection"
import { DeletePolicyDialog } from "@/components/policy-detail/DeletePolicyDialog"
import { FollowUpDialog, FollowUpList } from "@/components/policy-detail/FollowUps"
import { PolicyChangeDialog } from "@/components/policy-detail/PolicyChangeDialog"
import { PolicyHistory } from "@/components/policy-detail/PolicyHistory"
import { PolicySidebar } from "@/components/policy-detail/PolicySidebar"
import { PolicySummaryCard } from "@/components/policy-detail/PolicySummaryCard"
import { PolicyTermsPanel } from "@/components/policy-terms"
import { RiskDetailsPanel } from "@/components/risk-details"
import { TravelAssistButton } from "@/components/risk-details/TravelAssistButton"
import { LocationsPanel } from "@/components/schedules/LocationsPanel"
import { PartiesPanel } from "@/components/schedules/PartiesPanel"
import { PolicyAdminPanel } from "@/components/schedules/PolicyAdminPanel"
import { RiskEngineeringPanel } from "@/components/schedules/RiskEngineeringPanel"
import { VehiclesPanel } from "@/components/schedules/VehiclesPanel"
import { TasksPanel } from "@/components/tasks"
import { useConfirm } from "@/components/ui/confirm-dialog"
import { LazyPanel } from "@/components/ui/LazyPanel"
import { errorInfo, errorStatus } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import {
  getCoverages, getPolicyDetail, getPolicyLogs, updateRenewalStatus,
  type ApiCoverageItem, type ApiPolicyDetail, type ApiPolicyLog,
} from "@/lib/api/policies"
import type { ChangeKind } from "@/lib/api/policy-change"
import { useProductCatalog } from "@/lib/hooks/useProductCatalog"
import { useProductOptions } from "@/lib/hooks/useProductOptions"

const EMPTY_TOTALS = { total_sum_insured: 0, total_premium: 0 }

export default function PolicyDetail() {
  const productCatalog = useProductOptions()
  const router = useRouter()
  const { confirm, dialog: confirmDialog } = useConfirm()
  const { id } = useParams<{ id: string }>()

  const [policy, setPolicy]   = useState<ApiPolicyDetail | null>(null)
  // Whether the policy's classified product type offers the construction class (undefined until known).
  const { typeInfoOf, error: catalogError } = useProductCatalog()
  const policyTypeInfo = policy ? typeInfoOf(policy.product_type) : null
  const offersClass = policyTypeInfo ? "construction_class" in policyTypeInfo.options : undefined
  // [v2.1.0] Which schedule panels apply: the product type's risk group, with the legacy code rules as fallback.
  const riskGroup = policyTypeInfo?.risk_group
    ?? (policy && ["car", "motorcycle", "motor", "mobil"].includes(policy.product_type.toLowerCase()) ? "motor"
      : policy && (offersClass === true || policy.policy_number.trim().startsWith("01")) ? "fire" : null)
  const constructionClassOptions = [
    { value: "", label: "Tidak ditentukan" },
    ...(policyTypeInfo?.options.construction_class ?? []).map((value) => ({
      value,
      label: policyTypeInfo?.option_labels?.construction_class?.[value] ?? value,
    })),
  ]
  // Which policy id the detail request finished for; `loading` is derived from it.
  const [loadedFor, setLoadedFor] = useState<{ id: string; error: FormError | null } | null>(null)
  const loading = loadedFor?.id !== id
  const error   = loading ? null : loadedFor?.error ?? null
  const [coverages, setCoverages] = useState<ApiCoverageItem[]>([])
  const [coverageTotals, setCoverageTotals] = useState(EMPTY_TOTALS)
  // Start as loading: the first fetch runs from the mount effect, and reloads after an edit
  // keep showing the current rows instead of flashing a spinner.
  const [coverageLoading, setCoverageLoading] = useState(true)
  const [logs, setLogs] = useState<ApiPolicyLog[]>([])
  const [logsLoading, setLogsLoading] = useState(true)
  // Sections that failed to load, shown as a banner so an empty list is never mistaken for "no data" (FF-17).
  const [loadIssues, setLoadIssues] = useState<string[]>([])
  const [actionError, setActionError] = useState<FormError | null>(null)
  const [renewing, setRenewing] = useState(false)
  const [changeKind, setChangeKind] = useState<ChangeKind | null>(null)
  const [followUpOpen, setFollowUpOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const flagIssue = useCallback((name: string, failed: boolean) => {
    setLoadIssues((prev) => failed ? (prev.includes(name) ? prev : [...prev, name]) : prev.filter((n) => n !== name))
  }, [])
  const flagCoassurance = useCallback((failed: boolean) => flagIssue("ko-asuransi", failed), [flagIssue])

  // Only touches state setters, so it is stable and safe to call from the mount effect's callbacks.
  const applyCoverages = useCallback((data: { items?: ApiCoverageItem[]; total_sum_insured?: number; total_premium?: number }) => {
    setCoverages(Array.isArray(data.items) ? data.items : [])
    setCoverageTotals({ total_sum_insured: data.total_sum_insured ?? 0, total_premium: data.total_premium ?? 0 })
  }, [])

  async function loadPolicy() {
    try {
      setPolicy(await getPolicyDetail(id))
      flagIssue("data polis", false)
    } catch { flagIssue("data polis", true) }
  }

  async function loadLogs() {
    try {
      const data = await getPolicyLogs(id)
      setLogs(Array.isArray(data.data) ? data.data : [])
      flagIssue("riwayat", false)
    } catch { flagIssue("riwayat", true) }
  }

  async function loadCoverages() {
    try {
      applyCoverages(await getCoverages(id))
      flagIssue("item pertanggungan", false)
    } catch { flagIssue("item pertanggungan", true) }
  }

  /** After a dialog / panel changed something: policy figures, coverage items and the timeline. */
  async function reloadAll() {
    await Promise.all([loadPolicy(), loadCoverages(), loadLogs()])
  }

  useEffect(() => {

    let cancelled = false
    getPolicyDetail(id)
      .then((p) => {
        if (cancelled) return
        setPolicy(p)
        setLoadedFor({ id, error: null })
      })
      .catch((err: unknown) => {
        if (cancelled || errorStatus(err) === 401) return
        setLoadedFor({ id, error: errorInfo(err, "Detail polis belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") })
      })

    getCoverages(id)
      .then((data) => { if (!cancelled) applyCoverages(data) })
      .catch(() => { if (!cancelled) flagIssue("item pertanggungan", true) })
      .finally(() => { if (!cancelled) setCoverageLoading(false) })

    getPolicyLogs(id)
      .then((data) => { if (!cancelled) setLogs(Array.isArray(data.data) ? data.data : []) })
      .catch(() => { if (!cancelled) flagIssue("riwayat", true) })
      .finally(() => { if (!cancelled) setLogsLoading(false) })

    return () => { cancelled = true }
  }, [id, applyCoverages, flagIssue])

  async function markRenewed() {
    if (!policy) return
    // Marking renewed stops the renewal reminders, so it must be deliberate (FF-31).
    if (!(await confirm({ title: "Tandai polis sudah diperbarui?", message: `Pengingat perpanjangan untuk polis ${policy.policy_number} akan berhenti.`, confirmLabel: "Ya, tandai" }))) return
    setRenewing(true)
    setActionError(null)
    try {
      await updateRenewalStatus(policy.policy_id, "renewed")
      setPolicy((p) => p ? { ...p, renewal_status: "renewed" } : p)
      loadLogs()
    } catch (err: unknown) {
      setActionError(errorInfo(err, "Gagal menandai polis sebagai diperbarui"))
    }
    setRenewing(false)
  }

  const shell = (children: React.ReactNode) => (
    <Box bg="#F4F6F9">
      <Box ml={{ base: 0, lg: "250px" }} pt={{ base: "56px", lg: 0 }} pb={{ base: "150px", lg: "96px" }}>
        {children}
      </Box>
      {confirmDialog}
    </Box>
  )

  if (loading) {
    return shell(
      <Flex flexDir="column" gap="24px" p={{ base: "16px", md: "32px" }}>
        <Skeleton h="32px" w="280px" maxW="100%" borderRadius="8px" />
        <Flex gap="24px" flexDir={{ base: "column", xl: "row" }}>
          <Flex flexDir="column" gap="16px" flex="1">
            <Skeleton h="280px" borderRadius="12px" />
            <Skeleton h="200px" borderRadius="12px" />
            <Skeleton h="180px" borderRadius="12px" />
          </Flex>
          <Flex flexDir="column" gap="16px" w={{ base: "100%", xl: "280px" }}>
            <Skeleton h="300px" borderRadius="12px" />
            <Skeleton h="160px" borderRadius="12px" />
          </Flex>
        </Flex>
      </Flex>
    )
  }

  if (error || !policy) {
    return shell(
      <Flex p="32px" flexDir="column" gap="16px">
        {error ? <ErrorAlert status="error" message={error.message} requestId={error.requestId} /> : <Text color="#DC2626" fontSize="15px">Data polis tidak ditemukan</Text>}
        <Button w="max-content" variant="outline" gap="8px" onClick={() => router.push("/agentra/policies")}>
          <LuArrowLeft size={12} /> Kembali ke Daftar Polis
        </Button>
      </Flex>
    )
  }

  const renewalStatusCfg = {
    pending:   { bg: "#FEF3C7", color: "#D97706", label: "Pending" },
    renewed:   { bg: "#DCFCE7", color: "#16A34A", label: "Diperbarui" },
    lapsed:    { bg: "#FEE2E2", color: "#DC2626", label: "Lapse" },
    cancelled: { bg: "#F1F5F9", color: "#64748B", label: "Dibatalkan" },
  }[policy.renewal_status] ?? { bg: "#F1F5F9", color: "#64748B", label: policy.renewal_status }

  return shell(
    <Flex flexDir="column" gap="24px" p={{ base: "16px", md: "32px" }}>

      {/* Page header */}
      <Flex align="center" justify="space-between">
        <Flex align="center" gap="12px">
          <Button size="sm" variant="ghost" color="#64748B" onClick={() => router.back()} px="0" aria-label="Kembali">
            <LuArrowLeft size={16} />
          </Button>
          <Box p="8px" bg="#EFF6FF" borderRadius="10px" color="#1D4ED8"><LuFileText size={20} /></Box>
          <Flex align="center" gap="8px" flexWrap="wrap">
            <Text color="#1C2833" fontSize="17px" fontWeight="bold" overflowWrap="anywhere">{policy.policy_number}</Text>
            <Badge px="8px" py="2px" borderRadius="full" fontSize="13px" bg="#DBEAFE" color="#1D4ED8">
              {policy.insurer?.short_name ?? policy.insurer_name}
            </Badge>
            <Badge px="8px" py="2px" borderRadius="full" fontSize="13px" bg={renewalStatusCfg.bg} color={renewalStatusCfg.color}>
              {renewalStatusCfg.label}
            </Badge>
            {Number(policy.is_coassurance) === 1 && (
              <Badge px="8px" py="2px" borderRadius="full" fontSize="13px" bg="#F3E8FF" color="#7C3AED">
                Ko-Asuransi
              </Badge>
            )}
          </Flex>
        </Flex>
      </Flex>

      {loadIssues.length > 0 && (
        <Flex align="center" justify="space-between" gap="12px" flexWrap="wrap" bg="#FEF2F2" border="1px solid" borderColor="#FECACA" borderRadius="10px" px="16px" py="12px" role="alert">
          <Text color="#991B1B" fontSize="15px">
            Gagal memuat {loadIssues.join(', ')}. Daftar yang kosong di bawah belum tentu berarti tidak ada data.
          </Text>
          <Button size="sm" variant="outline" borderColor="#FCA5A5" color="#991B1B" onClick={reloadAll}>Muat ulang</Button>
        </Flex>
      )}

      {/* Two columns from xl (beside the 250px sidebar there is no room earlier); stacked below it, with the actions column first so it is reachable on a phone (FF-05). */}
      <Flex gap="24px" align="flex-start" flexDir={{ base: "column", xl: "row" }}>
        {/* ── Left column ── */}
        <Flex flexDir="column" gap="16px" flex="1" minW={0} w={{ base: "100%", xl: "auto" }} order={{ base: 2, xl: 1 }}>

          <PolicySummaryCard
            policy={policy}
            productLabel={productCatalog.label(policy.product_type)}
            productTypeInfo={policyTypeInfo}
            catalogError={catalogError}
            coverages={coverages}
            coverageTotals={coverageTotals}
            coverageLoading={coverageLoading}
            onSubAgentChanged={loadPolicy}
          />

          <RiskDetailsPanel
            policy={{ id: policy.policy_id, number: policy.policy_number, coverage_start: policy.coverage_start, coverage_end: policy.coverage_end }}
            onChanged={loadLogs}
          />
          {riskGroup === "travel" && policy.renewal_status !== "cancelled" && (
            <Flex flexDir="column" gap="4px" mt="-8px">
              <TravelAssistButton policyNumber={policy.policy_number} policyId={policy.policy_id} insurerName={policy.insurer_name}
                assistancePhone={policy.insurer_assistance_phone} whatsapp={policy.customer_whatsapp || policy.customer_pic_whatsapp}
                coverageStart={policy.coverage_start} coverageEnd={policy.coverage_end} />
            </Flex>
          )}

          <PolicyTermsPanel policyId={policy.policy_id} coverages={coverages} onChanged={loadLogs} />

          {/* ── v2.1.0 large-account panels ── */}
          <PolicyAdminPanel policy={policy} onChanged={reloadAll} />
          {riskGroup === "fire" && (
            <>
              <LocationsPanel policyId={policy.policy_id} coverages={coverages} cancelled={policy.renewal_status === "cancelled"} onChanged={reloadAll} />
              <RiskEngineeringPanel policyId={policy.policy_id} cancelled={policy.renewal_status === "cancelled"} onChanged={reloadAll}
                refreshKey={coverages.map((c) => c.location_id ?? "").join(",")} />
            </>
          )}
          {riskGroup === "motor" && <VehiclesPanel policyId={policy.policy_id} cancelled={policy.renewal_status === "cancelled"} onChanged={reloadAll} />}
          <LazyPanel><PartiesPanel policyId={policy.policy_id} cancelled={policy.renewal_status === "cancelled"} onChanged={reloadAll} /></LazyPanel>

          <PaymentsPanel
            policy={{ id: policy.policy_id, number: policy.policy_number, cancelled: policy.renewal_status === "cancelled" }}
            customer={{ name: policy.customer_name, whatsapp: policy.customer_whatsapp || policy.customer_pic_whatsapp }}
            onChanged={() => { loadLogs(); loadPolicy() }}
          />

          <BillingPanel
            policy={{
              id: policy.policy_id, number: policy.policy_number, coverage_start: policy.coverage_start, coverage_end: policy.coverage_end,
              cancelled: policy.renewal_status === "cancelled", hasCoverageItems: coverages.length > 0,
            }}
            onChanged={reloadAll}
            refreshKey={`${policy.updated_at ?? ""}|${coverages.map((c) => `${c.coverage_id}:${c.sum_insured}:${c.rate_permille}`).join(",")}`}
          />

          <LazyPanel><PolicyMessagesPanel
            policy={{ id: policy.policy_id, number: policy.policy_number }}
            customer={{ id: policy.customer?.customer_id ?? policy.customer_id, name: policy.customer_name }}
            canSend={!!(policy.customer_whatsapp || policy.customer_pic_whatsapp)}
            onChanged={loadLogs}
          /></LazyPanel>

          <LazyPanel><ClaimsPanel
            policy={{ id: policy.policy_id, number: policy.policy_number, coverage_start: policy.coverage_start, coverage_end: policy.coverage_end, cancelled: policy.renewal_status === "cancelled" }}
            onChanged={loadLogs}
          /></LazyPanel>

          <LazyPanel><TasksPanel link={{ policy_id: policy.policy_id, label: policy.policy_number }} /></LazyPanel>

          <LazyPanel><DocumentsPanel policy={{ id: policy.policy_id, number: policy.policy_number }} onChanged={loadLogs} /></LazyPanel>

          <FollowUpList followUps={policy.follow_ups ?? []} />

          <PolicyHistory logs={logs} loading={logsLoading} />
        </Flex>

        {/* ── Right column ── */}
        <Flex flexDir="column" gap="16px" w={{ base: "100%", xl: "280px" }} flexShrink={0} order={{ base: 1, xl: 2 }}>
          <PolicySidebar
            policy={policy}
            renewing={renewing}
            actionError={actionError}
            onMarkRenewed={markRenewed}
            onEndorse={() => setChangeKind("endorsement")}
            onFollowUp={() => setFollowUpOpen(true)}
            onCorrect={() => setChangeKind("correction")}
            onDelete={() => setDeleteOpen(true)}
          />
          {Number(policy.is_coassurance) === 1 && <CoassuranceSection policyId={policy.policy_id} onLoadIssue={flagCoassurance} />}
        </Flex>
      </Flex>

      {changeKind && (
        <PolicyChangeDialog
          kind={changeKind}
          policy={policy}
          coverages={coverages}
          coverageLoading={coverageLoading}
          isFire={offersClass === true}
          constructionClassOptions={constructionClassOptions}
          onClose={() => setChangeKind(null)}
          onSaved={reloadAll}
        />
      )}
      {followUpOpen && (
        <FollowUpDialog
          policyId={policy.policy_id}
          onClose={() => setFollowUpOpen(false)}
          onSaved={(f) => { setPolicy((p) => p ? { ...p, follow_ups: [f, ...(p.follow_ups ?? [])] } : p); loadLogs() }}
        />
      )}
      {deleteOpen && <DeletePolicyDialog policy={policy} onClose={() => setDeleteOpen(false)} onDeleted={() => router.push("/agentra/policies")} />}
    </Flex>
  )
}

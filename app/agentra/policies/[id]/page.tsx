"use client"

import { LazyPanel } from "@/components/ui/LazyPanel"
import { TopBar } from "@/components/layout"
import { Avatar, Badge, Box, Button, Dialog, Flex, IconButton, Input, Skeleton, Switch, Text, Textarea } from "@chakra-ui/react"
import { useParams, useRouter } from "next/navigation"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
  LuArrowLeft, LuPencil, LuCalendar, LuCreditCard, LuMessageSquare,
  LuPhone, LuMail, LuFileText, LuUser, LuCircleCheck, LuTrash2, LuPlus,
  LuHistory, LuRefreshCw, LuClipboard, LuMapPin, LuFolderOpen, LuShieldAlert,
} from "react-icons/lu"
import { FaWhatsapp } from "react-icons/fa"
import { SearchSelect } from "@/components/ui/search-select"
import { getAccessToken } from "@/lib/auth/session"
import {
  getPolicyDetail, updateRenewalStatus, addPolicyFollowUp,
  updatePolicy, directUpdatePolicy, deletePolicy, getPolicyLogs,
  getCoverages, addCoverage, updateCoverage, deleteCoverage,
  getCoassurance, addCoassuranceParticipant, updateCoassuranceParticipant, removeCoassuranceParticipant,
  type ApiPolicyDetail, type ApiFollowUp, type ApiPolicyLog,
  type ApiCoverageItem, type ApiCoverageType, COVERAGE_TYPE_LABELS,
  type ApiCoassurance,
} from "@/lib/api/policies"
import { useWilayahCascade, type RiskLocationNames } from "@/lib/hooks/useWilayahCascade"
import { useProductCatalog } from "@/lib/hooks/useProductCatalog"
import { DocumentsPanel } from "@/components/documents"
import { ClaimsPanel } from "@/components/claims"
import { TasksPanel } from "@/components/tasks"
import { PaymentsPanel } from "@/components/payments"
import { PolicyMessagesPanel } from "@/components/communications"
import { RiskDetailsPanel } from "@/components/risk-details"
import { PolicyTermsPanel } from "@/components/policy-terms"
import { ChangeKindFields } from "@/components/policy-change/ChangeKindFields"
import { BillingPanel } from "@/components/endorsements/BillingPanel"
import { PolicyAdminPanel } from "@/components/schedules/PolicyAdminPanel"
import { LocationsPanel } from "@/components/schedules/LocationsPanel"
import { RiskEngineeringPanel } from "@/components/schedules/RiskEngineeringPanel"
import { VehiclesPanel } from "@/components/schedules/VehiclesPanel"
import { PartiesPanel } from "@/components/schedules/PartiesPanel"
import { TravelAssistButton } from "@/components/risk-details/TravelAssistButton"
import { CustomerPicker } from "@/components/policy-change/CustomerPicker"
import { CALC_METHOD_LABELS, changeFields, newChange, validateChange, type ChangeInfo, type EndorsementCalcMethod } from "@/lib/api/policy-change"
import { PolicySubAgent } from "@/components/sub-agents"
import { errorMessage, errorStatus, requireSession } from "@/lib/api/client"
import { daysUntilLocal, fmtDateID, getInitials, localISODate, sumPct, whatsappUrl } from "@/lib/format"
import { useConfirm } from "@/components/ui/confirm-dialog"
import { useProductOptions } from "@/lib/hooks/useProductOptions"

// Optional money fields in the endorsement/koreksi forms: an emptied field means 0
// (e.g. removing a discount). The old `Number(x) || undefined` silently kept the old value.
function moneyField(raw: string): number {
  return Number(raw) || 0
}

// Rate stored as a fraction (0.025) → percent string for the form ("2.5"), without float noise.
function pctString(fraction: number | null | undefined): string {
  return String(Math.round((fraction ?? 0) * 100 * 1e6) / 1e6)
}


const ACTION_TYPE_LABELS: Record<string, string> = {
  call:      "Telepon",
  whatsapp:  "WhatsApp",
  email:     "Email",
  visit:     "Kunjungan",
  other:     "Lainnya",
}

// Fire-related fields (construction class, risk location) apply when the policy's classified
// product type offers them (`offersClass`); unclassified products or an unloaded catalogue show none.
function isFirePolicy(offersClass?: boolean): boolean {
  return offersClass === true
}

function formatDate(iso: string) {
  return fmtDateID(iso)
}

function formatDateTime(iso: string) {
  const d = new Date(iso)
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short" }) +
    ", " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false })
}

function fmt(n: number) {
  return "Rp " + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")
}

function formatIDR(raw: string): string {
  return raw.replace(/\D/g, '').replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

// Calendar-day arithmetic (FF-13): the last day of cover still counts as in force.
const daysUntil = daysUntilLocal

const lbl = { color: "#94A3B8", fontSize: "13px", fontWeight: "semibold", letterSpacing: "0.05em" } as const

function ActionIcon({ type }: { type?: string }) {
  if (type === "call") return <LuPhone size={14} />
  if (type === "email") return <LuMail size={14} />
  return <LuMessageSquare size={14} />
}

const LOG_EVENT: Record<string, { label: string; bg: string; color: string }> = {
  policy_created:          { label: "Polis Dibuat",        bg: "#DCFCE7", color: "#16A34A" },
  policy_updated:          { label: "Polis Diperbarui",    bg: "#DBEAFE", color: "#1D4ED8" },
  endorsement:             { label: "Endosemen",           bg: "#FEF3C7", color: "#D97706" },
  payment_status_changed:  { label: "Status Pembayaran",   bg: "#CFFAFE", color: "#0891B2" },
  renewal_status_changed:  { label: "Status Perpanjangan", bg: "#EDE9FE", color: "#7C3AED" },
  followup_logged:         { label: "Hubungi Lagi",           bg: "#F1F5F9", color: "#64748B" },
  document_uploaded:       { label: "Dokumen Diunggah",    bg: "#E0F2FE", color: "#0369A1" },
  document_deleted:        { label: "Dokumen Dihapus",     bg: "#FEE2E2", color: "#DC2626" },
  claim_registered:        { label: "Klaim Didaftarkan",   bg: "#FEE2E2", color: "#DC2626" },
  claim_status_changed:    { label: "Status Klaim",        bg: "#FEF3C7", color: "#B45309" },
  claim_deleted:           { label: "Klaim Dihapus",       bg: "#F1F5F9", color: "#64748B" },
}

/** The API stores log metadata as JSON text; accept either that or an already parsed object. */
function logMeta(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object") return raw as Record<string, unknown>
  if (typeof raw === "string") {
    try { const v = JSON.parse(raw); return v && typeof v === "object" ? v : {} } catch { return {} }
  }
  return {}
}

function LogIcon({ type }: { type: string }) {
  if (type === "policy_created")         return <LuFileText size={14} />
  if (type === "policy_updated")         return <LuPencil size={14} />
  if (type === "endorsement")            return <LuClipboard size={14} />
  if (type === "payment_status_changed") return <LuCreditCard size={14} />
  if (type === "renewal_status_changed") return <LuRefreshCw size={14} />
  if (type === "document_uploaded")      return <LuFolderOpen size={14} />
  if (type === "document_deleted")       return <LuTrash2 size={14} />
  if (type.startsWith("claim_"))         return <LuShieldAlert size={14} />
  return <LuMessageSquare size={14} />
}

const RISK_LABEL = { fontSize: "13px", color: "#5D6D7E", fontWeight: "medium" } as const
const RISK_INPUT = { bg: "white", border: "1px solid", borderColor: "#E2E8F0", borderRadius: "8px", fontSize: "14px", color: "#1C2833" } as const

// Province → City → District → Village cascade for the endorsement/koreksi
// dialogs. Mount this fresh (via a `key` on an ancestor) whenever a dialog
// re-opens so the initial free-text values get a chance to match master data.
function RiskLocationCascadeFields({ value, onChange }: {
  value: RiskLocationNames
  onChange: (patch: Partial<RiskLocationNames>) => void
}) {
  const wilayah = useWilayahCascade(value, onChange)

  return (
    <>
      <Flex gap="10px">
        <Flex flexDir="column" gap="4px" flex="1">
          <Text {...RISK_LABEL}>Provinsi{wilayah.provinceManual ? " (ketik manual)" : ""}</Text>
          {wilayah.provinceManual ? (
            <Input
              {...RISK_INPUT}
              aria-label="Provinsi"
              value={value.risk_province}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ risk_province: e.target.value })}
            />
          ) : (
            <SearchSelect
              ariaLabel="Provinsi"
              value={wilayah.provinceCode}
              onChange={wilayah.selectProvince}
              placeholder="Pilih provinsi"
              options={wilayah.provinces.map(p => ({ value: p.province_code, label: p.province_name }))}
              clearable
            />
          )}
        </Flex>
        <Flex flexDir="column" gap="4px" flex="1">
          <Text {...RISK_LABEL}>Kota/Kabupaten{wilayah.cityManual && !wilayah.provinceManual ? " (ketik manual)" : ""}</Text>
          {wilayah.cityManual ? (
            <Input
              {...RISK_INPUT}
              aria-label="Kota/Kabupaten"
              value={value.risk_city}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ risk_city: e.target.value })}
            />
          ) : (
            <SearchSelect
              disabled={!wilayah.provinceCode || wilayah.cityLoading}
              loading={wilayah.cityLoading}
              ariaLabel="Kota/Kabupaten"
              value={wilayah.cityCode}
              onChange={wilayah.selectCity}
              placeholder={!wilayah.provinceCode ? "Pilih provinsi dahulu" : wilayah.cityLoading ? "Memuat…" : "Pilih kota/kabupaten"}
              options={wilayah.cities.map(c => ({ value: c.city_code, label: c.city_name }))}
              clearable
            />
          )}
        </Flex>
      </Flex>
      <Flex gap="10px">
        <Flex flexDir="column" gap="4px" flex="1">
          <Text {...RISK_LABEL}>Kecamatan{wilayah.districtManual && !wilayah.cityManual ? " (ketik manual)" : ""}</Text>
          {wilayah.districtManual ? (
            <Input
              {...RISK_INPUT}
              aria-label="Kecamatan"
              value={value.risk_district}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ risk_district: e.target.value })}
            />
          ) : (
            <SearchSelect
              disabled={!wilayah.cityCode || wilayah.districtLoading}
              loading={wilayah.districtLoading}
              ariaLabel="Kecamatan"
              value={wilayah.districtCode}
              onChange={wilayah.selectDistrict}
              placeholder={!wilayah.cityCode ? "Pilih kota dahulu" : wilayah.districtLoading ? "Memuat…" : "Pilih kecamatan"}
              options={wilayah.districts.map(d => ({ value: d.district_code, label: d.district_name }))}
              clearable
            />
          )}
        </Flex>
        <Flex flexDir="column" gap="4px" flex="1">
          <Text {...RISK_LABEL}>Kelurahan/Desa{wilayah.villageManual && !wilayah.districtManual ? " (ketik manual)" : ""}</Text>
          {wilayah.villageManual ? (
            <Input
              {...RISK_INPUT}
              aria-label="Kelurahan/Desa"
              value={value.risk_village}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ risk_village: e.target.value })}
            />
          ) : (
            <SearchSelect
              disabled={!wilayah.districtCode || wilayah.villageLoading}
              loading={wilayah.villageLoading}
              ariaLabel="Kelurahan/Desa"
              value={wilayah.villageCode}
              onChange={wilayah.selectVillage}
              placeholder={!wilayah.districtCode ? "Pilih kecamatan dahulu" : wilayah.villageLoading ? "Memuat…" : "Pilih kelurahan/desa"}
              options={wilayah.villages.map(v => ({ value: v.village_code, label: v.village_name }))}
              clearable
            />
          )}
        </Flex>
      </Flex>
    </>
  )
}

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
      : policy && (isFirePolicy(offersClass) || policy.policy_number.trim().startsWith("01")) ? "fire" : null)
  const constructionClassOptions = [
    { value: "", label: "Tidak ditentukan" },
    ...(policyTypeInfo?.options.construction_class ?? []).map((value) => ({
      value,
      label: policyTypeInfo?.option_labels?.construction_class?.[value] ?? value,
    })),
  ]
  // Which policy id the detail request finished for; `loading` is derived from it.
  const [loadedFor, setLoadedFor] = useState<{ id: string; error: string | null } | null>(null)
  const loading = loadedFor?.id !== id
  const error   = loading ? null : loadedFor?.error ?? null
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  // Coverage state
  const [coverages, setCoverages]           = useState<ApiCoverageItem[]>([])
  const [coverageTotals, setCoverageTotals] = useState({ total_sum_insured: 0, total_premium: 0 })
  // Start as loading: the first fetch runs from the mount effect, and reloads after an edit
  // keep showing the current rows instead of flashing a spinner.
  const [coverageLoading, setCoverageLoading] = useState(true)
  const [covDialog, setCovDialog]           = useState<{ open: boolean; editing: ApiCoverageItem | null }>({ open: false, editing: null })
  const [covForm, setCovForm]               = useState({ coverage_type: 'bangunan' as ApiCoverageType, coverage_label: '', sum_insured: '', rate_permille: '', count_in_tsi: true })
  const [covSaving, setCovSaving]           = useState(false)
  const [covError, setCovError]             = useState<string | null>(null)
  const [covToDelete, setCovToDelete]       = useState<ApiCoverageItem | null>(null)
  // Coverage items are saved the moment they are added/edited/deleted (each issues its own change record and
  // note), not when the surrounding Endorsement/Koreksi dialog is saved. Counts them so the dialog can say so
  // and stop offering a "Batal" that cannot undo them (FF-01).
  const [itemOpsDone, setItemOpsDone]         = useState(0)
  // Why a coverage item is being added / changed / removed: a correction or an insurer endorsement.
  const [covChange, setCovChange]             = useState<ChangeInfo>(() => newChange())
  const [covDeleteChange, setCovDeleteChange] = useState<ChangeInfo>(() => newChange())
  const [covDeleting, setCovDeleting]       = useState(false)
  const [covDeleteError, setCovDeleteError] = useState<string | null>(null)

  // Co-assurance state
  const [coassurances, setCoassurances]     = useState<ApiCoassurance[]>([])
  const [caLoading, setCaLoading]           = useState(false)
  const [caEditDialog, setCaEditDialog]     = useState(false)
  const [caEditForm, setCaEditForm]         = useState({
    co_insurer_name: '', share_percent: '', is_leader: false,
    sum_insured_share: '', premium_share: '', commission_rate: '',
  })
  const [editingCaItem, setEditingCaItem]   = useState<ApiCoassurance | null>(null)
  const [caEditError, setCaEditError]       = useState<string | null>(null)
  const [caEditSaving, setCaEditSaving]     = useState(false)
  const [caToDelete, setCaToDelete]         = useState<ApiCoassurance | null>(null)
  const [caDeleting, setCaDeleting]         = useState(false)
  const [caDeleteError, setCaDeleteError]   = useState<string | null>(null)

  // Follow-up dialog state
  const [fuDialog, setFuDialog]             = useState(false)
  const [fuForm, setFuForm]                 = useState({ action_type: "whatsapp", notes: "", outcome: "" })
  const [fuError, setFuError]               = useState<string | null>(null)

  // Logs state
  const [logs, setLogs]               = useState<ApiPolicyLog[]>([])
  const [logsLoading, setLogsLoading] = useState(true)

  // Koreksi (direct update / PATCH) dialog state
  const [koreksiDialog, setKoreksiDialog] = useState(false)
  const [koreksiKey, setKoreksiKey]       = useState(0)
  const [koreksiFo, setKoreksiFo]         = useState({
    policy_number: '',
    sum_insured: '', premium_amount: '', materai_amount: '',
    biaya_polis: '', diskon: '',
    commission_rate: '', commission_tax_rate: '',
    coverage_end: '', object_insured: '', insured_name: '', coverage_notes: '', notes: '',
    construction_class: '',
    risk_address: '', risk_village: '', risk_district: '', risk_city: '', risk_province: '',
    risk_postal_code: '', risk_latitude: '', risk_longitude: '',
  })
  const [koreksiSaving, setKoreksiSaving] = useState(false)
  // Required reason for the correction, and the nasabah when the agent picked the wrong one.
  const [koreksiReason, setKoreksiReason] = useState('')
  const [koreksiCustomer, setKoreksiCustomer] = useState<{ customer_id: string; display_name: string } | null>(null)
  const [koreksiError, setKoreksiError] = useState<string | null>(null)

  // Delete dialog state
  const [deleteDialog, setDeleteDialog]   = useState(false)
  const [deleting, setDeleting]           = useState(false)
  const [deleteError, setDeleteError]     = useState<string | null>(null)
  // The policy number has to be typed to enable the permanent delete (FF-12).
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  // Sections that failed to load, shown as a banner so an empty list is never mistaken for "no data" (FF-17).
  const [loadIssues, setLoadIssues] = useState<string[]>([])

  const [actionError, setActionError]     = useState<string | null>(null)

  // Endorsement dialog state
  const [endorseDialog, setEndorseDialog] = useState(false)
  const [endorseKey, setEndorseKey]       = useState(0)
  const [endorseForm, setEndorseForm]     = useState({
    sum_insured: '', premium_amount: '', materai_amount: '',
    biaya_polis: '', diskon: '',
    commission_rate: '', commission_tax_rate: '',
    coverage_end: '', object_insured: '', insured_name: '', coverage_notes: '', notes: '',
    construction_class: '',
    risk_address: '', risk_village: '', risk_district: '', risk_city: '', risk_province: '',
    risk_postal_code: '', risk_latitude: '', risk_longitude: '',
  })
  const [endorseSaving, setEndorseSaving] = useState(false)
  const [endorseRef, setEndorseRef]       = useState<{ endorsement_number: string; effective_date: string; calc_method?: EndorsementCalcMethod; endorsement_materai?: string; endorsement_biaya_polis?: string }>({ endorsement_number: '', effective_date: '' })
  const [endorseError, setEndorseError]   = useState<string | null>(null)

  // Must be before early returns — hooks cannot be called conditionally
  const previewPremium = useMemo(() => {
    const s = Number(covForm.sum_insured)
    const r = Number(covForm.rate_permille)
    return (s > 0 && r > 0) ? Math.round(s * r / 1000) : null
  }, [covForm.sum_insured, covForm.rate_permille])

  const flagIssue = useCallback((name: string, failed: boolean) => {
    setLoadIssues((prev) => failed ? (prev.includes(name) ? prev : [...prev, name]) : prev.filter((n) => n !== name))
  }, [])

  const caRequest = useRef(0)
  const loadCoassurance = useCallback(async () => {
    const token = getAccessToken()
    if (!token) return
    const requestId = ++caRequest.current
    setCaLoading(true)
    try {
      const res = await getCoassurance(token, id)
      if (caRequest.current !== requestId) return
      setCoassurances(Array.isArray(res.data) ? res.data : [])
      flagIssue('ko-asuransi', false)
    } catch { if (caRequest.current === requestId) flagIssue('ko-asuransi', true) }
    finally { if (caRequest.current === requestId) setCaLoading(false) }
  }, [id, flagIssue])

  // Only touches state setters, so it is stable and safe to call from the mount effect's callbacks.
  const applyCoverages = useCallback((data: { items?: ApiCoverageItem[]; total_sum_insured?: number; total_premium?: number }) => {
    const items = Array.isArray(data.items) ? data.items : []
    const totals = { total_sum_insured: data.total_sum_insured ?? 0, total_premium: data.total_premium ?? 0 }
    setCoverages(items)
    setCoverageTotals(totals)
    // With coverage items, Nilai Pertanggungan / Premi are derived from them, so keep the
    // endorsement and koreksi forms in step (both re-initialise when they open anyway).
    if (items.length > 0) {
      const patch = { sum_insured: String(totals.total_sum_insured), premium_amount: String(totals.total_premium) }
      setEndorseForm((f) => ({ ...f, ...patch }))
      setKoreksiFo((f) => ({ ...f, ...patch }))
    }
  }, [])

  async function loadLogs() {
    const token = getAccessToken()
    if (!token) return
    try {
      const data = await getPolicyLogs(token, id)
      setLogs(Array.isArray(data.data) ? data.data : [])
      flagIssue('riwayat', false)
    } catch { flagIssue('riwayat', true) }
  }

  async function loadCoverages() {
    const token = getAccessToken()
    if (!token) return
    try {
      applyCoverages(await getCoverages(token, id))
      flagIssue('item pertanggungan', false)
    } catch { flagIssue('item pertanggungan', true) }
  }

  /** After a schedule / billing panel changed something: policy figures, coverage items and the timeline. */
  function reloadAll() {
    const token = getAccessToken()
    if (!token) return
    getPolicyDetail(token, id).then(setPolicy).catch(() => flagIssue('data polis', true))
    loadCoverages()
    loadLogs()
  }

  useEffect(() => {
    const token = getAccessToken()
    if (!token) { requireSession(); return }

    let cancelled = false
    getPolicyDetail(token, id)
      .then((p) => {
        if (cancelled) return
        setPolicy(p)
        setLoadedFor({ id, error: null })
        if (p.is_coassurance) loadCoassurance()
      })
      .catch((err: unknown) => {
        if (cancelled || errorStatus(err) === 401) return
        setLoadedFor({ id, error: errorMessage(err, "Detail polis belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") })
      })

    getCoverages(token, id)
      .then((data) => { if (!cancelled) applyCoverages(data) })
      .catch(() => { if (!cancelled) flagIssue('item pertanggungan', true) })
      .finally(() => { if (!cancelled) setCoverageLoading(false) })

    getPolicyLogs(token, id)
      .then((data) => { if (!cancelled) setLogs(Array.isArray(data.data) ? data.data : []) })
      .catch(() => { if (!cancelled) flagIssue('riwayat', true) })
      .finally(() => { if (!cancelled) setLogsLoading(false) })

    return () => { cancelled = true }
  }, [id, router, loadCoassurance, applyCoverages, flagIssue])

  async function markRenewed() {
    const token = getAccessToken()
    if (!token || !policy) return
    // Marking renewed stops the renewal reminders, so it must be deliberate (FF-31).
    if (!(await confirm({ title: 'Tandai polis sudah diperbarui?', message: `Pengingat perpanjangan untuk polis ${policy.policy_number} akan berhenti.`, confirmLabel: 'Ya, tandai' }))) return
    setActionLoading("renewed")
    setActionError(null)
    try {
      await updateRenewalStatus(token, policy.policy_id, "renewed")
      setPolicy((p) => p ? { ...p, renewal_status: "renewed" } : p)
      loadLogs()
    } catch (err: unknown) {
      setActionError(errorMessage(err, 'Gagal menandai polis sebagai diperbarui'))
    }
    setActionLoading(null)
  }

  function openFollowUpDialog() {
    setFuForm({ action_type: "whatsapp", notes: "", outcome: "" })
    setFuError(null)
    setFuDialog(true)
  }

  // Records what actually happened (channel, notes, outcome) instead of always logging
  // a fixed "Follow-up via WhatsApp".
  async function logFollowUp() {
    const token = getAccessToken()
    if (!token || !policy) return
    setActionLoading("followup")
    setFuError(null)
    const notes = fuForm.notes.trim()
    const outcome = fuForm.outcome.trim()
    try {
      const result = await addPolicyFollowUp(token, policy.policy_id, {
        action_type: fuForm.action_type,
        ...(notes ? { notes } : {}),
        ...(outcome ? { outcome } : {}),
      })
      const newFollowUp: ApiFollowUp = {
        follow_up_id: result.follow_up_id,
        follow_up_date: localISODate(),
        action_type: fuForm.action_type,
        notes: notes || undefined,
        outcome: outcome || undefined,
        created_at: new Date().toISOString(),
      }
      setPolicy((p) => p ? { ...p, follow_ups: [newFollowUp, ...(p.follow_ups ?? [])] } : p)
      setFuDialog(false)
      loadLogs()
    } catch (err: unknown) {
      setFuError(errorMessage(err, 'Gagal mencatat follow-up'))
    }
    setActionLoading(null)
  }

  // ── Endorsement ───────────────────────────────────────────────────────────

  function openEndorseDialog() {
    if (!policy) return
    setEndorseForm({
      sum_insured:         String(coverages.length > 0 ? coverageTotals.total_sum_insured : policy.sum_insured),
      premium_amount:      String(coverages.length > 0 ? coverageTotals.total_premium : policy.premium_amount),
      materai_amount:      String(policy.materai_amount ?? 0),
      biaya_polis:         String(policy.biaya_polis ?? 0),
      diskon:              String(policy.diskon ?? 0),
      commission_rate:     String(policy.commission_rate),
      commission_tax_rate: pctString(policy.commission_tax_rate),
      coverage_end:        policy.coverage_end,
      object_insured:      policy.object_insured ?? '',
      insured_name:        policy.insured_name ?? '',
      coverage_notes:      policy.coverage_notes ?? '',
      notes:               '',
      construction_class:  policy.construction_class ?? '',
      risk_address:        policy.risk_address ?? '',
      risk_village:        policy.risk_village ?? '',
      risk_district:       policy.risk_district ?? '',
      risk_city:           policy.risk_city ?? '',
      risk_province:       policy.risk_province ?? '',
      risk_postal_code:    policy.risk_postal_code ?? '',
      risk_latitude:       policy.risk_latitude != null ? String(policy.risk_latitude) : '',
      risk_longitude:      policy.risk_longitude != null ? String(policy.risk_longitude) : '',
    })
    setEndorseError(null)
    setEndorseRef({ endorsement_number: '', effective_date: '', calc_method: 'pro_rata' })
    setEndorseKey(k => k + 1)
    setItemOpsDone(0); setEndorseDialog(true)
  }

  async function handleEndorse() {
    const token = getAccessToken()
    if (!token || !policy) return
    if (endorseForm.risk_postal_code && !/^\d{5}$/.test(endorseForm.risk_postal_code)) {
      setEndorseError('Kode pos lokasi risiko harus 5 digit angka')
      return
    }
    if (Boolean(endorseForm.risk_latitude) !== Boolean(endorseForm.risk_longitude)) {
      setEndorseError('Latitude dan longitude lokasi risiko harus diisi bersamaan')
      return
    }
    setEndorseSaving(true)
    setEndorseError(null)
    try {
      const taxRatePct = parseFloat(endorseForm.commission_tax_rate) || 0
      const isFireProduct = isFirePolicy(offersClass)
      await updatePolicy(token, policy.policy_id, {
        ...(coverages.length === 0
          ? { sum_insured: Number(endorseForm.sum_insured), premium_amount: Number(endorseForm.premium_amount) }
          : {}),
        materai_amount:      moneyField(endorseForm.materai_amount),
        biaya_polis:         moneyField(endorseForm.biaya_polis),
        diskon:              moneyField(endorseForm.diskon),
        commission_rate:     Number(endorseForm.commission_rate),
        // Always sent: 0% (e.g. an SKB exemption) must overwrite the old rate, not be dropped from the JSON (FF-04).
        commission_tax_rate: taxRatePct / 100,
        construction_class:  isFireProduct
          ? (endorseForm.construction_class as "I" | "II" | "III" | null) || null
          : null,
        coverage_end:        endorseForm.coverage_end,
        object_insured:      endorseForm.object_insured || undefined,
        insured_name:        endorseForm.insured_name || null,
        coverage_notes:      endorseForm.coverage_notes || undefined,
        risk_address:        endorseForm.risk_address     || null,
        risk_village:        endorseForm.risk_village     || null,
        risk_district:       endorseForm.risk_district    || null,
        risk_city:           endorseForm.risk_city        || null,
        risk_province:       endorseForm.risk_province    || null,
        risk_postal_code:    endorseForm.risk_postal_code || null,
        risk_latitude:       endorseForm.risk_latitude  ? Number(endorseForm.risk_latitude)  : null,
        risk_longitude:      endorseForm.risk_longitude ? Number(endorseForm.risk_longitude) : null,
        notes:               endorseForm.notes || undefined,
      }, changeFields({ ...newChange('endorsement'), ...endorseRef }))
      const updated = await getPolicyDetail(token, id)
      setPolicy(updated)
      await loadLogs()
      setEndorseDialog(false)
    } catch (err: unknown) {
      setEndorseError(errorMessage(err, 'Gagal menyimpan endosemen'))
    } finally {
      setEndorseSaving(false)
    }
  }

  // ── Koreksi (direct update without endorsement) ───────────────────────────

  function openKoreksiDialog() {
    if (!policy) return
    setKoreksiFo({
      policy_number:       policy.policy_number,
      sum_insured:         String(coverages.length > 0 ? coverageTotals.total_sum_insured : policy.sum_insured),
      premium_amount:      String(coverages.length > 0 ? coverageTotals.total_premium : policy.premium_amount),
      materai_amount:      String(policy.materai_amount ?? 0),
      biaya_polis:         String(policy.biaya_polis ?? 0),
      diskon:              String(policy.diskon ?? 0),
      commission_rate:     String(policy.commission_rate),
      commission_tax_rate: pctString(policy.commission_tax_rate),
      coverage_end:        policy.coverage_end,
      object_insured:      policy.object_insured ?? '',
      insured_name:        policy.insured_name ?? '',
      coverage_notes:      policy.coverage_notes ?? '',
      notes:               '',
      construction_class:  policy.construction_class ?? '',
      risk_address:        policy.risk_address ?? '',
      risk_village:        policy.risk_village ?? '',
      risk_district:       policy.risk_district ?? '',
      risk_city:           policy.risk_city ?? '',
      risk_province:       policy.risk_province ?? '',
      risk_postal_code:    policy.risk_postal_code ?? '',
      risk_latitude:       policy.risk_latitude != null ? String(policy.risk_latitude) : '',
      risk_longitude:      policy.risk_longitude != null ? String(policy.risk_longitude) : '',
    })
    setKoreksiError(null)
    setKoreksiReason('')
    setKoreksiCustomer(null)
    setKoreksiKey(k => k + 1)
    setItemOpsDone(0); setKoreksiDialog(true)
  }

  async function handleKoreksi() {
    const token = getAccessToken()
    if (!token || !policy) return
    const newPolicyNumber = koreksiFo.policy_number.trim()
    if (!newPolicyNumber) {
      setKoreksiError('Nomor polis tidak boleh kosong')
      return
    }
    if (koreksiFo.risk_postal_code && !/^\d{5}$/.test(koreksiFo.risk_postal_code)) {
      setKoreksiError('Kode pos lokasi risiko harus 5 digit angka')
      return
    }
    if (Boolean(koreksiFo.risk_latitude) !== Boolean(koreksiFo.risk_longitude)) {
      setKoreksiError('Latitude dan longitude lokasi risiko harus diisi bersamaan')
      return
    }
    const koreksiChange = { ...newChange('correction'), reason: koreksiReason }
    const reasonProblem = validateChange(koreksiChange)
    if (reasonProblem) {
      setKoreksiError(reasonProblem)
      return
    }
    setKoreksiSaving(true)
    setKoreksiError(null)
    try {
      const taxRatePct = parseFloat(koreksiFo.commission_tax_rate) || 0
      const isFireProduct = isFirePolicy(offersClass)
      await directUpdatePolicy(token, policy.policy_id, {
        // Only sent when it actually changed. commission_rate below is always sent
        // explicitly because the backend never re-derives it from the new prefix.
        ...(newPolicyNumber !== policy.policy_number ? { policy_number: newPolicyNumber } : {}),
        ...(koreksiCustomer && koreksiCustomer.customer_id !== policy.customer_id ? { customer_id: koreksiCustomer.customer_id } : {}),
        // Derived from the coverage items when there are any, so only sent for a policy without items.
        ...(coverages.length === 0
          ? { sum_insured: Number(koreksiFo.sum_insured), premium_amount: Number(koreksiFo.premium_amount) }
          : {}),
        materai_amount:      moneyField(koreksiFo.materai_amount),
        biaya_polis:         moneyField(koreksiFo.biaya_polis),
        diskon:              moneyField(koreksiFo.diskon),
        commission_rate:     Number(koreksiFo.commission_rate),
        // Always sent: 0% (e.g. an SKB exemption) must overwrite the old rate, not be dropped from the JSON (FF-04).
        commission_tax_rate: taxRatePct / 100,
        construction_class:  isFireProduct
          ? (koreksiFo.construction_class as "I" | "II" | "III" | null) || null
          : null,
        coverage_end:        koreksiFo.coverage_end,
        object_insured:      koreksiFo.object_insured || undefined,
        insured_name:        koreksiFo.insured_name || null,
        coverage_notes:      koreksiFo.coverage_notes || undefined,
        risk_address:        koreksiFo.risk_address     || null,
        risk_village:        koreksiFo.risk_village     || null,
        risk_district:       koreksiFo.risk_district    || null,
        risk_city:           koreksiFo.risk_city        || null,
        risk_province:       koreksiFo.risk_province    || null,
        risk_postal_code:    koreksiFo.risk_postal_code || null,
        risk_latitude:       koreksiFo.risk_latitude  ? Number(koreksiFo.risk_latitude)  : null,
        risk_longitude:      koreksiFo.risk_longitude ? Number(koreksiFo.risk_longitude) : null,
        notes:               koreksiFo.notes || undefined,
      }, changeFields(koreksiChange))
      const updated = await getPolicyDetail(token, id)
      setPolicy(updated)
      await loadLogs()
      setKoreksiDialog(false)
    } catch (err: unknown) {
      setKoreksiError(
        errorStatus(err) === 409
          ? 'Nomor polis sudah digunakan polis lain di perusahaan ini'
          : errorMessage(err, 'Gagal menyimpan koreksi'),
      )
    } finally {
      setKoreksiSaving(false)
    }
  }

  // ── Delete policy ─────────────────────────────────────────────────────────

  async function handleDeletePolicy() {
    const token = getAccessToken()
    if (!token || !policy) return
    setDeleting(true)
    setDeleteError(null)
    try {
      await deletePolicy(token, policy.policy_id)
      router.push('/agentra/policies')
    } catch (err: unknown) {
      setDeleteError(errorMessage(err, 'Gagal menghapus polis'))
      setDeleting(false)
    }
  }

  // ── Coverage helpers ──────────────────────────────────────────────────────

  async function handleSaveCoverage() {
    const token = getAccessToken()
    if (!token) return
    const sumInsured   = Number(covForm.sum_insured)
    const ratePermille = Number(covForm.rate_permille)
    if (!covForm.coverage_type || !covForm.sum_insured || !covForm.rate_permille || isNaN(sumInsured) || isNaN(ratePermille)) {
      setCovError('Kategori, Uang Pertanggungan, dan Rate wajib diisi')
      return
    }
    const covProblem = validateChange(covChange)
    if (covProblem) {
      setCovError(covProblem)
      return
    }
    setCovSaving(true)
    setCovError(null)
    try {
      if (covDialog.editing) {
        await updateCoverage(token, id, covDialog.editing.coverage_id, {
          coverage_type:  covForm.coverage_type,
          coverage_label: covForm.coverage_label || undefined,
          sum_insured:    sumInsured,
          rate_permille:  ratePermille,
          count_in_tsi:   covForm.count_in_tsi,
        }, changeFields(covChange))
      } else {
        await addCoverage(token, id, {
          coverage_type:  covForm.coverage_type,
          coverage_label: covForm.coverage_label || undefined,
          sum_insured:    sumInsured,
          rate_permille:  ratePermille,
          count_in_tsi:   covForm.count_in_tsi,
        }, changeFields(covChange))
      }
      await loadCoverages()
      setItemOpsDone((n) => n + 1)
      setCovDialog({ open: false, editing: null })
      setCovForm({ coverage_type: 'bangunan', coverage_label: '', sum_insured: '', rate_permille: '', count_in_tsi: true })
    } catch (err: unknown) {
      setCovError(errorMessage(err, 'Gagal menyimpan'))
    } finally {
      setCovSaving(false)
    }
  }

  async function handleDeleteCoverage() {
    if (!covToDelete) return
    const token = getAccessToken()
    if (!token) return
    const delProblem = validateChange(covDeleteChange)
    if (delProblem) {
      setCovDeleteError(delProblem)
      return
    }
    setCovDeleting(true)
    setCovDeleteError(null)
    try {
      await deleteCoverage(token, id, covToDelete.coverage_id, changeFields(covDeleteChange))
      await loadCoverages()
      setItemOpsDone((n) => n + 1)
      setCovToDelete(null)
    } catch (err: unknown) {
      setCovDeleteError(errorMessage(err, 'Gagal menghapus coverage'))
    }
    finally { setCovDeleting(false) }
  }

  // ── Coassurance edit handlers ─────────────────────────────────────────────

  function openAddCoassurance() {
    setEditingCaItem(null)
    setCaEditForm({ co_insurer_name: '', share_percent: '', is_leader: false, sum_insured_share: '', premium_share: '', commission_rate: '' })
    setCaEditError(null)
    setCaEditDialog(true)
  }

  function openEditCoassurance(ca: ApiCoassurance) {
    setEditingCaItem(ca)
    setCaEditForm({
      co_insurer_name:   ca.co_insurer_name,
      share_percent:     String(parseFloat(ca.share_percent)),
      is_leader:         Boolean(ca.is_leader),
      sum_insured_share: ca.sum_insured_share != null ? String(ca.sum_insured_share) : '',
      premium_share:     ca.premium_share != null ? String(ca.premium_share) : '',
      commission_rate:   ca.commission_rate ? String(parseFloat(ca.commission_rate)) : '',
    })
    setCaEditError(null)
    setCaEditDialog(true)
  }

  async function handleSaveCoassurance() {
    if (!caEditForm.co_insurer_name.trim() || !caEditForm.share_percent) {
      setCaEditError('Nama ko-insurer dan share % wajib diisi')
      return
    }
    // Participants are saved one at a time, so the total can only be capped here (it reaches 100% as the last one is added).
    const share = parseFloat(caEditForm.share_percent)
    const others = coassurances.filter((c) => c.coassurance_id !== editingCaItem?.coassurance_id)
    const leaders = others.filter((c) => Boolean(c.is_leader)).length + (caEditForm.is_leader ? 1 : 0)
    const total = sumPct([share, ...others.map((c) => parseFloat(c.share_percent))])
    if (!(share > 0 && share <= 100)) { setCaEditError('Share harus lebih dari 0% dan paling besar 100%'); return }
    if (total > 100) { setCaEditError(`Total share menjadi ${total}%, tidak boleh lebih dari 100%`); return }
    if (leaders > 1) { setCaEditError('Hanya boleh satu leader'); return }
    const token = getAccessToken()
    if (!token) return
    setCaEditSaving(true)
    setCaEditError(null)
    try {
      const payload = {
        co_insurer_name:   caEditForm.co_insurer_name,
        share_percent:     parseFloat(caEditForm.share_percent),
        is_leader:         caEditForm.is_leader,
        sum_insured_share: caEditForm.sum_insured_share ? Number(caEditForm.sum_insured_share.replace(/\./g, '')) : undefined,
        premium_share:     caEditForm.premium_share ? Number(caEditForm.premium_share.replace(/\./g, '')) : undefined,
        commission_rate:   caEditForm.commission_rate ? parseFloat(caEditForm.commission_rate) : undefined,
      }
      if (editingCaItem) {
        await updateCoassuranceParticipant(token, id, editingCaItem.coassurance_id, payload)
      } else {
        await addCoassuranceParticipant(token, id, payload)
      }
      await loadCoassurance()
      setCaEditDialog(false)
    } catch (err: unknown) {
      setCaEditError(errorMessage(err, 'Gagal menyimpan'))
    } finally {
      setCaEditSaving(false)
    }
  }

  async function handleDeleteCoassurance() {
    if (!caToDelete) return
    const token = getAccessToken()
    if (!token) return
    setCaDeleting(true)
    setCaDeleteError(null)
    try {
      await removeCoassuranceParticipant(token, id, caToDelete.coassurance_id)
      await loadCoassurance()
      setCaToDelete(null)
    } catch (err: unknown) {
      setCaDeleteError(errorMessage(err, 'Gagal menghapus koassurance'))
    }
    finally { setCaDeleting(false) }
  }

  const shell = (children: React.ReactNode) => (
    <Box bg="#F4F6F9" minH="100vh">
      <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "96px" }}>
        <Box display={{ base: "none", md: "block" }}><TopBar title="Detail Polis" /></Box>
        {children}
      </Box>

      {confirmDialog}

      {/* ── Add / Edit coverage dialog ───────────────────────────────────── */}
      <Dialog.Root
        open={covDialog.open}
        onOpenChange={(d) => { if (!d.open && !covSaving) { setCovDialog({ open: false, editing: null }); setCovError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.25)" zIndex={1500} />
        <Dialog.Positioner zIndex={1501}>
          <Dialog.Content bg="white" borderRadius="12px" maxW="440px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">
                {covDialog.editing ? 'Ubah Item Pertanggungan' : 'Tambah Item Pertanggungan'}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="14px">

                <Flex flexDir="column" gap="4px">
                  <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                    Kategori <Text as="span" color="#DC2626">*</Text>
                  </Text>
                  <SearchSelect
                    value={covForm.coverage_type}
                    ariaLabel="Kategori item pertanggungan"
                    onChange={(v) => setCovForm((f) => ({ ...f, coverage_type: v as ApiCoverageType }))}
                    options={(Object.entries(COVERAGE_TYPE_LABELS) as [ApiCoverageType, string][]).map(([value, label]) => ({ value, label }))}
                  />
                </Flex>

                <Flex flexDir="column" gap="4px">
                  <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Label (opsional)</Text>
                  <Input
                    bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                    fontSize="14px" color="#1C2833"
                    placeholder="Contoh: Stok 1, Bangunan Utama"
                    value={covForm.coverage_label}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setCovForm((f) => ({ ...f, coverage_label: e.target.value }))
                    }
                  />
                </Flex>

                <Flex flexDir="column" gap="4px">
                  <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                    Uang Pertanggungan (IDR) <Text as="span" color="#DC2626">*</Text>
                  </Text>
                  <Input
                    bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                    fontSize="14px" color="#1C2833"
                    type="text" inputMode="numeric" placeholder="500.000.000"
                    value={formatIDR(covForm.sum_insured)}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      const raw = e.target.value.replace(/\D/g, '')
                      setCovForm((f) => ({ ...f, sum_insured: raw }))
                    }}
                  />
                </Flex>

                <Flex flexDir="column" gap="4px">
                  <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                    Rate (‰) <Text as="span" color="#DC2626">*</Text>
                  </Text>
                  <Input
                    bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                    fontSize="14px" color="#1C2833"
                    type="number" min={0} step="0.0001" placeholder="2.28"
                    value={covForm.rate_permille}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setCovForm((f) => ({ ...f, rate_permille: e.target.value }))
                    }
                  />
                  {previewPremium !== null && (
                    <Text fontSize="13px" color="#1D4ED8" fontWeight="medium">
                      Preview Premi: {fmt(previewPremium)}
                    </Text>
                  )}
                </Flex>

                <Flex
                  align="center" gap="10px" px="12px" py="10px"
                  borderRadius="8px" border="1px solid" borderColor="#E2E8F0"
                  cursor="pointer"
                  role="checkbox" aria-checked={covForm.count_in_tsi} tabIndex={0}
                  onClick={() => setCovForm(f => ({ ...f, count_in_tsi: !f.count_in_tsi }))}
                  onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setCovForm(f => ({ ...f, count_in_tsi: !f.count_in_tsi })) } }}
                >
                  <Box
                    w="16px" h="16px" borderRadius="4px" flexShrink={0}
                    border="2px solid" borderColor={covForm.count_in_tsi ? "#0D1B3E" : "#CBD5E1"}
                    bg={covForm.count_in_tsi ? "#0D1B3E" : "white"}
                    display="flex" alignItems="center" justifyContent="center"
                  >
                    {covForm.count_in_tsi && <Box w="8px" h="8px" borderRadius="2px" bg="white" />}
                  </Box>
                  <Flex flexDir="column">
                    <Text fontSize="14px" color="#1C2833" fontWeight="medium">Hitung UP dalam Total TSI</Text>
                    <Text fontSize="13px" color="#64748B">
                      {covForm.count_in_tsi
                        ? "UP item ini menambah total uang pertanggungan polis"
                        : "Premi tetap dihitung, tapi UP tidak dihitung ganda (misal: klausula RSMD, OTHERS)"}
                    </Text>
                  </Flex>
                </Flex>

                <ChangeKindFields value={covChange} onChange={setCovChange} billing />

                {covError && (
                  <Text fontSize="13px" color="#DC2626">{covError}</Text>
                )}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={covSaving}
                onClick={() => { setCovDialog({ open: false, editing: null }); setCovError(null) }}
              >
                Batal
              </Button>
              <Button
                flex="1" bg="#0D1B3E" color="white" fontSize="15px" borderRadius="8px"
                loading={covSaving} loadingText="Menyimpan..."
                _hover={{ bg: "#1A2F5C" }}
                onClick={handleSaveCoverage}
              >
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Endorsement dialog ───────────────────────────────────────────── */}
      <Dialog.Root
        open={endorseDialog}
        onOpenChange={(d) => { if (!d.open && !endorseSaving) { setEndorseDialog(false); setEndorseError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="800px" w="95vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0" borderBottom="1px solid" borderColor="#E2E8F0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold" pb="16px">
                Endosemen Data Polis
              </Dialog.Title>
            </Dialog.Header>

            <Dialog.Body px="24px" py="20px" maxH="68vh" overflowY="auto">
              <Flex flexDir="column" gap="20px">

                {itemOpsDone > 0 && (
                  <Box bg="#FEF3C7" border="1px solid" borderColor="#FCD34D" borderRadius="8px" px="12px" py="10px" role="status">
                    <Text color="#78350F" fontSize="14px" fontWeight="semibold">
                      {itemOpsDone} perubahan item pertanggungan sudah tersimpan dan tidak ikut dibatalkan.
                    </Text>
                    <Text color="#92400E" fontSize="13px">Item pertanggungan langsung tersimpan saat Anda menekan Simpan di jendela item.</Text>
                  </Box>
                )}

                {/* ── Item Pertanggungan ── */}
                <Box>
                  <Flex justify="space-between" align="center" mb="10px">
                    <Text fontSize="14px" fontWeight="semibold" color="#1C2833">Item Pertanggungan</Text>
                    <Button
                      size="xs" bg="#0D1B3E" color="white" fontSize="13px" gap="4px" borderRadius="6px"
                      _hover={{ bg: "#1A2F5C" }}
                      onClick={() => {
                        setCovForm({ coverage_type: 'bangunan', coverage_label: '', sum_insured: '', rate_permille: '', count_in_tsi: true })
                        setCovError(null)
                        setCovChange(newChange('endorsement')); setCovDialog({ open: true, editing: null })
                      }}
                    >
                      <LuPlus size={10} /> Tambah Item
                    </Button>
                  </Flex>

                  <Box borderRadius="8px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
                    {coverageLoading ? (
                      <Flex px="12px" py="16px" align="center" justify="center">
                        <Text color="#64748B" fontSize="14px">Memuat...</Text>
                      </Flex>
                    ) : coverages.length === 0 ? (
                      <Flex px="12px" py="20px" align="center" justify="center" flexDir="column" gap="6px">
                        <Text color="#64748B" fontSize="14px">Belum ada item pertanggungan.</Text>
                        <Text color="#64748B" fontSize="15px">Klik &quot;+ Tambah Item&quot; untuk menambahkan (bangunan, stok, mesin, dll).</Text>
                      </Flex>
                    ) : (
                      <>
                        <Flex px="12px" py="6px" gap="8px" bg="#F8FAFC" borderBottom="1px solid" borderColor="#E2E8F0">
                          <Text flex="1.5" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em">KATEGORI</Text>
                          <Text flex="1" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">UP (IDR)</Text>
                          <Text w="60px" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">RATE ‰</Text>
                          <Text w="90px" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">PREMI</Text>
                          <Box w="74px" />
                        </Flex>
                        {coverages.map((cov) => (
                          <Flex key={cov.coverage_id} px="12px" py="9px" gap="8px" align="center" borderBottom="1px solid" borderColor="#F1F5F9">
                            <Flex flexDir="column" flex="1.5" gap="1px">
                              <Text color="#1C2833" fontSize="13px">{COVERAGE_TYPE_LABELS[cov.coverage_type]}</Text>
                              {cov.coverage_label && <Text color="#64748B" fontSize="13px">{cov.coverage_label}</Text>}
                              {cov.count_in_tsi === 0 && (
                                <Text fontSize="13px" fontWeight="semibold" color="#92400E" bg="#FEF3C7" px="5px" py="1px" borderRadius="4px" w="fit-content">
                                  UP tidak dihitung
                                </Text>
                              )}
                            </Flex>
                            <Text flex="1" color="#64748B" fontSize="13px" fontFamily="mono" textAlign="right">
                              {fmt(cov.sum_insured)}
                            </Text>
                            <Text w="60px" color="#64748B" fontSize="13px" textAlign="right">
                              {parseFloat(cov.rate_permille)}‰
                            </Text>
                            <Text w="90px" color="#1C2833" fontSize="13px" fontWeight="medium" textAlign="right">
                              {fmt(cov.premium_amount)}
                            </Text>
                            <Flex w="74px" justify="flex-end" gap="2px">
                              <IconButton
                                size="xs" variant="ghost" aria-label="Ubah"
                                color="#64748B" _hover={{ bg: "#EFF6FF", color: "#1D4ED8" }}
                                onClick={() => {
                                  setCovForm({
                                    coverage_type:  cov.coverage_type,
                                    coverage_label: cov.coverage_label ?? '',
                                    sum_insured:    String(cov.sum_insured),
                                    rate_permille:  String(parseFloat(cov.rate_permille)),
                                    count_in_tsi:   cov.count_in_tsi === 1,
                                  })
                                  setCovError(null)
                                  setCovChange(newChange('endorsement')); setCovDialog({ open: true, editing: cov })
                                }}
                              >
                                <LuPencil size={11} />
                              </IconButton>
                              <IconButton
                                size="xs" variant="ghost" aria-label="Hapus"
                                color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }}
                                onClick={() => { setCovDeleteChange(newChange('endorsement')); setCovToDelete(cov) }}
                              >
                                <LuTrash2 size={11} />
                              </IconButton>
                            </Flex>
                          </Flex>
                        ))}
                        <Flex px="12px" py="8px" justify="space-between" bg="#F8FAFC">
                          <Text color="#64748B" fontSize="13px" fontWeight="semibold">
                            Total UP: {fmt(coverageTotals.total_sum_insured)}
                          </Text>
                          <Text color="#1C2833" fontSize="13px" fontWeight="semibold">
                            Total Premi: {fmt(coverageTotals.total_premium)}
                          </Text>
                        </Flex>
                      </>
                    )}
                  </Box>
                </Box>

                <Box h="1px" bg="#E2E8F0" />

                {/* ── Nilai & Periode ── */}
                <Box>
                  <Text fontSize="14px" fontWeight="semibold" color="#1C2833" mb="12px">Nilai & Periode</Text>
                  <Flex gap="12px" mb="10px">
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Uang Pertanggungan (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(endorseForm.sum_insured)}
                        readOnly={coverages.length > 0}
                        disabled={coverages.length > 0}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setEndorseForm((f) => ({ ...f, sum_insured: raw }))
                        }}
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Premi (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(endorseForm.premium_amount)}
                        readOnly={coverages.length > 0}
                        disabled={coverages.length > 0}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setEndorseForm((f) => ({ ...f, premium_amount: raw }))
                        }}
                      />
                    </Flex>
                  </Flex>
                  <Flex gap="12px">
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Materai (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(endorseForm.materai_amount)}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setEndorseForm((f) => ({ ...f, materai_amount: raw }))
                        }}
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Akhir Perlindungan</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="date"
                        value={endorseForm.coverage_end}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseForm((f) => ({ ...f, coverage_end: e.target.value }))
                        }
                      />
                    </Flex>
                  </Flex>
                  <Flex gap="12px">
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Biaya Polis (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(endorseForm.biaya_polis)}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setEndorseForm((f) => ({ ...f, biaya_polis: raw }))
                        }}
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Diskon (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(endorseForm.diskon)}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setEndorseForm((f) => ({ ...f, diskon: raw }))
                        }}
                      />
                    </Flex>
                  </Flex>
                  <Flex gap="12px">
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Komisi (%)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="number" min={0} max={100} step="0.1"
                        value={endorseForm.commission_rate}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseForm((f) => ({ ...f, commission_rate: e.target.value }))
                        }
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">PPh / Pajak (%)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="number" min={0} max={100} step="0.01"
                        value={endorseForm.commission_tax_rate}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseForm((f) => ({ ...f, commission_tax_rate: e.target.value }))
                        }
                      />
                    </Flex>
                  </Flex>
                </Box>

                <Box h="1px" bg="#E2E8F0" />

                {/* ── Detail Objek & Keterangan ── */}
                <Box>
                  <Text fontSize="14px" fontWeight="semibold" color="#1C2833" mb="12px">Detail Objek & Keterangan</Text>
                  <Flex flexDir="column" gap="10px">
                    {isFirePolicy(offersClass) && (
                      <Flex flexDir="column" gap="4px">
                        <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Kelas Konstruksi Bangunan</Text>
                        <SearchSelect
                          value={endorseForm.construction_class}
                          onChange={(v) => setEndorseForm((f) => ({ ...f, construction_class: v }))}
                          options={constructionClassOptions}
                        />
                      </Flex>
                    )}
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Objek Pertanggungan</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833"
                        placeholder="Contoh: Stok sparepart motor (ban), Bangunan gudang..."
                        value={endorseForm.object_insured}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseForm((f) => ({ ...f, object_insured: e.target.value }))
                        }
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Nama Tertanggung (opsional)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833"
                        placeholder={policy?.customer?.display_name ?? policy?.customer_name ?? "Kosongkan untuk memakai nama nasabah"}
                        value={endorseForm.insured_name}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseForm((f) => ({ ...f, insured_name: e.target.value }))
                        }
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Catatan Coverage</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833"
                        value={endorseForm.coverage_notes}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseForm((f) => ({ ...f, coverage_notes: e.target.value }))
                        }
                      />
                    </Flex>

                    {isFirePolicy(offersClass) && (
                      <Flex flexDir="column" gap="10px" pt="6px" borderTop="1px solid" borderColor="#F1F5F9">
                        <Text fontSize="13px" fontWeight="semibold" color="#1C2833">Lokasi Risiko</Text>
                        <Flex flexDir="column" gap="4px">
                          <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Alamat Lokasi Risiko</Text>
                          <Input
                            bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                            fontSize="14px" color="#1C2833"
                            placeholder="Contoh: Jl. Industri No. 5, RT 003/RW 002"
                            value={endorseForm.risk_address}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                              setEndorseForm((f) => ({ ...f, risk_address: e.target.value }))
                            }
                          />
                        </Flex>
                        <RiskLocationCascadeFields
                          key={endorseKey}
                          value={endorseForm}
                          onChange={(patch) => setEndorseForm((f) => ({ ...f, ...patch }))}
                        />
                        <Flex gap="10px">
                          <Flex flexDir="column" gap="4px" w="110px">
                            <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Kode Pos</Text>
                            <Input
                              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                              fontSize="14px" color="#1C2833"
                              inputMode="numeric" maxLength={5} placeholder="17530"
                              value={endorseForm.risk_postal_code}
                              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setEndorseForm((f) => ({ ...f, risk_postal_code: e.target.value.replace(/\D/g, "").slice(0, 5) }))
                              }
                            />
                          </Flex>
                          <Flex flexDir="column" gap="4px" flex="1">
                            <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Latitude</Text>
                            <Input
                              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                              fontSize="14px" color="#1C2833"
                              type="number" step="any" placeholder="-6.481"
                              value={endorseForm.risk_latitude}
                              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setEndorseForm((f) => ({ ...f, risk_latitude: e.target.value }))
                              }
                            />
                          </Flex>
                          <Flex flexDir="column" gap="4px" flex="1">
                            <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Longitude</Text>
                            <Input
                              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                              fontSize="14px" color="#1C2833"
                              type="number" step="any" placeholder="106.854"
                              value={endorseForm.risk_longitude}
                              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setEndorseForm((f) => ({ ...f, risk_longitude: e.target.value }))
                              }
                            />
                          </Flex>
                        </Flex>
                      </Flex>
                    )}

                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Nomor Endosemen dari Penanggung</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" maxLength={60}
                        value={endorseRef.endorsement_number}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseRef((r) => ({ ...r, endorsement_number: e.target.value }))
                        }
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Tanggal Efektif Endosemen</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="date"
                        value={endorseRef.effective_date}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseRef((r) => ({ ...r, effective_date: e.target.value }))
                        }
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Perhitungan Premi Endosemen</Text>
                      <SearchSelect value={endorseRef.calc_method ?? "pro_rata"} onChange={(v) => setEndorseRef((r) => ({ ...r, calc_method: v as EndorsementCalcMethod }))}
                        options={(Object.entries(CALC_METHOD_LABELS) as [EndorsementCalcMethod, string][]).filter(([k]) => k !== "manual").map(([value, label]) => ({ value, label }))} />
                      <Text fontSize="13px" color="#64748B">Selisih premi tahunan ditagih / dikembalikan lewat nota endosemen sendiri dari tanggal efektif. Nota polis awal tidak berubah.</Text>
                    </Flex>
                    <Flex gap="12px" flexDir={{ base: "column", sm: "row" }}>
                      <Flex flexDir="column" gap="4px" flex="1">
                        <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Materai Nota (Rp)</Text>
                        <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" inputMode="numeric"
                          value={endorseRef.endorsement_materai ?? ""} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEndorseRef((r) => ({ ...r, endorsement_materai: e.target.value.replace(/\D/g, "") }))} />
                      </Flex>
                      <Flex flexDir="column" gap="4px" flex="1">
                        <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Biaya Endosemen (Rp)</Text>
                        <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" inputMode="numeric"
                          value={endorseRef.endorsement_biaya_polis ?? ""} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEndorseRef((r) => ({ ...r, endorsement_biaya_polis: e.target.value.replace(/\D/g, "") }))} />
                      </Flex>
                    </Flex>

                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Keterangan Endosemen</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833"
                        placeholder="Contoh: Penambahan jaminan bangunan, perubahan objek stok oli → ban..."
                        value={endorseForm.notes}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setEndorseForm((f) => ({ ...f, notes: e.target.value }))
                        }
                      />
                    </Flex>
                  </Flex>
                </Box>

                {endorseError && <Text fontSize="13px" color="#DC2626">{endorseError}</Text>}
              </Flex>
            </Dialog.Body>

            <Dialog.Footer px="24px" pb="24px" pt="12px" gap="8px" borderTop="1px solid" borderColor="#E2E8F0">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={endorseSaving}
                onClick={() => { setEndorseDialog(false); setEndorseError(null) }}
              >
                {itemOpsDone > 0 ? "Tutup" : "Batal"}
              </Button>
              <Button
                flex="1" bg="#D97706" color="white" fontSize="15px" borderRadius="8px"
                loading={endorseSaving} loadingText="Menyimpan..."
                _hover={{ bg: "#B45309" }}
                onClick={handleEndorse}
              >
                Simpan Endosemen
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Koreksi dialog (PATCH – without endorsement) ─────────────────── */}
      <Dialog.Root
        key={koreksiKey}
        open={koreksiDialog}
        onOpenChange={(d) => { if (!d.open && !koreksiSaving) { setKoreksiDialog(false); setKoreksiError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="680px" w="95vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0" borderBottom="1px solid" borderColor="#E2E8F0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold" pb="16px">
                Koreksi Data Polis
              </Dialog.Title>
            </Dialog.Header>

            <Dialog.Body px="24px" py="20px" maxH="68vh" overflowY="auto">
              <Flex flexDir="column" gap="18px">

                {/* Warning banner */}
                <Box bg="#EFF6FF" border="1px solid" borderColor="#BFDBFE" borderRadius="8px" px="14px" py="10px">
                  <Text fontSize="13px" color="#1D4ED8" fontWeight="semibold" mb="2px">Koreksi tanpa endosemen</Text>
                  <Text fontSize="13px" color="#1D4ED8" lineHeight="1.6">
                    Perubahan ini dicatat sebagai <Text as="span" fontWeight="bold">koreksi</Text> beserta alasannya, bukan endosemen.
                    Gunakan hanya untuk memperbaiki kesalahan input. Uang pertanggungan dan premi mengikuti item pertanggungan.
                    Nasabah dan nilai uang tidak bisa dikoreksi setelah premi dibayar, ada klaim, atau polis diperpanjang. Gunakan endosemen.
                  </Text>
                </Box>

                {/* ── Nomor Polis ── */}
                <Box>
                  <Text fontSize="14px" fontWeight="semibold" color="#1C2833" mb="12px">Nomor Polis</Text>
                  <Input
                    bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                    fontSize="14px" color="#1C2833"
                    value={koreksiFo.policy_number}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setKoreksiFo((f) => ({ ...f, policy_number: e.target.value }))
                    }
                  />
                  <Text fontSize="13px" color="#64748B" mt="6px" lineHeight="1.5">
                    Harus unik per perusahaan. Mengubah nomor polis tidak menghitung ulang rate komisi
                    — ubah rate di bawah bila prefiks baru memerlukannya.
                  </Text>
                </Box>

                <Box h="1px" bg="#E2E8F0" />

                {/* ── Nasabah ── */}
                <Box>
                  <Text fontSize="14px" fontWeight="semibold" color="#1C2833" mb="12px">Nasabah</Text>
                  <CustomerPicker
                    value={koreksiCustomer?.customer_id ?? policy?.customer_id ?? ''}
                    selectedName={koreksiCustomer?.display_name ?? policy?.customer?.display_name ?? policy?.customer_name ?? ''}
                    onChange={setKoreksiCustomer}
                  />
                  <Text fontSize="13px" color="#64748B" mt="6px" lineHeight="1.5">
                    Ganti hanya bila salah memilih nasabah saat membuat polis. Dokumen polis ikut dipindahkan ke nasabah baru.
                  </Text>
                </Box>

                <Box h="1px" bg="#E2E8F0" />

                {itemOpsDone > 0 && (
                  <Box bg="#FEF3C7" border="1px solid" borderColor="#FCD34D" borderRadius="8px" px="12px" py="10px" role="status">
                    <Text color="#78350F" fontSize="14px" fontWeight="semibold">
                      {itemOpsDone} perubahan item pertanggungan sudah tersimpan dan tidak ikut dibatalkan.
                    </Text>
                    <Text color="#92400E" fontSize="13px">Item pertanggungan langsung tersimpan saat Anda menekan Simpan di jendela item.</Text>
                  </Box>
                )}

                {/* ── Item Pertanggungan ── */}
                <Box>
                  <Flex justify="space-between" align="center" mb="10px">
                    <Text fontSize="14px" fontWeight="semibold" color="#1C2833">Item Pertanggungan</Text>
                    <Button
                      size="xs" bg="#0D1B3E" color="white" fontSize="13px" gap="4px" borderRadius="6px"
                      _hover={{ bg: "#1A2F5C" }}
                      onClick={() => {
                        setCovForm({ coverage_type: 'bangunan', coverage_label: '', sum_insured: '', rate_permille: '', count_in_tsi: true })
                        setCovError(null)
                        setCovChange(newChange('correction')); setCovDialog({ open: true, editing: null })
                      }}
                    >
                      <LuPlus size={10} /> Tambah Item
                    </Button>
                  </Flex>

                  <Box borderRadius="8px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
                    {coverageLoading ? (
                      <Flex px="12px" py="16px" align="center" justify="center">
                        <Text color="#64748B" fontSize="14px">Memuat...</Text>
                      </Flex>
                    ) : coverages.length === 0 ? (
                      <Flex px="12px" py="20px" align="center" justify="center" flexDir="column" gap="6px">
                        <Text color="#64748B" fontSize="14px">Belum ada item pertanggungan.</Text>
                        <Text color="#64748B" fontSize="15px">Klik &quot;+ Tambah Item&quot; untuk menambahkan.</Text>
                      </Flex>
                    ) : (
                      <>
                        <Flex px="12px" py="6px" gap="8px" bg="#F8FAFC" borderBottom="1px solid" borderColor="#E2E8F0">
                          <Text flex="1.5" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em">KATEGORI</Text>
                          <Text flex="1" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">UP (IDR)</Text>
                          <Text w="60px" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">RATE ‰</Text>
                          <Text w="90px" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">PREMI</Text>
                          <Box w="74px" />
                        </Flex>
                        {coverages.map((cov) => (
                          <Flex key={cov.coverage_id} px="12px" py="9px" gap="8px" align="center" borderBottom="1px solid" borderColor="#F1F5F9">
                            <Flex flexDir="column" flex="1.5" gap="1px">
                              <Text color="#1C2833" fontSize="13px">{COVERAGE_TYPE_LABELS[cov.coverage_type]}</Text>
                              {cov.coverage_label && <Text color="#64748B" fontSize="13px">{cov.coverage_label}</Text>}
                              {cov.count_in_tsi === 0 && (
                                <Text fontSize="13px" fontWeight="semibold" color="#92400E" bg="#FEF3C7" px="5px" py="1px" borderRadius="4px" w="fit-content">
                                  UP tidak dihitung
                                </Text>
                              )}
                            </Flex>
                            <Text flex="1" color="#64748B" fontSize="13px" fontFamily="mono" textAlign="right">
                              {fmt(cov.sum_insured)}
                            </Text>
                            <Text w="60px" color="#64748B" fontSize="13px" textAlign="right">
                              {parseFloat(cov.rate_permille)}‰
                            </Text>
                            <Text w="90px" color="#1C2833" fontSize="13px" fontWeight="medium" textAlign="right">
                              {fmt(cov.premium_amount)}
                            </Text>
                            <Flex w="74px" justify="flex-end" gap="2px">
                              <IconButton
                                size="xs" variant="ghost" aria-label="Ubah"
                                color="#64748B" _hover={{ bg: "#EFF6FF", color: "#1D4ED8" }}
                                onClick={() => {
                                  setCovForm({
                                    coverage_type:  cov.coverage_type,
                                    coverage_label: cov.coverage_label ?? '',
                                    sum_insured:    String(cov.sum_insured),
                                    rate_permille:  String(parseFloat(cov.rate_permille)),
                                    count_in_tsi:   cov.count_in_tsi === 1,
                                  })
                                  setCovError(null)
                                  setCovChange(newChange('correction')); setCovDialog({ open: true, editing: cov })
                                }}
                              >
                                <LuPencil size={11} />
                              </IconButton>
                              <IconButton
                                size="xs" variant="ghost" aria-label="Hapus"
                                color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }}
                                onClick={() => { setCovDeleteChange(newChange('correction')); setCovToDelete(cov) }}
                              >
                                <LuTrash2 size={11} />
                              </IconButton>
                            </Flex>
                          </Flex>
                        ))}
                        <Flex px="12px" py="8px" justify="space-between" bg="#F8FAFC">
                          <Text color="#64748B" fontSize="13px" fontWeight="semibold">
                            Total UP: {fmt(coverageTotals.total_sum_insured)}
                          </Text>
                          <Text color="#1C2833" fontSize="13px" fontWeight="semibold">
                            Total Premi: {fmt(coverageTotals.total_premium)}
                          </Text>
                        </Flex>
                      </>
                    )}
                  </Box>
                </Box>

                <Box h="1px" bg="#E2E8F0" />

                {/* Nilai & Periode */}
                <Box>
                  <Text fontSize="14px" fontWeight="semibold" color="#1C2833" mb="12px">Nilai & Periode</Text>
                  <Flex gap="12px" mb="10px">
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Uang Pertanggungan (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(koreksiFo.sum_insured)}
                        readOnly={coverages.length > 0}
                        disabled={coverages.length > 0}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setKoreksiFo((f) => ({ ...f, sum_insured: raw }))
                        }}
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Premi (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(koreksiFo.premium_amount)}
                        readOnly={coverages.length > 0}
                        disabled={coverages.length > 0}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setKoreksiFo((f) => ({ ...f, premium_amount: raw }))
                        }}
                      />
                    </Flex>
                  </Flex>
                  <Flex gap="12px" mb="10px">
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Materai (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(koreksiFo.materai_amount)}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setKoreksiFo((f) => ({ ...f, materai_amount: raw }))
                        }}
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Akhir Perlindungan</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="date"
                        value={koreksiFo.coverage_end}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setKoreksiFo((f) => ({ ...f, coverage_end: e.target.value }))
                        }
                      />
                    </Flex>
                  </Flex>
                  <Flex gap="12px" mb="10px">
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Biaya Polis (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(koreksiFo.biaya_polis)}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setKoreksiFo((f) => ({ ...f, biaya_polis: raw }))
                        }}
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Diskon (IDR)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="text" inputMode="numeric"
                        value={formatIDR(koreksiFo.diskon)}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                          const raw = e.target.value.replace(/\D/g, '')
                          setKoreksiFo((f) => ({ ...f, diskon: raw }))
                        }}
                      />
                    </Flex>
                  </Flex>
                  <Flex gap="12px">
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Komisi (%)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="number" min={0} max={100} step="0.1"
                        value={koreksiFo.commission_rate}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setKoreksiFo((f) => ({ ...f, commission_rate: e.target.value }))
                        }
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px" flex="1">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">PPh / Pajak (%)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" type="number" min={0} max={100} step="0.01"
                        value={koreksiFo.commission_tax_rate}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setKoreksiFo((f) => ({ ...f, commission_tax_rate: e.target.value }))
                        }
                      />
                    </Flex>
                  </Flex>
                </Box>

                <Box h="1px" bg="#E2E8F0" />

                {/* Detail Objek */}
                <Box>
                  <Text fontSize="14px" fontWeight="semibold" color="#1C2833" mb="12px">Detail Objek & Keterangan</Text>
                  <Flex flexDir="column" gap="10px">
                    {isFirePolicy(offersClass) && (
                      <Flex flexDir="column" gap="4px">
                        <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Kelas Konstruksi Bangunan</Text>
                        <SearchSelect
                          value={koreksiFo.construction_class}
                          onChange={(v) => setKoreksiFo((f) => ({ ...f, construction_class: v }))}
                          options={constructionClassOptions}
                        />
                      </Flex>
                    )}
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Objek Pertanggungan</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833"
                        value={koreksiFo.object_insured}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setKoreksiFo((f) => ({ ...f, object_insured: e.target.value }))
                        }
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Nama Tertanggung (opsional)</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833"
                        placeholder={policy?.customer?.display_name ?? policy?.customer_name ?? "Kosongkan untuk memakai nama nasabah"}
                        value={koreksiFo.insured_name}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setKoreksiFo((f) => ({ ...f, insured_name: e.target.value }))
                        }
                      />
                    </Flex>
                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Catatan Coverage</Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833"
                        value={koreksiFo.coverage_notes}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                          setKoreksiFo((f) => ({ ...f, coverage_notes: e.target.value }))
                        }
                      />
                    </Flex>

                    {isFirePolicy(offersClass) && (
                      <Flex flexDir="column" gap="10px" pt="6px" borderTop="1px solid" borderColor="#F1F5F9">
                        <Text fontSize="13px" fontWeight="semibold" color="#1C2833">Lokasi Risiko</Text>
                        <Flex flexDir="column" gap="4px">
                          <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Alamat Lokasi Risiko</Text>
                          <Input
                            bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                            fontSize="14px" color="#1C2833"
                            placeholder="Contoh: Jl. Industri No. 5, RT 003/RW 002"
                            value={koreksiFo.risk_address}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                              setKoreksiFo((f) => ({ ...f, risk_address: e.target.value }))
                            }
                          />
                        </Flex>
                        <RiskLocationCascadeFields
                          key={koreksiKey}
                          value={koreksiFo}
                          onChange={(patch) => setKoreksiFo((f) => ({ ...f, ...patch }))}
                        />
                        <Flex gap="10px">
                          <Flex flexDir="column" gap="4px" w="110px">
                            <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Kode Pos</Text>
                            <Input
                              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                              fontSize="14px" color="#1C2833"
                              inputMode="numeric" maxLength={5} placeholder="17530"
                              value={koreksiFo.risk_postal_code}
                              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setKoreksiFo((f) => ({ ...f, risk_postal_code: e.target.value.replace(/\D/g, "").slice(0, 5) }))
                              }
                            />
                          </Flex>
                          <Flex flexDir="column" gap="4px" flex="1">
                            <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Latitude</Text>
                            <Input
                              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                              fontSize="14px" color="#1C2833"
                              type="number" step="any" placeholder="-6.481"
                              value={koreksiFo.risk_latitude}
                              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setKoreksiFo((f) => ({ ...f, risk_latitude: e.target.value }))
                              }
                            />
                          </Flex>
                          <Flex flexDir="column" gap="4px" flex="1">
                            <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Longitude</Text>
                            <Input
                              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                              fontSize="14px" color="#1C2833"
                              type="number" step="any" placeholder="106.854"
                              value={koreksiFo.risk_longitude}
                              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                setKoreksiFo((f) => ({ ...f, risk_longitude: e.target.value }))
                              }
                            />
                          </Flex>
                        </Flex>
                      </Flex>
                    )}

                    <Flex flexDir="column" gap="4px">
                      <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                        Alasan Koreksi <Text as="span" color="#DC2626">*</Text>
                      </Text>
                      <Input
                        bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                        fontSize="14px" color="#1C2833" maxLength={500}
                        placeholder="Contoh: Salah pilih nasabah, typo nomor polis..."
                        value={koreksiReason}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setKoreksiReason(e.target.value)}
                      />
                    </Flex>
                  </Flex>
                </Box>

                {koreksiError && <Text fontSize="15px" color="#DC2626">{koreksiError}</Text>}
              </Flex>
            </Dialog.Body>

            <Dialog.Footer px="24px" pb="24px" pt="12px" gap="8px" borderTop="1px solid" borderColor="#E2E8F0">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={koreksiSaving}
                onClick={() => { setKoreksiDialog(false); setKoreksiError(null) }}
              >
                {itemOpsDone > 0 ? "Tutup" : "Batal"}
              </Button>
              <Button
                flex="1" bg="#1D4ED8" color="white" fontSize="15px" borderRadius="8px"
                loading={koreksiSaving} loadingText="Menyimpan..."
                _hover={{ bg: "#1E40AF" }}
                onClick={handleKoreksi}
              >
                Simpan Koreksi
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Delete policy dialog ──────────────────────────────────────────── */}
      <Dialog.Root
        open={deleteDialog}
        onOpenChange={(d) => { if (!d.open && !deleting) { setDeleteDialog(false); setDeleteError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="420px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#DC2626" fontSize="15px" fontWeight="bold">Hapus Polis</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="12px">
                <Box bg="#FEF2F2" border="1px solid" borderColor="#FECACA" borderRadius="8px" px="14px" py="10px">
                  <Text fontSize="13px" color="#DC2626" fontWeight="semibold" mb="2px">Tindakan tidak dapat dibatalkan</Text>
                  <Text fontSize="13px" color="#DC2626" lineHeight="1.6">
                    Semua data terkait (komisi, coverage, ko-asuransi, follow-up, riwayat audit) akan dihapus permanen.
                  </Text>
                </Box>
                <Text color="#5D6D7E" fontSize="14px" lineHeight="1.7">
                  Anda yakin ingin menghapus polis{" "}
                  <Text as="span" fontWeight="bold" color="#1C2833">{policy?.policy_number}</Text>?{" "}
                  Untuk polis yang dibatalkan atau lapse, gunakan{" "}
                  <Text as="span" fontWeight="semibold">Batalkan Polis</Text> di bagian Tagihan sebagai gantinya.
                </Text>
                <Box>
                  <Text fontSize="14px" color="#1C2833" mb="6px">Ketik nomor polis untuk melanjutkan:</Text>
                  <Input
                    value={deleteConfirmText} onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder={policy?.policy_number} aria-label="Ketik nomor polis untuk konfirmasi hapus"
                    autoComplete="off" disabled={deleting}
                  />
                </Box>
                {deleteError && <Text fontSize="13px" color="#DC2626">{deleteError}</Text>}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={deleting}
                onClick={() => { setDeleteDialog(false); setDeleteError(null) }}
              >
                Batal
              </Button>
              <Button
                flex="1" bg="#DC2626" color="white" fontSize="15px" borderRadius="8px"
                loading={deleting} loadingText="Menghapus..."
                disabled={deleteConfirmText.trim().toLowerCase() !== (policy?.policy_number ?? '').trim().toLowerCase()}
                _hover={{ bg: "#B91C1C" }}
                onClick={handleDeletePolicy}
              >
                Ya, Hapus Polis
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Follow-up dialog ──────────────────────────────────────────────── */}
      <Dialog.Root
        open={fuDialog}
        onOpenChange={(d) => { if (!d.open && actionLoading !== "followup") setFuDialog(false) }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="440px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Catat Hubungan dengan Nasabah</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="14px">
                <Flex flexDir="column" gap="4px">
                  <Text fontSize="15px" color="#5D6D7E" fontWeight="medium">Jenis Aksi</Text>
                  <SearchSelect
                    ariaLabel="Jenis aksi follow-up"
                    value={fuForm.action_type}
                    onChange={(v) => setFuForm((f) => ({ ...f, action_type: v || "other" }))}
                    options={Object.entries(ACTION_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
                  />
                </Flex>
                <Flex flexDir="column" gap="4px">
                  <Text fontSize="15px" color="#5D6D7E" fontWeight="medium">Catatan</Text>
                  <Textarea
                    aria-label="Catatan follow-up"
                    fontSize="15px" rows={3} placeholder="Contoh: Nasabah minta penawaran ulang minggu depan"
                    value={fuForm.notes}
                    onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFuForm((f) => ({ ...f, notes: e.target.value }))}
                  />
                </Flex>
                <Flex flexDir="column" gap="4px">
                  <Text fontSize="15px" color="#5D6D7E" fontWeight="medium">Hasil (opsional)</Text>
                  <Input
                    aria-label="Hasil follow-up"
                    fontSize="15px" placeholder="Contoh: Setuju perpanjang"
                    value={fuForm.outcome}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFuForm((f) => ({ ...f, outcome: e.target.value }))}
                  />
                </Flex>
                {fuError && <Text fontSize="15px" color="#DC2626">{fuError}</Text>}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={actionLoading === "followup"}
                onClick={() => setFuDialog(false)}
              >
                Batal
              </Button>
              <Button
                flex="1" bg="#0D1B3E" color="white" fontSize="15px" borderRadius="8px"
                loading={actionLoading === "followup"} loadingText="Menyimpan..."
                onClick={logFollowUp}
              >
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Delete coverage dialog ────────────────────────────────────────── */}
      <Dialog.Root
        open={covToDelete !== null}
        onOpenChange={(d) => { if (!d.open && !covDeleting) { setCovToDelete(null); setCovDeleteError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="480px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Hapus Item Coverage</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Text color="#5D6D7E" fontSize="15px" lineHeight="1.6">
                Hapus{" "}
                <Text as="span" fontWeight="semibold" color="#1C2833">
                  {covToDelete
                    ? COVERAGE_TYPE_LABELS[covToDelete.coverage_type] + (covToDelete.coverage_label ? ` – ${covToDelete.coverage_label}` : '')
                    : ''}
                </Text>
                ? Total premi polis akan disesuaikan otomatis.
              </Text>
              <Box mt="12px"><ChangeKindFields value={covDeleteChange} onChange={setCovDeleteChange} billing /></Box>
              {covDeleteError && <Text mt="12px" fontSize="15px" color="#DC2626">{covDeleteError}</Text>}
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={covDeleting}
                onClick={() => { setCovToDelete(null); setCovDeleteError(null) }}
              >
                Batal
              </Button>
              <Button
                flex="1" bg="#DC2626" color="white" fontSize="15px" borderRadius="8px"
                loading={covDeleting} loadingText="Menghapus..."
                _hover={{ bg: "#B91C1C" }}
                onClick={handleDeleteCoverage}
              >
                Ya, Hapus
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Coassurance add/edit dialog ───────────────────────────────────── */}
      <Dialog.Root
        open={caEditDialog}
        onOpenChange={(d) => { if (!d.open && !caEditSaving) { setCaEditDialog(false); setCaEditError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="440px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">
                {editingCaItem ? 'Ubah Ko-Asuransi' : 'Tambah Ko-Asuransi'}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="14px">

                <Flex flexDir="column" gap="4px">
                  <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                    Nama Perusahaan Asuransi <Text as="span" color="#DC2626">*</Text>
                  </Text>
                  <Input
                    bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                    fontSize="14px" color="#1C2833"
                    placeholder="PT Asuransi Wahana Tata"
                    value={caEditForm.co_insurer_name}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setCaEditForm(f => ({ ...f, co_insurer_name: e.target.value }))
                    }
                  />
                </Flex>

                <Flex gap="12px">
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">
                      Share (%) <Text as="span" color="#DC2626">*</Text>
                    </Text>
                    <Input
                      bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                      fontSize="14px" color="#1C2833"
                      type="number" min={0} max={100} step="0.01" placeholder="60"
                      value={caEditForm.share_percent}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaEditForm(f => ({ ...f, share_percent: e.target.value }))
                      }
                    />
                  </Flex>
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Rate Komisi (%)</Text>
                    <Input
                      bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                      fontSize="14px" color="#1C2833"
                      type="number" min={0} max={100} step="0.01" placeholder="15"
                      value={caEditForm.commission_rate}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaEditForm(f => ({ ...f, commission_rate: e.target.value }))
                      }
                    />
                  </Flex>
                </Flex>

                <Flex gap="12px">
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">UP Share (IDR)</Text>
                    <Input
                      bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                      fontSize="14px" color="#1C2833"
                      type="text" inputMode="numeric" placeholder="300.000.000"
                      value={formatIDR(caEditForm.sum_insured_share)}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        const raw = e.target.value.replace(/\D/g, '')
                        setCaEditForm(f => ({ ...f, sum_insured_share: raw }))
                      }}
                    />
                  </Flex>
                  <Flex flexDir="column" gap="4px" flex="1">
                    <Text fontSize="13px" color="#5D6D7E" fontWeight="medium">Premi Share (IDR)</Text>
                    <Input
                      bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                      fontSize="14px" color="#1C2833"
                      type="text" inputMode="numeric" placeholder="3.000.000"
                      value={formatIDR(caEditForm.premium_share)}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        const raw = e.target.value.replace(/\D/g, '')
                        setCaEditForm(f => ({ ...f, premium_share: raw }))
                      }}
                    />
                  </Flex>
                </Flex>

                <Flex align="center" gap="10px" px="14px" py="10px" bg="#F8FAFC" borderRadius="8px" border="1px solid" borderColor="#E2E8F0">
                  <Switch.Root
                    checked={caEditForm.is_leader}
                    onCheckedChange={(e) => setCaEditForm(f => ({ ...f, is_leader: e.checked }))}
                    colorPalette="blue" size="sm"
                  >
                    <Switch.HiddenInput />
                    <Switch.Control />
                  </Switch.Root>
                  <Flex flexDir="column" gap="1px">
                    <Text fontSize="14px" color="#1C2833" fontWeight="medium">Leader</Text>
                    <Text fontSize="13px" color="#64748B">Tandai sebagai insurer leader</Text>
                  </Flex>
                </Flex>

                {caEditError && <Text fontSize="13px" color="#DC2626">{caEditError}</Text>}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={caEditSaving}
                onClick={() => { setCaEditDialog(false); setCaEditError(null) }}
              >
                Batal
              </Button>
              <Button
                flex="1" bg="#7C3AED" color="white" fontSize="15px" borderRadius="8px"
                loading={caEditSaving} loadingText="Menyimpan..."
                _hover={{ bg: "#6D28D9" }}
                onClick={handleSaveCoassurance}
              >
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Coassurance delete confirm dialog ────────────────────────────── */}
      <Dialog.Root
        open={caToDelete !== null}
        onOpenChange={(d) => { if (!d.open && !caDeleting) { setCaToDelete(null); setCaDeleteError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="12px" maxW="400px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Hapus Ko-Insurer</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Text color="#5D6D7E" fontSize="15px" lineHeight="1.6">
                Hapus{" "}
                <Text as="span" fontWeight="semibold" color="#1C2833">
                  {caToDelete?.co_insurer_name ?? ''}
                </Text>{" "}
                ({caToDelete ? parseFloat(caToDelete.share_percent).toFixed(1) : 0}%) dari ko-asuransi polis ini?
              </Text>
              {caDeleteError && <Text mt="12px" fontSize="15px" color="#DC2626">{caDeleteError}</Text>}
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Button
                flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
                fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
                disabled={caDeleting}
                onClick={() => { setCaToDelete(null); setCaDeleteError(null) }}
              >
                Batal
              </Button>
              <Button
                flex="1" bg="#DC2626" color="white" fontSize="15px" borderRadius="8px"
                loading={caDeleting} loadingText="Menghapus..."
                _hover={{ bg: "#B91C1C" }}
                onClick={handleDeleteCoassurance}
              >
                Ya, Hapus
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>
    </Box>
  )

  if (loading) {
    return shell(
      <Flex flexDir="column" gap="24px" p="32px">
        <Skeleton h="32px" w="280px" borderRadius="8px" />
        <Flex gap="24px">
          <Flex flexDir="column" gap="16px" flex="1">
            <Skeleton h="280px" borderRadius="12px" />
            <Skeleton h="200px" borderRadius="12px" />
            <Skeleton h="180px" borderRadius="12px" />
          </Flex>
          <Flex flexDir="column" gap="16px" w="280px">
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
        <Text color="#DC2626" fontSize="15px">{error ?? "Data polis tidak ditemukan"}</Text>
        <Button w="max-content" variant="outline" gap="8px" onClick={() => router.push("/agentra/policies")}>
          <LuArrowLeft size={12} /> Kembali ke Daftar Polis
        </Button>
      </Flex>
    )
  }

  const caTotalPct = sumPct(coassurances.map((c) => parseFloat(c.share_percent)))
  const days = daysUntil(policy.coverage_end)
  const renewalStatusCfg = {
    pending:   { bg: "#FEF3C7", color: "#D97706", label: "Pending" },
    renewed:   { bg: "#DCFCE7", color: "#16A34A", label: "Diperbarui" },
    lapsed:    { bg: "#FEE2E2", color: "#DC2626", label: "Lapse" },
    cancelled: { bg: "#F1F5F9", color: "#64748B", label: "Dibatalkan" },
  }[policy.renewal_status] ?? { bg: "#F1F5F9", color: "#64748B", label: policy.renewal_status }

  const paymentStatusCfg = {
    unpaid:    { bg: "#FEE2E2", color: "#DC2626", label: "Belum Dibayar" },
    paid:      { bg: "#FEF3C7", color: "#D97706", label: "Sudah Dibayar" },
    confirmed: { bg: "#DCFCE7", color: "#16A34A", label: "Terkonfirmasi" },
  }[policy.payment_status] ?? { bg: "#F1F5F9", color: "#64748B", label: policy.payment_status }

  const effectivePremium = coverageTotals.total_premium > 0 ? coverageTotals.total_premium : Number(policy.premium_amount)
  const commissionAmount = policy.commission_amount != null ? Number(policy.commission_amount) : Math.round(effectivePremium * Number(policy.commission_rate) / 100)
  const commissionTaxAmount = policy.commission_tax_amount != null ? Number(policy.commission_tax_amount) : 0
  const netCommissionAmount = policy.net_commission_amount != null ? Number(policy.net_commission_amount) : (commissionAmount - commissionTaxAmount)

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
            <Text color="#1C2833" fontSize="17px" fontWeight="bold">{policy.policy_number}</Text>
            <Badge px="8px" py="2px" borderRadius="full" fontSize="13px" bg="#DBEAFE" color="#1D4ED8">
              {policy.insurer?.short_name ?? policy.insurer_name}
            </Badge>
            <Badge px="8px" py="2px" borderRadius="full" fontSize="13px" bg={renewalStatusCfg.bg} color={renewalStatusCfg.color}>
              {renewalStatusCfg.label}
            </Badge>
            {Boolean(policy.is_coassurance) && (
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

      {/* Two columns from lg; stacked below it, with the actions column first so it is reachable on a phone (FF-05). */}
      <Flex gap="24px" align="flex-start" flexDir={{ base: "column", lg: "row" }}>
        {/* ── Left column ── */}
        <Flex flexDir="column" gap="16px" flex="1" minW={0} w={{ base: "100%", lg: "auto" }} order={{ base: 2, lg: 1 }}>

          {/* Detail Polis */}
          <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="24px">
            <Flex justify="space-between" align="center" mb="20px">
              <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Detail Polis</Text>
              {policy.updated_at && (
                <Text color="#64748B" fontSize="13px">Terakhir diupdate: {formatDate(policy.updated_at)}</Text>
              )}
            </Flex>

            <Flex gap="32px" mb="20px" flexWrap="wrap">
              <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                <Text {...lbl}>NASABAH</Text>
                <Text color="#1C2833" fontSize="15px" fontWeight="semibold">{policy.customer?.display_name ?? policy.customer_name}</Text>
                {policy.customer?.personal_address && (
                  <Text color="#64748B" fontSize="13px">{policy.customer.personal_address}</Text>
                )}
              </Flex>
              <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                <Text {...lbl}>NAMA TERTANGGUNG</Text>
                <Text color="#1C2833" fontSize="15px">
                  {policy.insured_name || policy.customer?.display_name || policy.customer_name}
                </Text>
                {policy.qq_name && policy.qq_name !== (policy.insured_name || policy.customer?.display_name || policy.customer_name) ? (
                  <Text color="#6D28D9" fontSize="13px">Dicetak: {policy.qq_name}</Text>
                ) : !policy.insured_name && (
                  <Text color="#64748B" fontSize="13px">Memakai nama nasabah (tidak ada override)</Text>
                )}
              </Flex>
              <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                <Text {...lbl}>PERIODE POLIS</Text>
                <Text color="#1C2833" fontSize="15px">{formatDate(policy.coverage_start)} – {formatDate(policy.coverage_end)}</Text>
                {days > 0
                  ? <Text color="#3B82F6" fontSize="13px">Sisa {days} hari</Text>
                  : days === 0
                    ? <Text color="#D97706" fontSize="13px">Berakhir hari ini</Text>
                    : <Text color="#DC2626" fontSize="13px">Sudah berakhir {Math.abs(days)} hari lalu</Text>
                }
              </Flex>
            </Flex>

            <Flex gap="32px" mb="24px" flexWrap="wrap">
              <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                <Text {...lbl}>JENIS PRODUK</Text>
                <Text color="#1C2833" fontSize="15px">{productCatalog.label(policy.product_type)}</Text>
              </Flex>
              <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                <Text {...lbl}>SUB-AGEN</Text>
                <PolicySubAgent
                  policyId={policy.policy_id}
                  subAgentId={policy.issuing_agent_id}
                  onChanged={async () => {
                    const token = getAccessToken()
                    if (token) setPolicy(await getPolicyDetail(token, id))
                  }}
                />
              </Flex>
              {catalogError && (
                <Text w="100%" fontSize="13px" color="#DC2626">{catalogError}</Text>
              )}
              {policy.construction_class && (
                <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                  <Text {...lbl}>KELAS KONSTRUKSI</Text>
                  <Flex align="flex-start" gap="8px">
                    <Box px="7px" py="2px" borderRadius="5px" bg="#FEF3C7" fontSize="13px" fontWeight="bold" color="#D97706" whiteSpace="nowrap" flexShrink={0}>
                      Kelas {policy.construction_class}
                    </Box>
                    <Text color="#64748B" fontSize="13px" lineHeight="1.4" pt="2px">
                      {(policyTypeInfo?.option_labels?.construction_class?.[policy.construction_class] ?? "").replace(/^Kelas \w+ – /, "")}
                    </Text>
                  </Flex>
                </Flex>
              )}
              {policy.object_insured && (
                <Flex flexDir="column" gap="4px" flex="1" minW="160px">
                  <Text {...lbl}>OBJEK PERTANGGUNGAN</Text>
                  <Text color="#1C2833" fontSize="15px">{policy.object_insured}</Text>
                </Flex>
              )}
            </Flex>

            {(policy.risk_address || policy.risk_latitude != null) && (
              <Flex justify="space-between" align="flex-end" flexWrap="wrap" gap="12px" mb="24px">
                <Flex flexDir="column" gap="4px" flex="1" minW="220px">
                  <Text {...lbl}>LOKASI RISIKO</Text>
                  <Text color="#1C2833" fontSize="15px">
                    {[policy.risk_address, policy.risk_village, policy.risk_district, policy.risk_city, policy.risk_province, policy.risk_postal_code]
                      .filter(Boolean).join(", ") || "—"}
                  </Text>
                </Flex>
                {policy.risk_latitude != null && policy.risk_longitude != null && (
                  <a
                    href={`https://www.google.com/maps?q=${policy.risk_latitude},${policy.risk_longitude}`}
                    target="_blank" rel="noopener noreferrer"
                  >
                    <Flex align="center" gap="6px" px="10px" py="6px" borderRadius="8px" bg="#EFF6FF" border="1px solid" borderColor="#BFDBFE">
                      <LuMapPin size={13} color="#1D4ED8" />
                      <Text fontSize="13px" color="#1D4ED8" fontWeight="semibold">Buka di Peta</Text>
                    </Flex>
                  </a>
                )}
              </Flex>
            )}

            {/* Rincian Keuangan + Coverage breakdown */}
            <Box bg="#F8FAFC" borderRadius="10px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">

              {/* Header */}
              <Flex px="16px" py="10px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#E2E8F0">
                <Text color="#1C2833" fontSize="14px" fontWeight="semibold">Uang Pertanggungan & Rate</Text>
                {/* <Button
                  size="xs" bg="#0D1B3E" color="white" fontSize="13px" gap="4px" borderRadius="6px"
                  _hover={{ bg: "#1A2F5C" }}
                  onClick={() => { setCovForm({ coverage_type: 'bangunan', coverage_label: '', sum_insured: '', rate_permille: '' }); setCovError(null); setCovChange(newChange('correction')); setCovDialog({ open: true, editing: null }) }}
                >
                  <LuPlus size={10} /> Tambah Item
                </Button> */}
              </Flex>

              {/* Column headers (only when rows exist) */}
              {coverages.length > 0 && (
                <Flex px="16px" py="6px" gap="8px" bg="#F1F5F9" borderBottom="1px solid" borderColor="#E2E8F0">
                  <Text flex="1.5" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em">KATEGORI</Text>
                  <Text flex="1" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">UANG PERTANGGUNGAN</Text>
                  <Text w="64px" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">RATE ‰</Text>
                  <Text w="90px" color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.05em" textAlign="right">PREMI</Text>
                  <Box w="44px" />
                </Flex>
              )}

              {/* Skeleton while loading */}
              {coverageLoading && (
                <Flex px="16px" py="14px" align="center" justify="center">
                  <Text color="#64748B" fontSize="14px">Memuat...</Text>
                </Flex>
              )}

              {/* Empty state */}
              {!coverageLoading && coverages.length === 0 && (
                <Flex px="16px" py="20px" align="center" justify="center">
                  <Text color="#64748B" fontSize="15px">Belum ada item pertanggungan. Tambahkan lewat Endosemen Data Polis atau Koreksi Data.</Text>
                </Flex>
              )}

              {/* Coverage rows */}
              {!coverageLoading && coverages.map((cov) => (
                <Flex key={cov.coverage_id} px="16px" py="10px" gap="8px" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
                  <Flex flexDir="column" flex="1.5" gap="1px">
                    <Text color="#1C2833" fontSize="14px">{COVERAGE_TYPE_LABELS[cov.coverage_type]}</Text>
                    {cov.coverage_label && <Text color="#64748B" fontSize="13px">{cov.coverage_label}</Text>}
                  </Flex>
                  <Text flex="1" color="#64748B" fontSize="13px" fontFamily="mono" textAlign="right">
                    {fmt(cov.sum_insured)}
                  </Text>
                  <Text w="64px" color="#64748B" fontSize="13px" textAlign="right">
                    {parseFloat(cov.rate_permille)}‰
                  </Text>
                  <Text w="90px" color="#1C2833" fontSize="14px" fontWeight="medium" textAlign="right">
                    {fmt(cov.premium_amount)}
                  </Text>
                </Flex>
              ))}

              {/* Total row */}
              {coverages.length > 0 && (
                <Flex px="16px" py="10px" gap="8px" justify="space-between" align="center" bg="#F1F5F9" borderBottom="1px solid" borderColor="#E2E8F0">
                  <Text color="#64748B" fontSize="13px" fontWeight="semibold">
                    Total UP: {fmt(coverageTotals.total_sum_insured)}
                  </Text>
                  <Text color="#1C2833" fontSize="14px" fontWeight="semibold">
                    Total Premi: {fmt(coverageTotals.total_premium)}
                  </Text>
                </Flex>
              )}

              {/* KOMISI breakdown */}
              <Flex px="16px" py="10px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
                <Text color="#64748B" fontSize="13px">Gross Komisi ({policy.commission_rate}%)</Text>
                <Text color="#1C2833" fontSize="14px">{fmt(commissionAmount)}</Text>
              </Flex>
              {commissionTaxAmount > 0 && (
                <Flex px="16px" py="8px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
                  <Text color="#64748B" fontSize="13px">PPh / Pajak ({((policy.commission_tax_rate ?? 0) * 100).toFixed(1)}%)</Text>
                  <Text color="#DC2626" fontSize="13px">−{fmt(commissionTaxAmount)}</Text>
                </Flex>
              )}
              <Flex px="16px" py="10px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="#F0FDF4">
                <Text color="#15803D" fontSize="14px" fontWeight="semibold">Net Komisi (Agen)</Text>
                <Text color="#15803D" fontSize="15px" fontWeight="bold">{fmt(netCommissionAmount)}</Text>
              </Flex>
              {policy.materai_amount > 0 && (
                <Flex px="16px" py="8px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
                  <Text color="#64748B" fontSize="13px">Materai</Text>
                  <Text color="#1C2833" fontSize="13px">{fmt(policy.materai_amount)}</Text>
                </Flex>
              )}
              {(policy.biaya_polis ?? 0) > 0 && (
                <Flex px="16px" py="8px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
                  <Text color="#64748B" fontSize="13px">Biaya Polis</Text>
                  <Text color="#1C2833" fontSize="13px">{fmt(policy.biaya_polis!)}</Text>
                </Flex>
              )}
              {(policy.diskon ?? 0) > 0 && (
                <Flex px="16px" py="8px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#F1F5F9" bg="white">
                  <Text color="#64748B" fontSize="13px">Diskon</Text>
                  <Text color="#DC2626" fontSize="13px">−{fmt(policy.diskon!)}</Text>
                </Flex>
              )}
              <Flex px="16px" py="10px" justify="space-between" align="center" borderBottom="1px solid" borderColor="#BFDBFE" bg="#EFF6FF">
                <Text color="#1D4ED8" fontSize="14px" fontWeight="semibold">Tagihan Nasabah</Text>
                <Text color="#1D4ED8" fontSize="15px" fontWeight="bold">
                  {fmt(Number(policy.customer_premium_amount ?? 0))}
                </Text>
              </Flex>

              {/* STATUS PEMBAYARAN */}
              <Flex px="16px" py="12px" justify="space-between" align="center" bg="#EFF6FF">
                <Text color="#1D4ED8" fontSize="14px" fontWeight="bold">STATUS PEMBAYARAN</Text>
                <Badge px="10px" py="3px" borderRadius="full" fontSize="13px" bg={paymentStatusCfg.bg} color={paymentStatusCfg.color}>
                  {paymentStatusCfg.label}
                </Badge>
              </Flex>
            </Box>

            {policy.coverage_notes && (
              <Box mt="16px" p="12px" bg="#F8FAFC" borderRadius="8px" border="1px solid" borderColor="#E2E8F0">
                <Text color="#64748B" fontSize="13px" fontWeight="semibold" mb="4px">CATATAN COVERAGE</Text>
                <Text color="#1C2833" fontSize="14px">{policy.coverage_notes}</Text>
              </Box>
            )}
          </Box>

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
            customer={{ name: policy.customer_name, whatsapp: policy.customer?.personal_whatsapp ?? policy.customer?.pic_whatsapp }}
            onChanged={() => {
              loadLogs()
              const token = getAccessToken()
              if (token) getPolicyDetail(token, id).then(setPolicy).catch(() => flagIssue('data polis', true))
            }}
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
            canSend={!!(policy.customer?.personal_whatsapp ?? policy.customer?.pic_whatsapp)}
            onChanged={loadLogs}
          /></LazyPanel>

          <LazyPanel><ClaimsPanel
            policy={{ id: policy.policy_id, number: policy.policy_number, coverage_start: policy.coverage_start, coverage_end: policy.coverage_end, cancelled: policy.renewal_status === "cancelled" }}
            onChanged={loadLogs}
          /></LazyPanel>

          <LazyPanel><TasksPanel link={{ policy_id: policy.policy_id, label: policy.policy_number }} /></LazyPanel>

          <LazyPanel><DocumentsPanel policy={{ id: policy.policy_id, number: policy.policy_number }} onChanged={loadLogs} /></LazyPanel>

          {/* Follow-up Log */}
          <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="24px">
            <Flex align="center" gap="8px" mb="20px">
              <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Riwayat Hubungan dengan Nasabah</Text>
            </Flex>
            {(!policy.follow_ups || policy.follow_ups.length === 0) ? (
              <Flex align="center" justify="center" py="24px">
                <Text color="#64748B" fontSize="15px">Belum ada follow-up tercatat</Text>
              </Flex>
            ) : (
              <Flex flexDir="column" gap="16px">
                {policy.follow_ups.map((f) => (
                  <Flex key={f.follow_up_id} gap="12px">
                    <Box p="8px" bg="#F1F5F9" borderRadius="full" h="fit-content" color="#64748B" flexShrink={0}>
                      <ActionIcon type={f.action_type} />
                    </Box>
                    <Flex flexDir="column" gap="4px">
                      <Flex align="center" gap="8px">
                        <Text color="#1C2833" fontSize="14px" fontWeight="semibold">
                          {ACTION_TYPE_LABELS[f.action_type ?? ""] ?? "Hubungi Lagi"}
                        </Text>
                        <Text color="#64748B" fontSize="13px">
                          {f.created_at ? formatDateTime(f.created_at) : formatDate(f.follow_up_date)}
                        </Text>
                      </Flex>
                      {f.notes && <Text color="#64748B" fontSize="13px" lineHeight="1.6">{f.notes}</Text>}
                      {f.outcome && <Text color="#1C2833" fontSize="13px" fontStyle="italic">Hasil: {f.outcome}</Text>}
                    </Flex>
                  </Flex>
                ))}
              </Flex>
            )}
          </Box>

          {/* Riwayat Polis */}
          <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="24px">
            <Flex align="center" gap="8px" mb="20px">
              <Box color="#64748B"><LuHistory size={16} /></Box>
              <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Riwayat Polis</Text>
            </Flex>
            {logsLoading ? (
              <Flex align="center" justify="center" py="24px">
                <Text color="#64748B" fontSize="15px">Memuat riwayat...</Text>
              </Flex>
            ) : logs.length === 0 ? (
              <Flex align="center" justify="center" py="24px">
                <Text color="#64748B" fontSize="15px">Belum ada riwayat perubahan</Text>
              </Flex>
            ) : (
              <Flex flexDir="column">
                {logs.map((log, idx) => {
                  const meta = logMeta(log.metadata)
                  const isCorrection = meta.kind === "correction"
                  const cfg = isCorrection
                    ? { label: "Koreksi", bg: "#E0F2FE", color: "#0369A1" }
                    : LOG_EVENT[log.event_type] ?? { label: log.event_type, bg: "#F1F5F9", color: "#64748B" }
                  return (
                    <Flex key={log.log_id} gap="12px" pb={idx < logs.length - 1 ? "16px" : "0"}>
                      <Flex flexDir="column" align="center">
                        <Box p="8px" borderRadius="full" bg={cfg.bg} color={cfg.color} flexShrink={0}>
                          <LogIcon type={log.event_type} />
                        </Box>
                        {idx < logs.length - 1 && (
                          <Box w="1px" flex="1" bg="#E2E8F0" mt="4px" minH="12px" />
                        )}
                      </Flex>
                      <Flex flexDir="column" gap="2px">
                        <Flex align="center" gap="6px" flexWrap="wrap">
                          <Badge px="6px" py="1px" borderRadius="full" fontSize="13px" bg={cfg.bg} color={cfg.color}>
                            {cfg.label}
                          </Badge>
                          <Text color="#64748B" fontSize="13px">{formatDateTime(log.created_at)}</Text>
                        </Flex>
                        <Text color="#1C2833" fontSize="14px" lineHeight="1.5">{log.description}</Text>
                        {isCorrection && typeof meta.reason === "string" && (
                          <Text color="#64748B" fontSize="13px">Alasan: {meta.reason}</Text>
                        )}
                        {!isCorrection && (typeof meta.endorsement_number === "string" || typeof meta.effective_date === "string") && (
                          <Text color="#64748B" fontSize="13px">
                            {typeof meta.endorsement_number === "string" && `No. endosemen ${meta.endorsement_number}`}
                            {typeof meta.endorsement_number === "string" && typeof meta.effective_date === "string" && " · "}
                            {typeof meta.effective_date === "string" && `efektif ${formatDate(meta.effective_date)}`}
                          </Text>
                        )}
                        {typeof meta.customer_from === "string" && (
                          <Text color="#64748B" fontSize="13px">{meta.customer_from} → {String(meta.customer_to ?? "")}</Text>
                        )}
                        {log.old_value && log.new_value && (
                          <Text color="#64748B" fontSize="13px" fontFamily="mono">
                            {log.old_value} → {log.new_value}
                          </Text>
                        )}
                      </Flex>
                    </Flex>
                  )
                })}
              </Flex>
            )}
          </Box>
        </Flex>

        {/* ── Right column ── */}
        <Flex flexDir="column" gap="16px" w={{ base: "100%", lg: "280px" }} flexShrink={0} order={{ base: 1, lg: 2 }}>

          {/* Days to expiry + actions */}
          <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px" textAlign="center">
            <Text color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.08em" mb="12px">
              {days > 0 ? "HARI MENUJU EXPIRY" : days === 0 ? "BERAKHIR HARI INI" : "SUDAH BERAKHIR"}
            </Text>
            <Text color={days < 0 ? "#DC2626" : "#0D1B3E"} fontSize="52px" fontWeight="bold" lineHeight="1">
              {Math.abs(days)}
            </Text>
            <Text color={days < 0 ? "#DC2626" : "#0D1B3E"} fontSize="17px" fontWeight="semibold" mb="12px">Hari</Text>
            <Flex align="center" justify="center" gap="6px" color="#64748B" fontSize="13px" mb="20px">
              <LuCalendar size={13} /> Berakhir: {formatDate(policy.coverage_end)}
            </Flex>
            <Flex flexDir="column" gap="8px">
              {policy.payment_status === "unpaid" && (
                <Button
                  w="100%" variant="outline" borderColor="#3B82F6" color="#3B82F6" fontSize="14px" gap="6px"
                  _hover={{ bg: "#EFF6FF" }}
                  onClick={() => document.getElementById("pembayaran")?.scrollIntoView({ behavior: "smooth" })}
                >
                  <LuCreditCard size={13} /> Catat Pembayaran
                </Button>
              )}
              <Button
                w="100%" bg="#16A34A" color="white" fontSize="14px" gap="6px"
                _hover={{ bg: "#15803D" }}
                loading={actionLoading === "renewed"}
                disabled={policy.renewal_status === "renewed"}
                onClick={markRenewed}
              >
                <LuCircleCheck size={13} /> Tandai Sudah Diperbarui
              </Button>
              <Button
                w="100%" variant="outline" borderColor="#D97706" color="#D97706" fontSize="14px" gap="6px"
                _hover={{ bg: "#FFFBEB" }}
                onClick={openEndorseDialog}
              >
                <LuClipboard size={13} /> Endosemen Data Polis
              </Button>
              <Button
                w="100%" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="14px" gap="6px"
                onClick={openFollowUpDialog}
              >
                <LuMessageSquare size={13} /> Catat Hubungan dengan Nasabah
              </Button>

              <Box h="1px" bg="#E2E8F0" my="4px" />

              {actionError && (
                <Text fontSize="15px" color="#DC2626" mb="4px">{actionError}</Text>
              )}

              <Button
                w="100%" variant="outline" borderColor="#93C5FD" color="#1D4ED8" fontSize="14px" gap="6px"
                _hover={{ bg: "#EFF6FF" }}
                onClick={openKoreksiDialog}
              >
                <LuPencil size={13} /> Koreksi Data Polis
              </Button>
              <Button
                w="100%" variant="outline" borderColor="#FECACA" color="#DC2626" fontSize="14px" gap="6px"
                _hover={{ bg: "#FEF2F2" }}
                onClick={() => { setDeleteError(null); setDeleteConfirmText(''); setDeleteDialog(true) }}
              >
                <LuTrash2 size={13} /> Hapus Polis
              </Button>
            </Flex>
          </Box>

          {/* Customer contact */}
          <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px">
            <Text color="#1C2833" fontSize="15px" fontWeight="semibold" mb="14px">Kontak Nasabah</Text>
            <Flex align="center" gap="10px" mb="14px">
              <Avatar.Root w="36px" h="36px" bg="#1D4ED8" borderRadius="full">
                <Avatar.Fallback color="white" fontSize="13px" fontWeight="bold">
                  {getInitials(policy.customer?.display_name ?? policy.customer_name)}
                </Avatar.Fallback>
              </Avatar.Root>
              <Flex flexDir="column">
                <Text color="#1C2833" fontSize="14px" fontWeight="semibold">{policy.customer?.display_name ?? policy.customer_name}</Text>
                <Text color="#64748B" fontSize="13px">
                  {(policy.customer?.customer_type ?? policy.customer_type) === "company" ? "Korporat" : "Perorangan"}
                </Text>
              </Flex>
            </Flex>
            <Flex gap="8px">
              <Button
                flex="1" size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="13px" gap="4px"
                onClick={() => router.push(`/agentra/customer/detail?id=${encodeURIComponent(policy.customer?.customer_id ?? policy.customer_id)}`)}
              >
                <LuUser size={12} /> Detail
              </Button>
              {(policy.customer?.personal_whatsapp ?? policy.customer?.pic_whatsapp) && (
                <Button
                  flex="1" size="sm" bg="#25D366" color="white" fontSize="13px" gap="4px"
                  onClick={() => {
                    const wa = policy.customer?.personal_whatsapp ?? policy.customer?.pic_whatsapp
                    const url = wa ? whatsappUrl(wa) : null
                    if (url) window.open(url, "_blank", "noopener,noreferrer")
                  }}
                >
                  <FaWhatsapp size={12} /> WhatsApp
                </Button>
              )}
            </Flex>
          </Box>

          {/* Notes */}
          {policy.notes && (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px">
              <Text color="#1C2833" fontSize="15px" fontWeight="semibold" mb="8px">Catatan Internal</Text>
              <Text color="#64748B" fontSize="14px" lineHeight="1.6">{policy.notes}</Text>
            </Box>
          )}

          {/* Ko-Asuransi card */}
          {Boolean(policy.is_coassurance) && (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E9D5FF" p="20px">
              <Flex align="center" justify="space-between" gap="8px" mb="14px">
                <Flex flexDir="column" align="flex-start" gap="4px" minW={0}>
                  <Box px="6px" py="1px" borderRadius="4px" bg="#F3E8FF" fontSize="12px" fontWeight="bold" color="#7C3AED" whiteSpace="nowrap">KO-ASURANSI</Box>
                  <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Peserta Ko-Asuransi</Text>
                </Flex>
                <Button
                  size="xs" bg="#7C3AED" color="white" fontSize="13px" gap="3px" borderRadius="6px" flexShrink={0} whiteSpace="nowrap"
                  _hover={{ bg: "#6D28D9" }} onClick={openAddCoassurance}
                >
                  <LuPlus size={10} /> Tambah
                </Button>
              </Flex>
              {caLoading ? (
                <Text color="#64748B" fontSize="13px">Memuat...</Text>
              ) : coassurances.length === 0 ? (
                <Text color="#64748B" fontSize="13px">Tidak ada data ko-insurer.</Text>
              ) : (
                <Flex flexDir="column" gap="8px">
                  {coassurances.map(ca => (
                    <Box key={ca.coassurance_id} p="10px" bg="#FAF5FF" borderRadius="8px" border="1px solid" borderColor="#E9D5FF">
                      <Flex justify="space-between" align="flex-start" mb="4px">
                        <Flex align="center" gap="6px" flexWrap="wrap">
                          <Text fontSize="13px" color="#1C2833" fontWeight="semibold">{ca.co_insurer_name}</Text>
                          {Boolean(ca.is_leader) && (
                            <Box px="5px" py="1px" borderRadius="3px" bg="#DBEAFE" fontSize="13px" fontWeight="bold" color="#1D4ED8">LEADER</Box>
                          )}
                        </Flex>
                        <Flex align="center" gap="4px">
                          <Text fontSize="14px" color="#7C3AED" fontWeight="bold">{parseFloat(ca.share_percent).toFixed(1)}%</Text>
                          <IconButton
                            size="xs" variant="ghost" aria-label="Ubah"
                            color="#64748B" _hover={{ bg: "#EDE9FE", color: "#7C3AED" }}
                            onClick={() => openEditCoassurance(ca)}
                          >
                            <LuPencil size={11} />
                          </IconButton>
                          <IconButton
                            size="xs" variant="ghost" aria-label="Hapus"
                            color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }}
                            onClick={() => setCaToDelete(ca)}
                          >
                            <LuTrash2 size={11} />
                          </IconButton>
                        </Flex>
                      </Flex>
                      {ca.premium_share != null && ca.premium_share > 0 && (
                        <Text fontSize="13px" color="#64748B">Premi: {fmt(ca.premium_share)}</Text>
                      )}
                      {ca.commission_amount > 0 && (
                        <Text fontSize="13px" color="#64748B">Komisi: {fmt(ca.commission_amount)}</Text>
                      )}
                    </Box>
                  ))}
                  {coassurances.length > 0 && (
                    <Flex justify="flex-end" mt="4px">
                      <Box
                        px="8px" py="2px" borderRadius="full" fontSize="13px" fontWeight="semibold"
                        bg={caTotalPct === 100 ? "#DCFCE7" : "#FEF3C7"}
                        color={caTotalPct === 100 ? "#16A34A" : "#D97706"}
                      >
                        Total: {caTotalPct}%
                      </Box>
                    </Flex>
                  )}
                </Flex>
              )}
            </Box>
          )}
        </Flex>
      </Flex>
    </Flex>
  )
}

"use client"

import { TopBar } from "@/components/layout"
import {
  Box, Button, Combobox, createListCollection, Dialog, Flex, Grid, IconButton,
  Input, Spinner, Switch, Table, Text, Textarea,
} from "@chakra-ui/react"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState } from "react"
import { LuArrowLeft, LuFileText, LuZap, LuPlus, LuPencil, LuTrash2, LuX } from "react-icons/lu"
import { getAccessToken } from "@/lib/auth/session"
import { SearchSelect } from "@/components/ui/search-select"
import { SubAgentSelect } from "@/components/sub-agents"
import {
  createPolicy, addCoassuranceParticipant,
  type CreatePolicyPayload, type ApiCoverageType, type ApiProductType, COVERAGE_TYPE_LABELS,
} from "@/lib/api/policies"
import { getCustomers, getCustomerDetail, type ApiCustomer } from "@/lib/api/customers"
import { errorMessage, requireSession } from "@/lib/api/client"
import { addToISODate, localISODate, parseDecimalID, sumPct } from "@/lib/format"
import { validateCoassurance } from "@/lib/coassurance"
import { getInsurers, type ApiInsurer } from "@/lib/api/insurers"
import { getMasterProducts, getProductTypes, type ApiMasterProduct, type ApiProductTypeInfo } from "@/lib/api/master-products"
import { useWilayahCascade } from "@/lib/hooks/useWilayahCascade"
import { RISK_GROUP_LABELS } from "@/lib/api/risk-details"
import { getQuote, linkQuotePolicy } from "@/lib/api/quotes"
import { CURRENCIES } from "@/lib/api/schedules"
import { DraftTermsEditor, type DraftTerm } from "@/components/policy-terms"
import {
  EMPTY_RISK_FORM, RiskDetailsFields, membersToPayload, riskFormToPayload, validateRisk,
  type MemberForm, type RiskForm,
} from "@/components/risk-details"

const uid = (): string => {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID()
  return Math.random().toString(36).slice(2) + Date.now().toString(36)
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const INPUT = {
  bg: "white", border: "1px solid", borderColor: "#E2E8F0",
  borderRadius: "8px", fontSize: "14px", color: "#1C2833", h: "40px",
} as const

const INPUT_LG = { ...INPUT, fontSize: "15px" } as const

const LBL = { color: "#5D6D7E", fontSize: "13px", fontWeight: "semibold", letterSpacing: "0.04em" } as const

// ─── IDR number helpers ───────────────────────────────────────────────────────

// Format raw digit string → "400.000.000" (dots as thousand separator)
function toIDR(raw: string): string {
  const digits = raw.replace(/\D/g, "")
  return digits ? Number(digits).toLocaleString("id-ID") : ""
}

// Parse formatted IDR string → raw number
function rawIDR(formatted: string): number {
  return parseInt(formatted.replace(/\./g, "").replace(/,/g, "") || "0", 10) || 0
}

// For display of computed numbers
function fmt(n: number) {
  return "Rp " + Math.round(n).toLocaleString("id-ID")
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="24px">
      <Box borderLeft="3px solid #0D1B3E" pl="10px" mb="20px">
        <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">{title}</Text>
      </Box>
      {children}
    </Box>
  )
}

function FField({ label, required, hint, children }: {
  label: string; required?: boolean; hint?: string; children: React.ReactNode
}) {
  return (
    <Flex flexDir="column" gap="5px">
      <Text {...LBL}>
        {label.toUpperCase()}
        {required && <Text as="span" color="#DC2626"> *</Text>}
      </Text>
      {children}
      {hint && <Text fontSize="13px" color="#64748B">{hint}</Text>}
    </Flex>
  )
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface LocalCoverage {
  _id:            string
  coverage_type:  ApiCoverageType
  coverage_label: string
  sum_insured:    number
  rate_permille:  number
  premium_amount: number
  count_in_tsi:   boolean
}

interface LocalCoassurance {
  _id:               string
  co_insurer_name:   string
  is_leader:         boolean
  share_percent:     string
  sum_insured_share: string
  premium_share:     string
  commission_rate:   string
}

const EMPTY_CA: LocalCoassurance = {
  _id: "", co_insurer_name: "", is_leader: false,
  share_percent: "", sum_insured_share: "", premium_share: "", commission_rate: "",
}

const EMPTY_COV_FORM = {
  coverage_type:  "bangunan" as ApiCoverageType,
  coverage_label: "",
  sum_insured:    "",   // formatted IDR string e.g. "400.000.000"
  rate_permille:  "",
  count_in_tsi:   true,
}

const CUSTOMER_PAGE_SIZE = 50

function mergeCustomers(prev: ApiCustomer[], incoming: ApiCustomer[]) {
  const known = new Set(prev.map(c => c.customer_id))
  const extra = incoming.filter(c => !known.has(c.customer_id))
  return extra.length ? [...prev, ...extra] : prev
}

// ─── Fallback products ────────────────────────────────────────────────────────

const FALLBACK_PRODUCTS = [
  { product_code: "fire",       product_name: "Kebakaran" },
  { product_code: "motorcycle", product_name: "Kendaraan Motor" },
  { product_code: "car",        product_name: "Kendaraan Mobil" },
  { product_code: "travel",     product_name: "Perjalanan" },
  { product_code: "cargo",      product_name: "Kargo" },
  { product_code: "kecelakaan", product_name: "Kecelakaan Diri" },
  { product_code: "aep",        product_name: "AEP" },
  { product_code: "other",      product_name: "Lainnya" },
]


const EMPTY = {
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

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function NewPolicy() {
  const router = useRouter()

  const [form, setForm]                     = useState(EMPTY)
  // `customers` is a cache of every customer seen so far (so the selected card can show a name);
  // `customerResults` is the page-by-page list behind the dropdown for the current search.
  const [customers, setCustomers]           = useState<ApiCustomer[]>([])
  const [customerResults, setCustomerResults] = useState<ApiCustomer[]>([])
  const [customerPage, setCustomerPage]     = useState({ page: 0, totalPages: 1 })
  const [customerLoading, setCustomerLoading] = useState(false)
  const [customerSearch, setCustomerSearch] = useState("")
  const [comboKey, setComboKey]             = useState(0)  // increment to remount combobox
  const [insurers, setInsurers]             = useState<ApiInsurer[]>([])
  const [masterProducts, setMasterProducts] = useState<ApiMasterProduct[]>([])
  const [productTypes, setProductTypes]     = useState<ApiProductTypeInfo[]>([])

  const [commissionSource, setCommissionSource] = useState<
    { kind: "product"; name: string } | { kind: "manual" } | null
  >(null)
  const [prefixHint, setPrefixHint]   = useState<ApiMasterProduct | null>(null)
  const [endDateAuto, setEndDateAuto] = useState(true)

  // Endorsements are recorded from the policy detail page; a new policy is never one.
  const isEndorsement = false

  // Co-assurance state
  const [isCoassurance, setIsCoassurance]   = useState(false)
  const [coassurances, setCoassurances]     = useState<LocalCoassurance[]>([])
  const [caDialog, setCaDialog]             = useState(false)
  const [editingCa, setEditingCa]           = useState<LocalCoassurance | null>(null)
  const [caForm, setCaForm]                 = useState<LocalCoassurance>({ ...EMPTY_CA, _id: "" })
  const [caError, setCaError]               = useState<string | null>(null)

  // Product-specific risk details (vehicle, shipment, travellers, insured people, property).
  const [riskForm, setRiskForm]       = useState<RiskForm>(EMPTY_RISK_FORM)
  const [riskMembers, setRiskMembers] = useState<MemberForm[]>([])

  const [localCoverages, setLocalCoverages] = useState<LocalCoverage[]>([])
  const [draftTerms, setDraftTerms]         = useState<DraftTerm[]>([])
  const [covDialogOpen, setCovDialogOpen]   = useState(false)
  const [editingCov, setEditingCov]         = useState<LocalCoverage | null>(null)
  const [covForm, setCovForm]               = useState(EMPTY_COV_FORM)
  const [covError, setCovError]             = useState<string | null>(null)
  const [deletingCov, setDeletingCov]       = useState<LocalCoverage | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [error, setError]           = useState<string | null>(null)
  const [loadError, setLoadError]   = useState<string | null>(null)
  // Set when this policy is being issued from an accepted quote ("Buat polis" on the quote page).
  const [quoteId, setQuoteId]       = useState<string | null>(null)

  // ── Data load ────────────────────────────────────────────────────────────

  useEffect(() => {
    const token = getAccessToken()
    if (!token) { requireSession(); return }
    let cancelled = false
    // "Tambah polis" on the customer list links here with ?customer_id=… to preselect the customer.
    const query = new URLSearchParams(window.location.search)
    const preselectId = query.get("customer_id")
    const fromQuoteId = query.get("quote_id")
    // Product types drive the risk form and construction class.
    getProductTypes(token).then(t => { if (!cancelled) setProductTypes(t) })
      .catch(() => { if (!cancelled) setLoadError("Jenis produk belum bisa dimuat, sehingga kolom khusus produk (mis. kelas konstruksi) tidak tampil. Muat ulang halaman.") })
    Promise.all([
      getInsurers(token, true),
      getMasterProducts(token),
    ]).then(async ([i, mp]) => {
      if (cancelled) return
      setInsurers(i)
      const activeProducts = mp.filter(p => Boolean(p.is_active))
      setMasterProducts(activeProducts)
      if (fromQuoteId) {
        // Prefill from the insurer offer the customer accepted. A failure just leaves the form empty.
        try {
          const quote = await getQuote(token, fromQuoteId)
          const option = quote.options.find(o => o.option_id === quote.accepted_option_id)
          if (cancelled) return
          if (quote.status === "accepted" && option && !quote.policy_id) {
            const product = activeProducts.find(p => p.product_code === quote.product_type)
            setQuoteId(quote.quote_id)
            setForm(f => ({
              ...f,
              insurer_id: option.insurer_id,
              product_type: quote.product_type,
              sum_insured: toIDR(String(quote.sum_insured)),
              premium_amount: toIDR(String(option.premium_amount)),
              biaya_polis: option.biaya_polis ? toIDR(String(option.biaya_polis)) : f.biaya_polis,
              materai_amount: option.materai_amount ? toIDR(String(option.materai_amount)) : f.materai_amount,
              coverage_start: quote.coverage_start ?? f.coverage_start,
              coverage_end: quote.coverage_end ?? f.coverage_end,
              object_insured: quote.object_description ?? f.object_insured,
              commission_rate: product ? parseFloat(product.commission_rate).toString() : f.commission_rate,
              commission_tax_rate: product?.default_tax_rate != null ? String(product.default_tax_rate * 100) : f.commission_tax_rate,
            }))
            if (quote.coverage_end) setEndDateAuto(false)
            if (product) setCommissionSource({ kind: "product", name: product.product_name })
            // [v2.1.0] Itemised quote → coverage items at the accepted insurer's rates; structured terms; panel; currency.
            const localIds = quote.items.map(() => uid())
            if (quote.items.length && option.item_rates.length) {
              setLocalCoverages(quote.items.map((it, i) => {
                const r = option.item_rates.find(x => x.item_id === it.item_id)
                return {
                  _id: localIds[i], coverage_type: (it.coverage_type as ApiCoverageType), coverage_label: it.label ?? "",
                  sum_insured: it.sum_insured, rate_permille: r?.rate_permille ?? 0, premium_amount: r?.premium_amount ?? 0, count_in_tsi: it.count_in_tsi,
                }
              }))
            }
            if (option.terms.length) {
              const now = new Date().toISOString()
              setDraftTerms(option.terms.map((t) => ({
                term_id: uid(), coverage_id: t.coverage_index != null && localIds[t.coverage_index] ? localIds[t.coverage_index] : null,
                coverage_type: null, coverage_label: null, term_type: t.term_type ?? "clause", clause_code: t.clause_code ?? null,
                title: t.title ?? "Risiko Sendiri", description: t.description ?? null, deductible_type: t.deductible_type ?? null,
                deductible_amount: t.deductible_amount ?? null, deductible_percent: t.deductible_percent ?? null, created_at: now, updated_at: now,
              })))
            }
            if (quote.accepted_panel && quote.accepted_panel.length > 1) {
              setIsCoassurance(true)
              setCoassurances(quote.accepted_panel.map((oid) => quote.options.find(o => o.option_id === oid)).filter((o): o is NonNullable<typeof o> => !!o).map((o) => ({
                _id: uid(), co_insurer_name: o.insurer_name ?? o.insurer_short_name ?? "", is_leader: o.option_id === quote.accepted_option_id,
                share_percent: String(o.share_percent ?? ""), sum_insured_share: "", premium_share: "", commission_rate: "",
              })))
            }
            if (quote.currency && quote.currency !== "IDR") {
              setForm(f => ({ ...f, currency: quote.currency, exchange_rate: String(quote.exchange_rate) }))
            }
          }
        } catch { /* prefill is optional; the form just starts empty */ }
      }
      if (preselectId) {
        // The customer may not be on the first dropdown page: fetch it so the selected card can show its name.
        try {
          const d = await getCustomerDetail(token, preselectId)
          if (cancelled) return
          setCustomers(prev => prev.some(x => x.customer_id === d.customer_id) ? prev : [d, ...prev])
        } catch { return }
        setForm(f => f.customer_id ? f : { ...f, customer_id: preselectId })
      }
    }).catch((err: unknown) => {
      if (!cancelled) setLoadError(errorMessage(err, "Gagal memuat data insurer atau produk. Muat ulang halaman."))
    })
    return () => { cancelled = true }
  }, [router])

  // The dropdown lists customers one page at a time: this effect loads page 1 for the current
  // search (debounced while typing); scrolling to the bottom of the list loads the next page.
  useEffect(() => {
    const token = getAccessToken()
    if (!token) return
    const q = customerSearch.trim()
    const controller = new AbortController()
    const t = setTimeout(() => {
      setCustomerLoading(true)
      getCustomers(token, { params: q || undefined, page: 1, limit: CUSTOMER_PAGE_SIZE, signal: controller.signal })
        .then((res) => {
          const found = res.data ?? []
          setCustomerResults(found)
          setCustomerPage({ page: 1, totalPages: res.pagination.total_pages })
          setCustomers(prev => mergeCustomers(prev, found))
          setCustomerLoading(false)
        })
        .catch(() => { if (!controller.signal.aborted) setCustomerLoading(false) })
    }, q ? 300 : 0)
    return () => { clearTimeout(t); controller.abort() }
  }, [customerSearch])

  const latestSearch = useRef("")
  useEffect(() => { latestSearch.current = customerSearch.trim() }, [customerSearch])

  function loadMoreCustomers() {
    const token = getAccessToken()
    if (!token || customerLoading || customerPage.page >= customerPage.totalPages) return
    const next = customerPage.page + 1
    const queryAtStart = customerSearch.trim()
    setCustomerLoading(true)
    getCustomers(token, { params: queryAtStart || undefined, page: next, limit: CUSTOMER_PAGE_SIZE })
      .then((res) => {
        // The user typed a new search while this page was loading: its rows belong to the old list (FF-15).
        if (latestSearch.current !== queryAtStart) return
        const found = res.data ?? []
        setCustomerResults(prev => mergeCustomers(prev, found))
        setCustomerPage({ page: next, totalPages: res.pagination.total_pages })
        setCustomers(prev => mergeCustomers(prev, found))
      })
      .catch(() => { /* keep what is already listed; scrolling again retries */ })
      .finally(() => setCustomerLoading(false))
  }

  // ── Derived ──────────────────────────────────────────────────────────────

  // Master products can contain the same product twice (same code or same name); the dropdown lists each once.
  const productOptions = useMemo(() => {
    if (masterProducts.length === 0) return FALLBACK_PRODUCTS
    const seen = new Set<string>()
    return masterProducts.filter(p => {
      const key = p.product_name.trim().toLowerCase()
      if (seen.has(key) || seen.has(p.product_code)) return false
      seen.add(key); seen.add(p.product_code)
      return true
    })
  }, [masterProducts])

  const customerCollection = useMemo(() => {
    // The server already matched the search (name, NIK, phone...); filtering by name again hid valid hits (FF-42).
    return createListCollection({
      items: customerResults.map(c => ({ label: c.display_name, value: c.customer_id, type: c.customer_type })),
    })
  }, [customerResults])

  const selectedCustomer = customers.find(c => c.customer_id === form.customer_id)

  // The product's classified type (master product type) decides which fields apply.
  const typeInfo = productTypeInfo(form.product_type)
  const isFireProduct = !!typeInfo && "construction_class" in typeInfo.options

  const riskGroup = typeInfo?.risk_group ?? null

  // Coverage totals
  const covTotalSI      = localCoverages.filter(c => c.count_in_tsi).reduce((s, c) => s + c.sum_insured, 0)
  const covTotalPremium = localCoverages.reduce((s, c) => s + c.premium_amount, 0)

  const hasAutoFill = localCoverages.length > 0

  // Effective display values (formatted IDR strings)
  const displaySI      = hasAutoFill ? covTotalSI.toLocaleString("id-ID") : form.sum_insured
  const displayPremium = hasAutoFill ? covTotalPremium.toLocaleString("id-ID") : form.premium_amount

  // Cheap arithmetic, recomputed on every render (the React Compiler is not enabled).
  const basePremium = hasAutoFill ? covTotalPremium : rawIDR(form.premium_amount)
  const commissionAmount = Math.round(basePremium * (parseFloat(form.commission_rate) || 0) / 100)
  const commissionTaxAmount = Math.round(commissionAmount * (parseFloat(form.commission_tax_rate) || 0) / 100)
  const netCommissionAmount = commissionAmount - commissionTaxAmount
  // Estimate only (the API recalculates); whole rupiah, never below zero.
  const customerPremiumAmount = Math.max(0, Math.round(basePremium + rawIDR(form.materai_amount) + rawIDR(form.biaya_polis) - rawIDR(form.diskon)))

  const duration = useMemo(() => {
    if (!form.coverage_start || !form.coverage_end) return null
    const days = Math.round(
      (new Date(form.coverage_end).getTime() - new Date(form.coverage_start).getTime()) / 86_400_000
    )
    if (days <= 0) return null
    return days >= 360 ? `${Math.round(days / 365 * 10) / 10} tahun` : `${days} hari`
  }, [form.coverage_start, form.coverage_end])

  const covPreviewPremium = useMemo(() => {
    const s = rawIDR(covForm.sum_insured)
    const r = Number(covForm.rate_permille)
    return s > 0 && r > 0 ? Math.round(s * r / 1000) : null
  }, [covForm.sum_insured, covForm.rate_permille])

  // ── Field handlers ────────────────────────────────────────────────────────

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
  }

  const wilayah = useWilayahCascade(
    { risk_province: form.risk_province, risk_city: form.risk_city, risk_district: form.risk_district, risk_village: form.risk_village },
    (patch) => setForm(f => ({ ...f, ...patch })),
  )

  // A customer referred by a sub-agent defaults the policy to that sub-agent (still changeable).
  useEffect(() => {
    const token = getAccessToken()
    if (!form.customer_id || !token) return
    let cancelled = false
    getCustomerDetail(token, form.customer_id)
      .then(d => {
        if (cancelled || !d.referred_by_agent_id) return
        const agent = d.referred_by_agent_id
        setForm(f => f.customer_id === d.customer_id && !f.issuing_agent_id ? { ...f, issuing_agent_id: agent } : f)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [form.customer_id])

  function clearCustomer() {
    set("customer_id", "")
    setCustomerSearch("")
    setComboKey(k => k + 1)
  }

  function productTypeInfo(code: string): ApiProductTypeInfo | null {
    const type = masterProducts.find(p => p.product_code === code)?.product_type
    return (type && productTypes.find(t => t.product_type === type)) || null
  }

  function handleProductChange(code: string) {
    set("product_type", code)
    const info = productTypeInfo(code)
    const offersClass = !!info && "construction_class" in info.options
    if (!offersClass) set("construction_class", "")
    const match = masterProducts.find(p => p.product_code === code)
    if (match) {
      set("commission_rate", parseFloat(match.commission_rate).toString())
      if (match.default_tax_rate != null) {
        set("commission_tax_rate", String(match.default_tax_rate * 100))
      }
      setCommissionSource({ kind: "product", name: match.product_name })
    } else {
      setCommissionSource(null)
    }
  }

  function handleStartDate(value: string) {
    set("coverage_start", value)
    if (endDateAuto && value) {
      // One year minus a day, computed on the calendar date (no time-zone shift).
      set("coverage_end", addToISODate(value, { years: 1, days: -1 }))
    }
  }

  function handleEndDate(value: string) {
    set("coverage_end", value)
    setEndDateAuto(false)
  }

  function handlePolicyNumber(value: string) {
    set("policy_number", value)
    if (value.length >= 2) {
      const prefix = value.slice(0, 2)
      const match = masterProducts.find(p =>
        p.policy_prefixes?.split(",").map(s => s.trim()).includes(prefix)
      )
      setPrefixHint(match && match.product_code !== form.product_type ? match : null)
    } else {
      setPrefixHint(null)
    }
  }

  function applyPrefixHint() {
    if (!prefixHint) return
    set("product_type", prefixHint.product_code)
    set("commission_rate", parseFloat(prefixHint.commission_rate).toString())
    if (prefixHint.default_tax_rate != null) {
      set("commission_tax_rate", String(prefixHint.default_tax_rate * 100))
    }
    setCommissionSource({ kind: "product", name: prefixHint.product_name })
    setPrefixHint(null)
  }

  // ── Co-assurance handlers ─────────────────────────────────────────────────

  function openAddCa() {
    setEditingCa(null)
    setCaForm({ ...EMPTY_CA, _id: "" })
    setCaError(null)
    setCaDialog(true)
  }

  function openEditCa(ca: LocalCoassurance) {
    setEditingCa(ca)
    setCaForm({ ...ca })
    setCaError(null)
    setCaDialog(true)
  }

  function saveCa() {
    if (!caForm.co_insurer_name.trim() || !caForm.share_percent) {
      setCaError("Nama ko-insurer dan share % wajib diisi")
      return
    }
    const share = parseFloat(caForm.share_percent)
    if (!(share > 0 && share <= 100)) { setCaError("Share harus lebih dari 0% dan paling besar 100%"); return }
    const others = coassurances.filter(c => c._id !== editingCa?._id)
    if (sumPct([share, ...others.map(c => parseFloat(c.share_percent) || 0)]) > 100) { setCaError("Total share semua peserta tidak boleh lebih dari 100%"); return }
    if (caForm.is_leader && others.some(c => c.is_leader)) { setCaError("Hanya boleh satu leader"); return }
    if (editingCa) {
      setCoassurances(prev => prev.map(c => c._id === editingCa._id ? { ...caForm } : c))
    } else {
      setCoassurances(prev => [...prev, { ...caForm, _id: uid() }])
    }
    setCaDialog(false)
  }

  function deleteCa(id: string) {
    setCoassurances(prev => prev.filter(c => c._id !== id))
  }

  const caTotalPct = sumPct(coassurances.map(c => parseFloat(c.share_percent) || 0))

  // ── Coverage item handlers ────────────────────────────────────────────────

  function openAddCov() {
    setEditingCov(null)
    setCovForm(EMPTY_COV_FORM)
    setCovError(null)
    setCovDialogOpen(true)
  }

  function openEditCov(cov: LocalCoverage) {
    setEditingCov(cov)
    setCovForm({
      coverage_type:  cov.coverage_type,
      coverage_label: cov.coverage_label,
      sum_insured:    cov.sum_insured.toLocaleString("id-ID"),
      rate_permille:  String(cov.rate_permille),
      count_in_tsi:   cov.count_in_tsi,
    })
    setCovError(null)
    setCovDialogOpen(true)
  }

  function saveCov() {
    const si = rawIDR(covForm.sum_insured)
    const rp = Number(covForm.rate_permille)
    if (!covForm.coverage_type || !si || !rp) {
      setCovError("Kategori, UP, dan Rate wajib diisi")
      return
    }
    const premium = Math.round(si * rp / 1000)
    if (editingCov) {
      setLocalCoverages(prev => prev.map(c =>
        c._id === editingCov._id
          ? { ...c, coverage_type: covForm.coverage_type, coverage_label: covForm.coverage_label, sum_insured: si, rate_permille: rp, premium_amount: premium, count_in_tsi: covForm.count_in_tsi }
          : c
      ))
    } else {
      setLocalCoverages(prev => [...prev, {
        _id: uid(),
        coverage_type:  covForm.coverage_type,
        coverage_label: covForm.coverage_label,
        sum_insured:    si,
        rate_permille:  rp,
        premium_amount: premium,
        count_in_tsi:   covForm.count_in_tsi,
      }])
    }
    setCovDialogOpen(false)
  }

  function deleteCov(cov: LocalCoverage) {
    setLocalCoverages(prev => prev.filter(c => c._id !== cov._id))
    setDeletingCov(null)
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const token = getAccessToken()
    if (!token) { requireSession(); return }
    if (!form.customer_id || !form.insurer_id || !form.product_type) {
      setError("Nasabah, insurer, dan jenis produk wajib diisi"); return
    }
    if (!form.policy_number.trim()) {
      setError("Nomor polis wajib diisi"); return
    }
    // Must be one of the product codes offered in the dropdown (the agency's master
    // products, or the built-in fallback list) — not a hard-coded enum, since master
    // product codes are defined per agency.
    if (!productOptions.some(p => p.product_code === form.product_type)) {
      setError("Jenis produk tidak valid"); return
    }
    if (!form.coverage_start || !form.coverage_end) {
      setError("Tanggal coverage wajib diisi"); return
    }
    if (form.coverage_end <= form.coverage_start) {
      setError("Tanggal akhir coverage harus setelah tanggal mulai"); return
    }
    if (isFireProduct) {
      if (!form.risk_address.trim()) { setError("Alamat lokasi risiko wajib diisi"); return }
      const missing = ([
        [form.risk_province, "Provinsi"], [form.risk_city, "Kota/Kabupaten"],
        [form.risk_district, "Kecamatan"], [form.risk_village, "Kelurahan/Desa"],
      ] as const).find(([v]) => !v.trim())
      if (missing) { setError(`${missing[1]} lokasi risiko wajib diisi`); return }
    }
    if (form.risk_postal_code && !/^\d{5}$/.test(form.risk_postal_code)) {
      setError("Kode pos lokasi risiko harus 5 digit angka"); return
    }
    if (Boolean(form.risk_latitude) !== Boolean(form.risk_longitude)) {
      setError("Latitude dan longitude lokasi risiko harus diisi bersamaan"); return
    }

    if (isCoassurance && coassurances.length > 0) {
      const caProblem = validateCoassurance(coassurances.map(c => ({ share_pct: parseFloat(c.share_percent) || 0, is_leader: c.is_leader })))
      if (caProblem) { setError(caProblem); return }
    }
    // FF-03: a foreign-currency policy needs a valid rate; never fall back to IDR silently.
    const exchangeRate = form.currency !== "IDR" ? parseDecimalID(form.exchange_rate) : null
    if (form.currency !== "IDR" && exchangeRate === null) {
      setError("Kurs wajib diisi dengan angka yang benar, contoh 15.750 atau 15750,5"); return
    }
    // FF-28: the discount cannot exceed what is being charged.
    if (rawIDR(form.diskon) > basePremium + rawIDR(form.materai_amount) + rawIDR(form.biaya_polis)) {
      setError("Diskon tidak boleh lebih besar dari premi ditambah biaya"); return
    }

    // Members of a previously selected product (other roles) are dropped, like the fields of another group.
    const allowedRoles = riskGroup === "travel" ? ["traveller"] : riskGroup === "pa" ? ["insured", "beneficiary"] : []
    const members = riskMembers.filter(m => allowedRoles.includes(m.member_role))
    const riskProblem = riskGroup ? validateRisk(riskForm, members, riskGroup) : null
    if (riskProblem) { setError(riskProblem); return }

    setSubmitting(true)
    setError(null)

    // Coverage rows entered while creating a policy are part of the policy as issued, so they
    // go inline in POST /policies (one `policy_created` log, no per-item endorsement). The
    // server then derives sum_insured / premium_amount from them, so the scalars are omitted.
    const inlineCoverages = !isEndorsement && localCoverages.length > 0

    try {
      const taxRatePct = parseFloat(form.commission_tax_rate) || 0

      const payload: CreatePolicyPayload = {
        insurer_id:          form.insurer_id,
        customer_id:         form.customer_id,
        policy_number:       form.policy_number.trim(),
        product_type:        form.product_type as ApiProductType,
        coverage_start:      form.coverage_start,
        coverage_end:        form.coverage_end,
        ...(inlineCoverages
          ? {
              coverages: localCoverages.map(cov => ({
                coverage_type:  cov.coverage_type,
                coverage_label: cov.coverage_label || undefined,
                sum_insured:    cov.sum_insured,
                rate_permille:  cov.rate_permille,
                count_in_tsi:   cov.count_in_tsi,
              })),
            }
          : {
              sum_insured:    hasAutoFill ? covTotalSI      : rawIDR(form.sum_insured),
              premium_amount: hasAutoFill ? covTotalPremium : rawIDR(form.premium_amount),
            }),
        materai_amount:      rawIDR(form.materai_amount) || undefined,
        biaya_polis:         rawIDR(form.biaya_polis) || undefined,
        diskon:              rawIDR(form.diskon) || undefined,
        commission_rate:     form.commission_rate ? Number(form.commission_rate) : undefined,
        commission_tax_rate: taxRatePct > 0 ? taxRatePct / 100 : undefined,
        construction_class:  isFireProduct && form.construction_class
          ? form.construction_class as "I" | "II" | "III"
          : null,
        risk_address:        form.risk_address      || undefined,
        risk_village:        form.risk_village      || undefined,
        risk_district:       form.risk_district     || undefined,
        risk_city:           form.risk_city         || undefined,
        risk_province:       form.risk_province     || undefined,
        risk_postal_code:    form.risk_postal_code  || undefined,
        risk_latitude:       form.risk_latitude  ? Number(form.risk_latitude)  : undefined,
        risk_longitude:      form.risk_longitude ? Number(form.risk_longitude) : undefined,
        policy_year:         Number(form.policy_year) || 1,
        issuing_agent_id:    form.issuing_agent_id || undefined,
        // Fire policies have no separate object: the risk address identifies the insured property.
        object_insured:      (isFireProduct ? form.risk_address.trim() : form.object_insured) || undefined,
        insured_name:        form.insured_name    || undefined,
        coverage_notes:      form.coverage_notes  || undefined,
        notes:               form.notes           || undefined,
        ...(form.currency !== "IDR" && exchangeRate !== null ? {
          currency: form.currency, exchange_rate: exchangeRate,
          sum_insured_fc: form.sum_insured_fc ? Number(form.sum_insured_fc) : null, premium_fc: form.premium_fc ? Number(form.premium_fc) : null,
        } : {}),
        ...(form.covernote_number || form.covernote_expiry ? {
          covernote_number: form.covernote_number || null, covernote_date: form.covernote_date || null, covernote_expiry: form.covernote_expiry || null,
        } : {}),
        ...(form.renewal_lead_days ? { renewal_lead_days: Number(form.renewal_lead_days) } : {}),
        ...(!isEndorsement && draftTerms.length > 0
          ? {
              terms: draftTerms.map(t => {
                const covIdx = inlineCoverages && t.coverage_id ? localCoverages.findIndex(c => c._id === t.coverage_id) : -1
                return {
                  term_type:          t.term_type,
                  clause_code:        t.clause_code,
                  title:              t.title,
                  description:        t.description,
                  deductible_type:    t.deductible_type,
                  deductible_amount:  t.deductible_amount,
                  deductible_percent: t.deductible_percent,
                  ...(covIdx >= 0 ? { coverage_index: covIdx } : {}),
                }
              }),
            }
          : {}),
        ...(riskGroup && riskGroup !== "pa" ? { risk_details: riskFormToPayload(riskForm, riskGroup) } : {}),
        ...(members.length > 0 ? { members: membersToPayload(members) } : {}),
      }

      const { policy_id } = await createPolicy(token, payload)

      // Remember which policy came out of the quote. If this fails the policy still stands.
      if (quoteId) await linkQuotePolicy(token, quoteId, policy_id).catch(() => { /* the policy stands; the quote just stays unlinked */ })

      // The policy now exists. A failing co-assurance row must not surface as "Gagal membuat
      // polis" — resubmitting would try to create the policy a second time.
      let caFailed = 0
      if (isCoassurance && coassurances.length > 0) {
        for (const ca of coassurances) {
          try {
            await addCoassuranceParticipant(token, policy_id, {
              co_insurer_name:   ca.co_insurer_name,
              is_leader:         ca.is_leader,
              share_percent:     parseFloat(ca.share_percent) || 0,
              sum_insured_share: rawIDR(ca.sum_insured_share) || undefined,
              premium_share:     rawIDR(ca.premium_share) || undefined,
              commission_rate:   parseFloat(ca.commission_rate) || undefined,
            })
          } catch {
            caFailed++
          }
        }
      }

      if (caFailed > 0) {
        setError(`Polis berhasil dibuat, tetapi ${caFailed} peserta ko-asuransi gagal disimpan. Lengkapi di halaman detail polis — mengalihkan…`)
        setTimeout(() => router.push(`/agentra/policies/${encodeURIComponent(policy_id)}`), 3000)
        return
      }
      router.push(`/agentra/policies/${encodeURIComponent(policy_id)}`)
    } catch (err: unknown) {
      // The API reports a bad coverage item as `coverages[<index>]: <reason>` (0-based,
      // in the order sent), so point at the row number the user sees in the table.
      const message = errorMessage(err, "Gagal membuat polis")
      const covErr = /^coverages\[(\d+)\]:\s*(.*)$/.exec(message)
      setError(
        covErr
          ? `Item pertanggungan baris ${Number(covErr[1]) + 1}: ${covErr[2]}`
          : message,
      )
      setSubmitting(false)
    }
  }

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <Box bg="#F4F6F9" minH="100vh">

      <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "96px" }}>
        <Box display={{ base: "none", md: "block" }}>
          <TopBar title="Tambah Polis Baru" />
        </Box>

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

          {loadError && (
            <Box px="14px" py="10px" borderRadius="8px" bg="#FEF2F2" border="1px solid" borderColor="#FECACA" role="alert">
              <Text fontSize="14px" color="#DC2626">{loadError}</Text>
            </Box>
          )}

          <form onSubmit={submit}>
            <Flex flexDir="column" gap="16px">

              <Flex gap="16px" align="flex-start" flexWrap="wrap">

                {/* ── LEFT: Identitas ─────────────────────────────────── */}
                <Box flex="1" minW="340px">
                  <Flex flexDir="column" gap="16px">
                  <Section title="Identitas Polis">
                    <Flex flexDir="column" gap="16px">

                      {/* Customer — show combobox OR selected card */}
                      <FField label="Nasabah" required>
                        {form.customer_id ? (
                          <Flex
                            align="center" justify="space-between" gap="12px" px="16px" py="14px"
                            bg="#F0FDF4" border="1px solid" borderColor="#86EFAC" borderRadius="8px"
                          >
                            <Flex flexDir="column" gap="2px">
                              <Text fontSize="17px" fontWeight="semibold" color="#14532D">
                                {selectedCustomer?.display_name}
                              </Text>
                              <Text fontSize="15px" fontWeight="medium" color="#166534">
                                {selectedCustomer?.customer_type === "company" ? "Korporat" : "Individu"}
                              </Text>
                            </Flex>
                            <Button
                              size="sm" variant="outline" gap="6px" flexShrink={0}
                              bg="white" color="#DC2626" border="1px solid" borderColor="#DC2626"
                              fontSize="15px" fontWeight="semibold"
                              _hover={{ bg: "#FEE2E2", color: "#B91C1C", borderColor: "#B91C1C" }}
                              onClick={clearCustomer}
                            >
                              <LuX size={16} /> Ganti
                            </Button>
                          </Flex>
                        ) : (
                          <Combobox.Root
                            key={comboKey}
                            collection={customerCollection}
                            value={[]}
                            onValueChange={({ value }) => {
                              if (value[0]) set("customer_id", value[0])
                            }}
                            onInputValueChange={({ inputValue }) => setCustomerSearch(inputValue)}
                            openOnClick
                          >
                            <Combobox.Control
                              bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px"
                              px="10px" h="40px" display="flex" alignItems="center"
                            >
                              <Combobox.Input
                                placeholder="Ketik nama nasabah untuk mencari..."
                                fontSize="14px" color="#1C2833"
                                border="none" outline="none" bg="transparent" flex="1" h="100%"
                              />
                              <Combobox.IndicatorGroup>
                                <Combobox.Trigger color="#64748B" />
                              </Combobox.IndicatorGroup>
                            </Combobox.Control>
                            <Combobox.Positioner>
                              <Combobox.Content
                                bg="white" border="1px solid" borderColor="#E2E8F0"
                                borderRadius="8px" shadow="lg" maxH="220px" overflowY="auto" zIndex={20}
                                onScroll={(e: React.UIEvent<HTMLDivElement>) => {
                                  const el = e.currentTarget
                                  if (el.scrollHeight - el.scrollTop - el.clientHeight < 48) loadMoreCustomers()
                                }}
                              >
                                <Combobox.Empty px="12px" py="10px" fontSize="14px" color="#64748B">
                                  {customerLoading ? "Memuat…" : "Nasabah tidak ditemukan"}
                                </Combobox.Empty>
                                {customerCollection.items.map(item => (
                                  <Combobox.Item
                                    key={item.value} item={item}
                                    px="12px" py="9px" cursor="pointer"
                                    _hover={{ bg: "#F8FAFC" }} _highlighted={{ bg: "#EFF6FF" }}
                                  >
                                    <Flex align="center" justify="space-between" gap="8px">
                                      <Combobox.ItemText fontSize="14px" color="#1C2833">{item.label}</Combobox.ItemText>
                                      <Text
                                        fontSize="13px" fontWeight="medium" px="6px" py="1px" borderRadius="4px"
                                        bg={item.type === "company" ? "#F3E8FF" : "#E5EFF5"}
                                        color={item.type === "company" ? "#7E22CE" : "#006397"}
                                      >
                                        {item.type === "company" ? "Korporat" : "Individu"}
                                      </Text>
                                    </Flex>
                                    <Combobox.ItemIndicator color="#1D4ED8" />
                                  </Combobox.Item>
                                ))}
                                {customerLoading && customerCollection.items.length > 0 && (
                                  <Flex justify="center" py="8px"><Spinner size="sm" color="#64748B" /></Flex>
                                )}
                              </Combobox.Content>
                            </Combobox.Positioner>
                          </Combobox.Root>
                        )}
                      </FField>

                      <FField label="Sub-Agen" hint="Opsional — terisi otomatis dari sub-agen yang merujuk nasabah ini">
                        <SubAgentSelect value={form.issuing_agent_id} onChange={(v) => set("issuing_agent_id", v)} />
                      </FField>

                      <FField label="Perusahaan Asuransi" required>
                        <SearchSelect
                          value={form.insurer_id}
                          onChange={v => set("insurer_id", v)}
                          placeholder="Pilih insurer"
                          options={insurers.map(i => ({ value: i.insurer_id, label: i.name }))}
                          clearable
                        />
                      </FField>

                      <FField label="Nomor Polis" required>
                        <Input
                          {...INPUT}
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
                          <FField label="Jenis Produk" required>
                            <SearchSelect
                              value={form.product_type}
                              onChange={handleProductChange}
                              placeholder="Pilih produk"
                              options={productOptions.map(p => ({ value: p.product_code, label: p.product_name }))}
                              clearable
                            />
                          </FField>
                        </Box>
                        <Box w="72px" flexShrink={0}>
                          <FField label="Tahun">
                            <Input
                              {...INPUT} w="100%" type="number" min={1} max={10}
                              value={form.policy_year}
                              onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("policy_year", e.target.value)}
                            />
                          </FField>
                        </Box>
                      </Flex>

                      {isFireProduct && (
                        <FField label="Kelas Konstruksi Bangunan" hint="Wajib untuk produk kebakaran">
                          <SearchSelect
                            value={form.construction_class}
                            onChange={v => set("construction_class", v)}
                            placeholder="Pilih kelas konstruksi"
                            options={(typeInfo?.options.construction_class ?? []).map(value => ({ value, label: typeInfo?.option_labels?.construction_class?.[value] ?? value }))}
                            clearable
                          />
                        </FField>
                      )}

                      {!isFireProduct && (
                        <FField label="Objek Pertanggungan">
                          <Input
                            {...INPUT}
                            placeholder="Mis: Honda Civic 2020 B 1234 ABC"
                            value={form.object_insured}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("object_insured", e.target.value)}
                          />
                        </FField>
                      )}

                      <FField label="Nama Tertanggung" hint="Opsional — kosongkan untuk memakai nama nasabah">
                        <Input
                          {...INPUT}
                          placeholder="Kosongkan untuk memakai nama nasabah"
                          value={form.insured_name}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("insured_name", e.target.value)}
                        />
                      </FField>

                    </Flex>
                  </Section>

                  {riskGroup && (
                    <Section title={RISK_GROUP_LABELS[riskGroup]}>
                      <RiskDetailsFields
                        group={riskGroup}
                        form={riskForm} onChange={(p) => setRiskForm(f => ({ ...f, ...p }))}
                        members={riskMembers} onMembersChange={setRiskMembers}
                        coverage={{ start: form.coverage_start, end: form.coverage_end }}
                      />
                    </Section>
                  )}

                  {isFireProduct && (
                    <Section title="Lokasi Risiko">
                      <Flex flexDir="column" gap="16px">
                        <FField label="Alamat Lokasi Risiko" hint="Alamat properti yang dipertanggungkan" required>
                          <Input
                            {...INPUT}
                            placeholder="Contoh: Jl. Industri No. 5, RT 003/RW 002"
                            value={form.risk_address}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_address", e.target.value)}
                          />
                        </FField>
                        <Flex gap="12px">
                          <Box flex="1">
                            <FField
                              label="Provinsi" required
                              hint={wilayah.provinceManual ? "Wilayah belum tersedia — ketik manual" : undefined}
                            >
                              {wilayah.provinceManual ? (
                                <Input
                                  {...INPUT}
                                  aria-label="Provinsi"
                                  value={form.risk_province}
                                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_province", e.target.value)}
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
                            </FField>
                          </Box>
                          <Box flex="1">
                            <FField
                              label="Kota/Kabupaten" required
                              hint={wilayah.cityManual && !wilayah.provinceManual ? "Wilayah belum tersedia — ketik manual" : undefined}
                            >
                              {wilayah.cityManual ? (
                                <Input
                                  {...INPUT}
                                  value={form.risk_city}
                                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_city", e.target.value)}
                                />
                              ) : (
                                <SearchSelect
                                  disabled={!wilayah.provinceCode || wilayah.cityLoading}
                                  loading={wilayah.cityLoading}
                                  value={wilayah.cityCode}
                                  onChange={wilayah.selectCity}
                                  placeholder={!wilayah.provinceCode ? "Pilih provinsi dahulu" : wilayah.cityLoading ? "Memuat…" : "Pilih kota/kabupaten"}
                                  options={wilayah.cities.map(c => ({ value: c.city_code, label: c.city_name }))}
                                  clearable
                                />
                              )}
                            </FField>
                          </Box>
                        </Flex>
                        <Flex gap="12px">
                          <Box flex="1">
                            <FField
                              label="Kecamatan" required
                              hint={wilayah.districtManual && !wilayah.cityManual ? "Wilayah belum tersedia — ketik manual" : undefined}
                            >
                              {wilayah.districtManual ? (
                                <Input
                                  {...INPUT}
                                  value={form.risk_district}
                                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_district", e.target.value)}
                                />
                              ) : (
                                <SearchSelect
                                  disabled={!wilayah.cityCode || wilayah.districtLoading}
                                  loading={wilayah.districtLoading}
                                  value={wilayah.districtCode}
                                  onChange={wilayah.selectDistrict}
                                  placeholder={!wilayah.cityCode ? "Pilih kota dahulu" : wilayah.districtLoading ? "Memuat…" : "Pilih kecamatan"}
                                  options={wilayah.districts.map(d => ({ value: d.district_code, label: d.district_name }))}
                                  clearable
                                />
                              )}
                            </FField>
                          </Box>
                          <Box flex="1">
                            <FField
                              label="Kelurahan/Desa" required
                              hint={wilayah.villageManual && !wilayah.districtManual ? "Wilayah belum tersedia — ketik manual" : undefined}
                            >
                              {wilayah.villageManual ? (
                                <Input
                                  {...INPUT}
                                  value={form.risk_village}
                                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_village", e.target.value)}
                                />
                              ) : (
                                <SearchSelect
                                  disabled={!wilayah.districtCode || wilayah.villageLoading}
                                  loading={wilayah.villageLoading}
                                  value={wilayah.villageCode}
                                  onChange={wilayah.selectVillage}
                                  placeholder={!wilayah.districtCode ? "Pilih kecamatan dahulu" : wilayah.villageLoading ? "Memuat…" : "Pilih kelurahan/desa"}
                                  options={wilayah.villages.map(v => ({ value: v.village_code, label: v.village_name }))}
                                  clearable
                                />
                              )}
                            </FField>
                          </Box>
                        </Flex>
                        <Flex gap="12px" flexWrap="wrap">
                          <Box w="120px">
                            <FField label="Kode Pos">
                              <Input
                                {...INPUT}
                                inputMode="numeric" maxLength={5} placeholder="17530"
                                value={form.risk_postal_code}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                                  set("risk_postal_code", e.target.value.replace(/\D/g, "").slice(0, 5))
                                }
                              />
                            </FField>
                          </Box>
                          <Box flex="1" minW="140px">
                            <FField label="Latitude" hint="Opsional — isi bersama longitude">
                              <Input
                                {...INPUT}
                                type="number" step="any" placeholder="-6.481"
                                value={form.risk_latitude}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_latitude", e.target.value)}
                              />
                            </FField>
                          </Box>
                          <Box flex="1" minW="140px">
                            <FField label="Longitude" hint="Opsional — isi bersama latitude">
                              <Input
                                {...INPUT}
                                type="number" step="any" placeholder="106.854"
                                value={form.risk_longitude}
                                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_longitude", e.target.value)}
                              />
                            </FField>
                          </Box>
                        </Flex>
                      </Flex>
                    </Section>
                  )}
                </Flex>
                </Box>

                {/* ── RIGHT: Periode + Finansial + Coverage + Notes ─── */}
                <Flex flexDir="column" gap="16px" flex="1" minW="320px">

                  {/* Periode */}
                  <Section title="Periode Pertanggungan">
                    <Flex gap="12px" align="center" flexWrap="wrap">
                      <FField label="Mulai" required>
                        <Input
                          {...INPUT} w="160px" type="date"
                          value={form.coverage_start}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => handleStartDate(e.target.value)}
                          required
                        />
                      </FField>
                      <Text color="#64748B" fontSize="15px">→</Text>
                      <FField
                        label="Selesai" required
                        
                      >
                        <Input
                          {...INPUT} w="160px" type="date"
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
                        <FField label="Diskon (IDR)">
                          <Input
                            {...INPUT_LG} w="100%"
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
                            Rp {customerPremiumAmount.toLocaleString("id-ID")}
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
                                <Text fontSize="14px" fontWeight="semibold" color="#16A34A">{fmt(commissionAmount)}</Text>
                              </Flex>
                              {commissionTaxAmount > 0 && (
                                <Flex justify="space-between" align="center" mb="2px">
                                  <Text fontSize="13px" color="#64748B">PPh ({form.commission_tax_rate}%)</Text>
                                  <Text fontSize="13px" color="#DC2626">−{fmt(commissionTaxAmount)}</Text>
                                </Flex>
                              )}
                              <Box borderTop="1px solid" borderColor="#BBF7D0" pt="4px" mt="4px">
                                <Flex justify="space-between" align="center">
                                  <Text fontSize="13px" color="#15803D" fontWeight="semibold">Net</Text>
                                  <Text fontSize="15px" fontWeight="bold" color="#15803D">{fmt(netCommissionAmount)}</Text>
                                </Flex>
                              </Box>
                            </Box>
                          )}
                        </Grid>
                      </Box>

                    </Flex>
                  </Section>

                  {/* Coverage items (hidden when endorsement) */}
                  {!isEndorsement && (
                    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
                      <Flex
                        px="20px" py="14px" justify="space-between" align="center"
                        borderBottom="1px solid" borderColor="#E2E8F0"
                      >
                        <Box borderLeft="3px solid #0D1B3E" pl="10px">
                          <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">Item Coverage</Text>
                        </Box>
                        <Button
                          size="sm" bg="#0D1B3E" color="white" fontSize="13px" gap="4px"
                          borderRadius="6px" _hover={{ bg: "#1A2F5C" }} onClick={openAddCov}
                        >
                          <LuPlus size={12} /> Tambah Item
                        </Button>
                      </Flex>

                      {localCoverages.length === 0 ? (
                        <Flex px="16px" py="24px" align="center" justify="center">
                          <Text color="#64748B" fontSize="14px">
                            Belum ada item. Klik &quot;+ Tambah Item&quot; untuk mulai.
                          </Text>
                        </Flex>
                      ) : (
                        <>
                          {localCoverages.map((cov, idx) => (
                            <Flex
                              key={cov._id} flexDir="column" gap="6px"
                              px="16px" py="12px"
                              borderBottom="1px solid" borderColor="#F1F5F9"
                              bg={idx % 2 === 0 ? "white" : "#FAFBFC"}
                            >
                              {/* Top row: name + action buttons */}
                              <Flex align="center" justify="space-between" gap="8px">
                                <Flex align="center" gap="6px" minW="0">
                                  <Text color="#1C2833" fontSize="14px" fontWeight="medium">
                                    {COVERAGE_TYPE_LABELS[cov.coverage_type]}
                                  </Text>
                                  {cov.coverage_label && (
                                    <Text color="#64748B" fontSize="13px" truncate>— {cov.coverage_label}</Text>
                                  )}
                                </Flex>
                                <Flex gap="4px" flexShrink={0}>
                                  <IconButton
                                    size="xs" variant="ghost" aria-label="Ubah"
                                    color="#64748B" _hover={{ bg: "#EFF6FF", color: "#1D4ED8" }}
                                    onClick={() => openEditCov(cov)}
                                  >
                                    <LuPencil size={12} />
                                  </IconButton>
                                  <IconButton
                                    size="xs" variant="ghost" aria-label="Hapus"
                                    color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }}
                                    onClick={() => setDeletingCov(cov)}
                                  >
                                    <LuTrash2 size={12} />
                                  </IconButton>
                                </Flex>
                              </Flex>
                              {/* Bottom row: financial details */}
                              <Flex gap="16px" flexWrap="wrap">
                                <Text color="#64748B" fontSize="13px">
                                  UP: <Text as="span" color="#1C2833" fontWeight="medium">
                                    Rp {cov.sum_insured.toLocaleString("id-ID")}
                                  </Text>
                                </Text>
                                <Text color="#64748B" fontSize="13px">
                                  Rate: <Text as="span" color="#1C2833" fontWeight="medium">{cov.rate_permille}‰</Text>
                                </Text>
                                {!cov.count_in_tsi && (
                                  <Text
                                    fontSize="13px" fontWeight="semibold" color="#92400E"
                                    bg="#FEF3C7" px="6px" py="2px" borderRadius="4px"
                                  >
                                    UP tidak dihitung
                                  </Text>
                                )}
                                <Text color="#64748B" fontSize="13px">
                                  Premi: <Text as="span" color="#0D1B3E" fontWeight="semibold">
                                    Rp {cov.premium_amount.toLocaleString("id-ID")}
                                  </Text>
                                </Text>
                              </Flex>
                            </Flex>
                          ))}

                          {/* Total row */}
                          <Flex px="16px" py="10px" justify="space-between" align="center" bg="#F1F5F9">
                            <Text color="#64748B" fontSize="13px" fontWeight="semibold">
                              Total UP: Rp {covTotalSI.toLocaleString("id-ID")}
                            </Text>
                            <Text color="#0D1B3E" fontSize="14px" fontWeight="bold">
                              Total Premi: Rp {covTotalPremium.toLocaleString("id-ID")}
                            </Text>
                          </Flex>
                        </>
                      )}
                    </Box>
                  )}

                  {/* Risiko sendiri, klausula, perluasan jaminan (hidden when endorsement) */}
                  {!isEndorsement && (
                    <DraftTermsEditor
                      terms={draftTerms}
                      onChange={setDraftTerms}
                      coverages={localCoverages.map(c => ({ coverage_id: c._id, coverage_type: c.coverage_type, coverage_label: c.coverage_label || null }))}
                    />
                  )}

                  {/* Co-assurance */}
                  <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
                    <Flex
                      px="20px" py="14px" justify="space-between" align="center"
                      borderBottom={isCoassurance ? "1px solid" : undefined}
                      borderColor="#E2E8F0"
                    >
                      <Flex flexDir="column" gap="2px">
                        <Box borderLeft="3px solid #0D1B3E" pl="10px">
                          <Text color="#0D1B3E" fontSize="15px" fontWeight="semibold">Ko-Asuransi</Text>
                        </Box>
                        <Text fontSize="13px" color="#64748B" pl="13px">Aktifkan jika ada ko-penanggung pada polis ini</Text>
                      </Flex>
                      <Switch.Root
                        checked={isCoassurance}
                        onCheckedChange={(e) => { setIsCoassurance(e.checked); if (!e.checked) setCoassurances([]) }}
                        colorPalette="blue" size="sm"
                      >
                        <Switch.HiddenInput />
                        <Switch.Control />
                      </Switch.Root>
                    </Flex>

                    {isCoassurance && (
                      <Box px="20px" pb="16px">
                        <Flex justify="space-between" align="center" py="12px">
                          <Flex gap="8px" align="center">
                            {coassurances.length > 0 && (
                              <Box
                                px="8px" py="2px" borderRadius="full" fontSize="13px" fontWeight="semibold"
                                bg={Math.abs(caTotalPct - 100) < 0.01 ? "#DCFCE7" : "#FEF3C7"}
                                color={Math.abs(caTotalPct - 100) < 0.01 ? "#16A34A" : "#D97706"}
                              >
                                Total: {caTotalPct.toFixed(1)}%
                                {Math.abs(caTotalPct - 100) < 0.01 ? " ✓" : " (harus 100%)"}
                              </Box>
                            )}
                          </Flex>
                          <Button
                            size="sm" bg="#0D1B3E" color="white" fontSize="13px" gap="4px"
                            borderRadius="6px" _hover={{ bg: "#1A2F5C" }} onClick={openAddCa}
                          >
                            <LuPlus size={12} /> Tambah Ko-Asuransi
                          </Button>
                        </Flex>

                        {coassurances.length > 0 && (
                          <Box borderRadius="8px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
                            <Table.Root size="sm">
                              <Table.Header>
                                <Table.Row bg="#F8FAFC">
                                  {["NAMA", "LEADER", "SHARE %", "AKSI"].map(h => (
                                    <Table.ColumnHeader key={h} px="10px" py="8px" fontSize="13px" color="#64748B" fontWeight="bold" letterSpacing="0.05em">{h}</Table.ColumnHeader>
                                  ))}
                                </Table.Row>
                              </Table.Header>
                              <Table.Body>
                                {coassurances.map(ca => (
                                  <Table.Row key={ca._id} borderBottom="1px solid" borderColor="#F1F5F9">
                                    <Table.Cell px="10px" py="8px">
                                      <Text fontSize="13px" color="#1C2833" fontWeight="medium">{ca.co_insurer_name}</Text>
                                    </Table.Cell>
                                    <Table.Cell px="10px" py="8px">
                                      {ca.is_leader && (
                                        <Box px="6px" py="1px" borderRadius="4px" bg="#DBEAFE" fontSize="13px" fontWeight="bold" color="#1D4ED8" display="inline-block">
                                          Leader
                                        </Box>
                                      )}
                                    </Table.Cell>
                                    <Table.Cell px="10px" py="8px">
                                      <Text fontSize="13px" color="#1C2833">{ca.share_percent}%</Text>
                                    </Table.Cell>
                                    <Table.Cell px="10px" py="8px">
                                      <Flex gap="4px">
                                        <IconButton size="xs" variant="ghost" color="#64748B" _hover={{ bg: "#EFF6FF", color: "#1D4ED8" }} aria-label="Ubah" onClick={() => openEditCa(ca)}>
                                          <LuPencil size={11} />
                                        </IconButton>
                                        <IconButton size="xs" variant="ghost" color="#64748B" _hover={{ bg: "#FEF2F2", color: "#DC2626" }} aria-label="Hapus" onClick={() => deleteCa(ca._id)}>
                                          <LuTrash2 size={11} />
                                        </IconButton>
                                      </Flex>
                                    </Table.Cell>
                                  </Table.Row>
                                ))}
                              </Table.Body>
                            </Table.Root>
                          </Box>
                        )}

                        {coassurances.length === 0 && (
                          <Flex py="16px" align="center" justify="center">
                            <Text color="#64748B" fontSize="13px">Belum ada ko-insurer. Klik &quot;Tambah Ko-Asuransi&quot;.</Text>
                          </Flex>
                        )}
                      </Box>
                    )}
                  </Box>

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
                            <FField label={`Kurs 1 ${form.currency} (Rp)`} hint="Nilai rupiah di atas memakai kurs ini">
                              <Input bg="white" border="1px solid" borderColor="#E2E8F0" borderRadius="8px" fontSize="14px" inputMode="decimal"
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

                </Flex>

              </Flex>

              {error && (
                <Box px="14px" py="10px" borderRadius="8px" bg="#FEF2F2" border="1px solid" borderColor="#FECACA" role="alert">
                  <Text fontSize="14px" color="#DC2626">{error}</Text>
                </Box>
              )}

              <Flex gap="12px" justify="flex-end" pb="16px">
                <Button
                  variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="14px"
                  onClick={() => router.back()} type="button"
                >
                  Batal
                </Button>
                <Button
                  type="submit" bg="#0D1B3E" color="white" fontSize="14px" fontWeight="semibold"
                  loading={submitting} _hover={{ bg: "#1A2F5C" }}
                >
                  Simpan Polis
                </Button>
              </Flex>

            </Flex>
          </form>

        </Flex>
      </Box>

      {/* ── Add/Edit coverage dialog ────────────────────────────────────────── */}
      <Dialog.Root
        open={covDialogOpen}
        onOpenChange={({ open }) => { if (!open) { setCovDialogOpen(false); setCovError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.45)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="16px" maxW="420px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">
                {editingCov ? "Ubah Item Pertanggungan" : "Tambah Item Pertanggungan"}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="14px">

                <FField label="Kategori" required>
                  <SearchSelect
                    value={covForm.coverage_type}
                    onChange={v => setCovForm(f => ({ ...f, coverage_type: v as ApiCoverageType }))}
                    options={(Object.entries(COVERAGE_TYPE_LABELS) as [ApiCoverageType, string][]).map(([value, label]) => ({ value, label }))}
                  />
                </FField>

                <FField label="Label (Opsional)">
                  <Input
                    {...INPUT}
                    placeholder="Contoh: Stok 1, Bangunan Utama"
                    value={covForm.coverage_label}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setCovForm(f => ({ ...f, coverage_label: e.target.value }))
                    }
                  />
                </FField>

                <FField label="Uang Pertanggungan (IDR)" required>
                  <Input
                    {...INPUT} h="44px" fontSize="15px"
                    inputMode="numeric"
                    placeholder="0"
                    value={covForm.sum_insured}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setCovForm(f => ({ ...f, sum_insured: toIDR(e.target.value) }))
                    }
                  />
                </FField>

                <FField label="Rate (‰)" required>
                  <Input
                    {...INPUT}
                    type="number" min={0} step="0.0001" placeholder="2.28"
                    value={covForm.rate_permille}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setCovForm(f => ({ ...f, rate_permille: e.target.value }))
                    }
                  />
                  {covPreviewPremium !== null && (
                    <Flex
                      mt="4px" px="12px" py="6px" borderRadius="8px"
                      bg="#EFF6FF" align="center" justify="space-between"
                    >
                      <Text fontSize="13px" color="#64748B">Preview Premi</Text>
                      <Text fontSize="14px" fontWeight="bold" color="#1D4ED8">
                        Rp {covPreviewPremium.toLocaleString("id-ID")}
                      </Text>
                    </Flex>
                  )}
                </FField>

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

                {covError && <Text fontSize="13px" color="#DC2626">{covError}</Text>}

              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Dialog.ActionTrigger asChild>
                <Button flex="1" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px">Batal</Button>
              </Dialog.ActionTrigger>
              <Button flex="1" bg="#0D1B3E" color="white" fontSize="15px" onClick={saveCov}>
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Delete coverage confirm ─────────────────────────────────────────── */}
      <Dialog.Root
        open={deletingCov !== null}
        onOpenChange={({ open }) => { if (!open) setDeletingCov(null) }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.45)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="16px" maxW="380px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Hapus Item Coverage</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Text color="#64748B" fontSize="15px" lineHeight="1.6">
                Hapus{" "}
                <Text as="strong" color="#1C2833">
                  {deletingCov
                    ? COVERAGE_TYPE_LABELS[deletingCov.coverage_type] +
                      (deletingCov.coverage_label ? ` – ${deletingCov.coverage_label}` : "")
                    : ""}
                </Text>?
              </Text>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Dialog.ActionTrigger asChild>
                <Button flex="1" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px">Batal</Button>
              </Dialog.ActionTrigger>
              <Button flex="1" bg="#DC2626" color="white" fontSize="15px"
                onClick={() => deletingCov && deleteCov(deletingCov)}>
                Ya, Hapus
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

      {/* ── Co-assurance add/edit dialog ───────────────────────────────────── */}
      <Dialog.Root
        open={caDialog}
        onOpenChange={({ open }) => { if (!open) { setCaDialog(false); setCaError(null) } }}
      >
        <Dialog.Backdrop bg="rgba(0,0,0,0.45)" />
        <Dialog.Positioner>
          <Dialog.Content bg="white" borderRadius="16px" maxW="440px" w="90vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0">
              <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">
                {editingCa ? "Ubah Ko-Asuransi" : "Tambah Ko-Asuransi"}
              </Dialog.Title>
            </Dialog.Header>
            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="14px">

                <FField label="Nama Perusahaan Asuransi" required>
                  <Input
                    {...INPUT}
                    placeholder="PT Asuransi Wahana Tata"
                    value={caForm.co_insurer_name}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setCaForm(f => ({ ...f, co_insurer_name: e.target.value }))
                    }
                  />
                </FField>

                <Flex gap="12px">
                  <FField label="Share (%)" required>
                    <Input
                      {...INPUT}
                      type="number" min={0} max={100} step="0.01" placeholder="60"
                      value={caForm.share_percent}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaForm(f => ({ ...f, share_percent: e.target.value }))
                      }
                    />
                  </FField>
                  <FField label="Rate Komisi (%)">
                    <Input
                      {...INPUT}
                      type="number" min={0} max={100} step="0.01" placeholder="15"
                      value={caForm.commission_rate}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaForm(f => ({ ...f, commission_rate: e.target.value }))
                      }
                    />
                  </FField>
                </Flex>

                <Flex gap="12px">
                  <FField label="UP Share (IDR)">
                    <Input
                      {...INPUT}
                      inputMode="numeric" placeholder="300.000.000"
                      value={caForm.sum_insured_share}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaForm(f => ({ ...f, sum_insured_share: toIDR(e.target.value) }))
                      }
                    />
                  </FField>
                  <FField label="Premi Share (IDR)">
                    <Input
                      {...INPUT}
                      inputMode="numeric" placeholder="3.000.000"
                      value={caForm.premium_share}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                        setCaForm(f => ({ ...f, premium_share: toIDR(e.target.value) }))
                      }
                    />
                  </FField>
                </Flex>

                <Flex align="center" gap="10px" px="14px" py="10px" bg="#F8FAFC" borderRadius="8px" border="1px solid" borderColor="#E2E8F0">
                  <Switch.Root
                    checked={caForm.is_leader}
                    onCheckedChange={(e) => setCaForm(f => ({ ...f, is_leader: e.checked }))}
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

                {caError && <Text fontSize="13px" color="#DC2626">{caError}</Text>}

              </Flex>
            </Dialog.Body>
            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
              <Dialog.ActionTrigger asChild>
                <Button flex="1" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="15px">Batal</Button>
              </Dialog.ActionTrigger>
              <Button flex="1" bg="#0D1B3E" color="white" fontSize="15px" onClick={saveCa}>
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Dialog.Root>

    </Box>
  )
}

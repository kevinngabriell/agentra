"use client"

import { useRouter } from "next/navigation"
import {
  createPolicy,
  addCoassuranceParticipant,
  type CreatePolicyPayload,
  type ApiCoverageType,
  type ApiProductType,
} from "@/lib/api/policies"
import { getCustomerDetail } from "@/lib/api/customers"
import { errorInfo } from "@/lib/api/client"
import type { FormError } from "@/components/ui/form-dialog"
import { addToISODate, parseDecimalID } from "@/lib/format"
import { validateCoassurance } from "@/lib/coassurance"
import { getInsurers, type ApiInsurer } from "@/lib/api/insurers"
import { getMasterProducts, getProductTypes, type ApiMasterProduct, type ApiProductTypeInfo } from "@/lib/api/master-products"
import { useWilayahCascade } from "@/lib/hooks/useWilayahCascade"
import { getQuote, linkQuotePolicy } from "@/lib/api/quotes"
import { type DraftTerm } from "@/components/policy-terms"
import { EMPTY_RISK_FORM, PA_SEATS_REQUIRED, membersToPayload, riskFormToPayload, validateRisk, type MemberForm, type RiskForm } from "@/components/risk-details"
import { useState, useEffect, useMemo } from "react"
import { fmtNumberID } from "@/lib/format"
import { uid, toIDR, rawIDR, LocalCoverage, LocalCoassurance, FALLBACK_PRODUCTS, EMPTY } from "./shared"

/**
 * The row a product code resolves to for an insurer: the insurer's own product first, then the legacy
 * (insurer_id null) row, then any row with that code. Commission and tax rate come from this row.
 */
function pickProduct(list: ApiMasterProduct[], code: string, insurerId: string): ApiMasterProduct | undefined {
  return list.find(p => p.product_code === code && p.insurer_id === insurerId)
    ?? list.find(p => p.product_code === code && p.insurer_id == null)
    ?? list.find(p => p.product_code === code)
}

/** Whether the product dropdown of an insurer offers this row: its own products, plus legacy ones. No insurer = all. */
function offeredFor(p: ApiMasterProduct, insurerId: string): boolean {
  return !insurerId || p.insurer_id === insurerId || p.insurer_id == null
}

/** State, prefill, derived figures and submit of the "Tambah Polis Baru" form. */
export function usePolicyForm() {
  const router = useRouter()

  const [form, setForm]                     = useState(EMPTY)
  const [insurers, setInsurers]             = useState<ApiInsurer[]>([])
  const [masterProducts, setMasterProducts] = useState<ApiMasterProduct[]>([])
  const [productTypes, setProductTypes]     = useState<ApiProductTypeInfo[]>([])

  const [commissionSource, setCommissionSource] = useState<
    { kind: "product"; name: string } | { kind: "manual" } | null
  >(null)
  const [prefixHint, setPrefixHint]   = useState<ApiMasterProduct | null>(null)
  const [endDateAuto, setEndDateAuto] = useState(true)

  // Co-assurance state
  const [isCoassurance, setIsCoassurance]   = useState(false)
  const [coassurances, setCoassurances]     = useState<LocalCoassurance[]>([])
  // Product-specific risk details (vehicle, shipment, travellers, insured people, property).
  const [riskForm, setRiskForm]       = useState<RiskForm>(EMPTY_RISK_FORM)
  const [riskMembers, setRiskMembers] = useState<MemberForm[]>([])

  const [localCoverages, setLocalCoverages] = useState<LocalCoverage[]>([])
  const [draftTerms, setDraftTerms]         = useState<DraftTerm[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError]           = useState<FormError | null>(null)
  // Client-side validation messages, shown under the offending field (not in the error box).
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({})
  const [loadError, setLoadError]   = useState<FormError | null>(null)
  // Set when this policy is being issued from an accepted quote ("Buat polis" on the quote page).
  const [quoteId, setQuoteId]       = useState<string | null>(null)

  // ── Data load ────────────────────────────────────────────────────────────

  useEffect(() => {
    let cancelled = false
    // "Tambah polis" on the customer list links here with ?customer_id=… to preselect the customer.
    const query = new URLSearchParams(window.location.search)
    const preselectId = query.get("customer_id")
    const fromQuoteId = query.get("quote_id")
    // Product types drive the risk form and construction class.
    getProductTypes().then(t => { if (!cancelled) setProductTypes(t) })
      .catch(() => { if (!cancelled) setLoadError({ message: "Jenis produk belum bisa dimuat, sehingga kolom khusus produk (mis. kelas konstruksi) tidak tampil. Muat ulang halaman." }) })
    Promise.all([
      getInsurers(true),
      getMasterProducts(),
    ]).then(async ([i, mp]) => {
      if (cancelled) return
      setInsurers(i)
      const activeProducts = mp.filter(p => Boolean(p.is_active))
      setMasterProducts(activeProducts)
      if (fromQuoteId) {
        // Prefill from the insurer offer the customer accepted. A failure just leaves the form empty.
        try {
          const quote = await getQuote(fromQuoteId)
          const option = quote.options.find(o => o.option_id === quote.accepted_option_id)
          if (cancelled) return
          if (quote.status === "accepted" && option && !quote.policy_id) {
            const product = pickProduct(activeProducts, quote.product_type, option.insurer_id)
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
        // Only select an id that exists; CustomerField loads the name for its card.
        try { await getCustomerDetail(preselectId) } catch { return }
        if (!cancelled) setForm(f => f.customer_id ? f : { ...f, customer_id: preselectId })
      }
    }).catch((err: unknown) => {
      if (!cancelled) setLoadError(errorInfo(err, "Gagal memuat data insurer atau produk. Muat ulang halaman."))
    })
    return () => { cancelled = true }
  }, [router])

  // ── Derived ──────────────────────────────────────────────────────────────

  // A product belongs to one insurer. The dropdown shows the selected insurer's products, plus legacy products (insurer_id null)
  // whose code that insurer does not offer itself. With no insurer selected every active product is listed.
  // Master products can contain the same product twice (same code or same name); the dropdown lists each once.
  const insurerId = form.insurer_id
  const productOptions = useMemo(() => {
    if (masterProducts.length === 0) return FALLBACK_PRODUCTS
    const ownCodes = new Set(masterProducts.filter(p => insurerId && p.insurer_id === insurerId).map(p => p.product_code))
    const seen = new Set<string>()
    return masterProducts.filter(p => {
      if (!offeredFor(p, insurerId)) return false
      if (p.insurer_id == null && ownCodes.has(p.product_code)) return false
      const key = p.product_name.trim().toLowerCase()
      if (seen.has(key) || seen.has(p.product_code)) return false
      seen.add(key); seen.add(p.product_code)
      return true
    })
  }, [masterProducts, insurerId])

  // The product's classified type (master product type) decides which fields apply.
  const typeInfo = productTypeInfo(form.product_type)
  const isFireProduct = !!typeInfo && "construction_class" in typeInfo.options

  const riskGroup = typeInfo?.risk_group ?? null

  // Coverage totals
  const covTotalSI      = localCoverages.filter(c => c.count_in_tsi).reduce((s, c) => s + c.sum_insured, 0)
  const covTotalPremium = localCoverages.reduce((s, c) => s + c.premium_amount, 0)

  const hasAutoFill = localCoverages.length > 0

  // Effective display values (formatted IDR strings)
  const displaySI      = hasAutoFill ? fmtNumberID(covTotalSI) : form.sum_insured
  const displayPremium = hasAutoFill ? fmtNumberID(covTotalPremium) : form.premium_amount

  // Cheap arithmetic, recomputed on every render (the React Compiler is not enabled).
  const basePremium = hasAutoFill ? covTotalPremium : rawIDR(form.premium_amount)
  const commissionAmount = Math.round(basePremium * (parseFloat(form.commission_rate) || 0) / 100)
  const commissionTaxAmount = Math.round(commissionAmount * (parseFloat(form.commission_tax_rate) || 0) / 100)
  const netCommissionAmount = commissionAmount - commissionTaxAmount
  // Estimate only, same formula as policyAmounts() in the API: commission comes off the bill. Never below zero.
  const customerPremiumAmount = Math.max(0, Math.round(basePremium + rawIDR(form.materai_amount) + rawIDR(form.biaya_polis) - commissionAmount - rawIDR(form.diskon)))

  const duration = useMemo(() => {
    if (!form.coverage_start || !form.coverage_end) return null
    const days = Math.round(
      (new Date(form.coverage_end).getTime() - new Date(form.coverage_start).getTime()) / 86_400_000
    )
    if (days <= 0) return null
    return days >= 360 ? `${Math.round(days / 365 * 10) / 10} tahun` : `${days} hari`
  }, [form.coverage_start, form.coverage_end])

  // ── Field handlers ────────────────────────────────────────────────────────

  function clearFieldErrors(...fields: string[]) {
    setFieldErrors(e => (fields.some(k => e[k]) ? { ...e, ...Object.fromEntries(fields.map(k => [k, undefined])) } : e))
  }

  function set(field: string, value: string) {
    setForm(f => ({ ...f, [field]: value }))
    clearFieldErrors(field)
  }

  const wilayah = useWilayahCascade(
    { risk_province: form.risk_province, risk_city: form.risk_city, risk_district: form.risk_district, risk_village: form.risk_village },
    (patch) => { setForm(f => ({ ...f, ...patch })); clearFieldErrors(...Object.keys(patch)) },
  )

  // A customer referred by a sub-agent defaults the policy to that sub-agent (still changeable).
  useEffect(() => {
    if (!form.customer_id) return
    let cancelled = false
    getCustomerDetail(form.customer_id)
      .then(d => {
        if (cancelled || !d.referred_by_agent_id) return
        const agent = d.referred_by_agent_id
        setForm(f => f.customer_id === d.customer_id && !f.issuing_agent_id ? { ...f, issuing_agent_id: agent } : f)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [form.customer_id])

  function productTypeInfo(code: string): ApiProductTypeInfo | null {
    const type = pickProduct(masterProducts, code, insurerId)?.product_type
    return (type && productTypes.find(t => t.product_type === type)) || null
  }

  /** Fills commission and PPh from the product row of the selected insurer. */
  function applyProductRates(match: ApiMasterProduct) {
    set("commission_rate", parseFloat(match.commission_rate).toString())
    if (match.default_tax_rate != null) {
      set("commission_tax_rate", String(match.default_tax_rate * 100))
    }
    setCommissionSource({ kind: "product", name: match.product_name })
  }

  function handleProductChange(code: string) {
    set("product_type", code)
    const info = productTypeInfo(code)
    const offersClass = !!info && "construction_class" in info.options
    if (!offersClass) set("construction_class", "")
    const match = pickProduct(masterProducts, code, insurerId)
    if (match) {
      applyProductRates(match)
    } else {
      setCommissionSource(null)
    }
  }

  /**
   * Changing the insurer changes which product rows the dropdown offers and their commission. A product the new insurer
   * does not offer is cleared; otherwise its commission is re-read from the new insurer's row (unless typed in by hand).
   */
  function handleInsurerChange(newInsurerId: string) {
    set("insurer_id", newInsurerId)
    const code = form.product_type
    if (!code) return
    // Products are picked only after an insurer, so clearing the insurer clears the product too.
    if (!newInsurerId) {
      set("product_type", "")
      set("construction_class", "")
      setCommissionSource(null)
      return
    }
    const offered = masterProducts.some(p => p.product_code === code && offeredFor(p, newInsurerId))
    if (!offered) {
      set("product_type", "")
      set("construction_class", "")
      setCommissionSource(null)
      return
    }
    const match = pickProduct(masterProducts, code, newInsurerId)
    if (match && commissionSource?.kind === "product") applyProductRates(match)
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
      const hasPrefix = (p: ApiMasterProduct) => p.policy_prefixes?.split(",").map(s => s.trim()).includes(prefix)
      // Only products the selected insurer offers; its own row wins over a legacy one.
      const offered = masterProducts.filter(p => offeredFor(p, insurerId))
      const match = offered.find(p => p.insurer_id === insurerId && hasPrefix(p))
        ?? offered.find(hasPrefix)
      setPrefixHint(match && match.product_code !== form.product_type ? match : null)
    } else {
      setPrefixHint(null)
    }
  }

  function applyPrefixHint() {
    if (!prefixHint) return
    set("product_type", prefixHint.product_code)
    applyProductRates(pickProduct(masterProducts, prefixHint.product_code, insurerId) ?? prefixHint)
    setPrefixHint(null)
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    // Collect every client-side problem first, then show them all under their fields.
    const errs: Record<string, string> = {}
    if (!form.customer_id) errs.customer_id = "Nasabah wajib diisi"
    if (!form.insurer_id) errs.insurer_id = "Insurer wajib diisi"
    if (!form.product_type) errs.product_type = "Jenis produk wajib diisi"
    // Must be one of the product codes offered in the dropdown (the agency's master
    // products, or the built-in fallback list) — not a hard-coded enum, since master
    // product codes are defined per agency.
    else if (!productOptions.some(p => p.product_code === form.product_type)) errs.product_type = "Jenis produk tidak valid"
    if (!form.policy_number.trim()) errs.policy_number = "Nomor polis wajib diisi"
    if (localCoverages.length === 0) errs.coverage = "Minimal satu item coverage wajib diisi"
    if (!form.coverage_start) errs.coverage_start = "Tanggal coverage wajib diisi"
    if (!form.coverage_end) errs.coverage_end = "Tanggal coverage wajib diisi"
    else if (form.coverage_start && form.coverage_end <= form.coverage_start) errs.coverage_end = "Tanggal akhir coverage harus setelah tanggal mulai"
    if (isFireProduct) {
      if (!form.risk_address.trim()) errs.risk_address = "Alamat lokasi risiko wajib diisi"
      const labels = [
        ["risk_province", "Provinsi"], ["risk_city", "Kota/Kabupaten"],
        ["risk_district", "Kecamatan"], ["risk_village", "Kelurahan/Desa"],
      ] as const
      for (const [k, label] of labels) {
        if (!form[k].trim()) errs[k] = `${label} lokasi risiko wajib diisi`
      }
    }
    if (form.risk_postal_code && !/^\d{5}$/.test(form.risk_postal_code)) {
      errs.risk_postal_code = "Kode pos lokasi risiko harus 5 digit angka"
    }
    if (Boolean(form.risk_latitude) !== Boolean(form.risk_longitude)) {
      errs.risk_latitude = "Latitude dan longitude lokasi risiko harus diisi bersamaan"
      errs.risk_longitude = errs.risk_latitude
    }

    if (isCoassurance && coassurances.length > 0) {
      const caProblem = validateCoassurance(coassurances.map(c => ({ share_pct: parseFloat(c.share_percent) || 0, is_leader: c.is_leader })))
      if (caProblem) errs.coassurance = caProblem
    }
    // FF-03: a foreign-currency policy needs a valid rate; never fall back to IDR silently.
    const exchangeRate = form.currency !== "IDR" ? parseDecimalID(form.exchange_rate) : null
    if (form.currency !== "IDR" && exchangeRate === null) {
      errs.exchange_rate = "Kurs wajib diisi dengan angka yang benar, contoh 15.750 atau 15750,5"
    }
    // FF-28: the discount cannot exceed what is being charged.
    if (rawIDR(form.diskon) > basePremium + rawIDR(form.materai_amount) + rawIDR(form.biaya_polis)) {
      errs.diskon = "Diskon tidak boleh lebih besar dari premi ditambah biaya"
    }

    // Members of a previously selected product (other roles) are dropped, like the fields of another group.
    const allowedRoles = riskGroup === "travel" ? ["traveller"] : riskGroup === "pa" ? ["insured", "beneficiary"] : []
    const members = riskMembers.filter(m => allowedRoles.includes(m.member_role))
    const riskProblem = riskGroup ? validateRisk(riskForm, members, riskGroup) : null
    if (riskProblem === PA_SEATS_REQUIRED) errs.pa_passenger_seats = riskProblem
    else if (riskProblem) errs.risk_details = riskProblem

    if (Object.keys(errs).length > 0) { setFieldErrors(errs); return }
    setFieldErrors({})

    setSubmitting(true)
    setError(null)

    // Coverage rows entered while creating a policy are part of the policy as issued, so they
    // go inline in POST /policies (one `policy_created` log, no per-item endorsement). The
    // server then derives sum_insured / premium_amount from them, so the scalars are omitted.
    const inlineCoverages = localCoverages.length > 0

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
        ...(draftTerms.length > 0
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

      const { policy_id } = await createPolicy(payload)

      // Remember which policy came out of the quote. If this fails the policy still stands.
      if (quoteId) await linkQuotePolicy(quoteId, policy_id).catch(() => { /* the policy stands; the quote just stays unlinked */ })

      // The policy now exists. A failing co-assurance row must not surface as "Gagal membuat
      // polis" — resubmitting would try to create the policy a second time.
      let caFailed = 0
      if (isCoassurance && coassurances.length > 0) {
        for (const ca of coassurances) {
          try {
            await addCoassuranceParticipant(policy_id, {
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
        setError({ message: `Polis berhasil dibuat, tetapi ${caFailed} peserta ko-asuransi gagal disimpan. Lengkapi di halaman detail polis — mengalihkan…` })
        setTimeout(() => router.push(`/agentra/policies/${encodeURIComponent(policy_id)}`), 3000)
        return
      }
      router.push(`/agentra/policies/${encodeURIComponent(policy_id)}`)
    } catch (err: unknown) {
      // The API reports a bad coverage item as `coverages[<index>]: <reason>` (0-based,
      // in the order sent), so point at the row number the user sees in the table.
      const info = errorInfo(err, "Gagal membuat polis")
      const covErr = /^coverages\[(\d+)\]:\s*(.*)$/.exec(info.message)
      setError(
        covErr
          ? { message: `Item pertanggungan baris ${Number(covErr[1]) + 1}: ${covErr[2]}`, requestId: info.requestId }
          : info,
      )
      setSubmitting(false)
    }
  }

  return {
    router, form, insurers, masterProducts, commissionSource, setCommissionSource, prefixHint, isCoassurance,
    setIsCoassurance, coassurances, setCoassurances, riskForm, setRiskForm, riskMembers, setRiskMembers,
    localCoverages, setLocalCoverages, draftTerms, setDraftTerms, submitting, error, fieldErrors, loadError,
    productOptions, typeInfo, isFireProduct, riskGroup, covTotalSI, covTotalPremium, hasAutoFill, displaySI,
    displayPremium, commissionAmount, commissionTaxAmount, netCommissionAmount, customerPremiumAmount,
    duration, set, wilayah, handleProductChange, handleInsurerChange, handleStartDate, handleEndDate, handlePolicyNumber,
    applyPrefixHint, submit, clearFieldErrors,
  }
}

export type PolicyForm = ReturnType<typeof usePolicyForm>

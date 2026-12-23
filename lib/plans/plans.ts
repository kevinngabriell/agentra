import { rawFetch, readJson, unwrapList } from "@/lib/api/http"

export interface Plan {
  plan_id: string
  name: string
  tagline: string
  price_idr: number
  billing_cycle: string
  is_available: boolean
  features: Array<{ label: string; sort_order: number }>
}

/**
 * Public plan list. Throws when it cannot be loaded, so callers can tell "failed" from "empty"
 * (the register step offers a retry; server components fall back to an empty list).
 * `next.revalidate` lets server renders share one cached copy per hour (the landing page and its JSON-LD).
 */
export async function getPlans(): Promise<Plan[]> {
  const appId = process.env.NEXT_PUBLIC_APP_ID
  const params = appId ? `?app_id=${encodeURIComponent(appId)}` : ""
  const res = await rawFetch(`/plans${params}`, { next: { revalidate: 3600 }, retry: true })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const json = await readJson(res)
  return unwrapList(json.data as Plan[] | undefined).filter((p) => p.is_available !== false)
}

/** getPlans() for server components: never throws, an unreachable API just means no plans. */
export async function getPlansOrEmpty(): Promise<Plan[]> {
  try {
    return await getPlans()
  } catch (err) {
    console.error("[plans] failed to load:", err)
    return []
  }
}
export function formatPlanPrice(priceIdr: number): string {
  if (!priceIdr) return "Gratis"
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(priceIdr)
}

export function formatBillingCycle(billingCycle: string): string {
  if (billingCycle === "monthly") return "/bulan"
  if (billingCycle === "yearly") return "/tahun"
  return ""
}

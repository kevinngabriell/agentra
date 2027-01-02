"use client"

import { useEffect, useState } from "react"
import { onSessionEnd } from "@/lib/auth/session"
import { getMasterProducts, type ApiMasterProduct } from "@/lib/api/master-products"

// Policies, quotes and prospects store the company's own product code (master products: "01", "kebakaran",
// "61"...), not a fixed enum, so pickers and labels come from the master products. Codes created before the
// master products existed keep a readable name through LEGACY_PRODUCT_LABELS.

export const LEGACY_PRODUCT_LABELS: Record<string, string> = {
    fire: "Kebakaran", motorcycle: "Motor", car: "Mobil", travel: "Perjalanan", cargo: "Kargo",
    other: "Lainnya", kecelakaan: "Kecelakaan Diri", aep: "AEP",
}

let cache: Promise<ApiMasterProduct[]> | null = null
// Bumped on every invalidation so a request started before a logout or edit cannot repopulate the cache.
let generation = 0

function loadProducts(): Promise<ApiMasterProduct[]> {
    if (cache) return cache
    const gen = generation
    const request = getMasterProducts().catch(() => {
        if (gen === generation) cache = null
        return [] as ApiMasterProduct[]
    })
    if (gen === generation) cache = request
    return request
}

/** Drops the cached list, e.g. after products were edited in Settings. Also runs on session end. */
export function invalidateProductOptions() {
    generation++
    cache = null
}

onSessionEnd(invalidateProductOptions)

export function useProductOptions() {
    const [products, setProducts] = useState<ApiMasterProduct[]>([])
    useEffect(() => {
        let cancelled = false
        loadProducts().then((p) => { if (!cancelled) setProducts(p) })
        return () => { cancelled = true }
    }, [])

    // The same product code can exist once per insurer (PAR at AIA and PAR at Generali); filter lists show it once.
    const options = products
        .filter((p) => Number(p.is_active) === 1)
        .filter((p, i, all) => all.findIndex((x) => x.product_code === p.product_code && Number(x.is_active) === 1) === i)
        .map((p) => ({ value: p.product_code, label: p.product_name }))

    function label(code: string | null | undefined): string {
        if (!code) return "—"
        const p = products.find((x) => x.product_code.toLowerCase() === code.toLowerCase())
        return p?.product_name ?? LEGACY_PRODUCT_LABELS[code] ?? code
    }

    return { products, options, label }
}

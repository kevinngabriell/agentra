"use client"

import { useEffect, useState } from "react"
import {
    getMasterProducts, getProductTypes,
    type ApiMasterProduct, type ApiProductTypeInfo,
} from "@/lib/api/master-products"
import { errorInfo } from "@/lib/api/client"
import type { FormError } from "@/components/ui/form-dialog"

/**
 * Master products plus the fixed product-type catalogue, so a form can ask what its product's
 * type offers (risk group, construction class) instead of hardcoding product codes.
 * A failed fetch leaves both lists empty and sets `error` (message plus API request_id), which callers should show.
 */
export function useProductCatalog() {
    const [products, setProducts] = useState<ApiMasterProduct[]>([])
    const [types, setTypes]       = useState<ApiProductTypeInfo[]>([])
    const [error, setError]       = useState<FormError | null>(null)

    useEffect(() => {
        let cancelled = false
        getMasterProducts().then((p) => { if (!cancelled) setProducts(p) }).catch(() => {})
        getProductTypes().then((t) => { if (!cancelled) setTypes(t) })
            .catch((err: unknown) => {
                if (cancelled) return
                setError({
                    message: "Jenis produk belum bisa dimuat, sehingga kolom khusus produk (mis. kelas konstruksi) tidak tampil. Muat ulang halaman.",
                    requestId: errorInfo(err, "").requestId,
                })
            })
        return () => { cancelled = true }
    }, [])

    /** The catalogue entry for a product code, or null when the product is unknown or unclassified. */
    function typeInfoOf(productCode: string): ApiProductTypeInfo | null {
        const code = productCode.trim().toLowerCase()
        const type = products.find((p) => p.product_code.toLowerCase() === code)?.product_type
        return (type && types.find((t) => t.product_type === type)) || null
    }

    return { products, types, typeInfoOf, error }
}

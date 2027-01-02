import type { ApiCoverageItem, ApiCoverageType, CoverageOp } from "@/lib/api/policies"

/** A coverage item as edited in the endorsement / correction dialog. Nothing is saved until the dialog is. */
export interface DraftItem {
    key: string
    /** The stored item this row came from; null for an item added in this dialog. */
    source: ApiCoverageItem | null
    coverage_type: ApiCoverageType
    coverage_label: string
    sum_insured: number
    rate_permille: number
    count_in_tsi: boolean
    removed: boolean
}

export function toDraft(item: ApiCoverageItem): DraftItem {
    return {
        key: item.coverage_id,
        source: item,
        coverage_type: item.coverage_type,
        coverage_label: item.coverage_label ?? "",
        sum_insured: Number(item.sum_insured),
        rate_permille: parseFloat(item.rate_permille),
        count_in_tsi: Number(item.count_in_tsi) === 1,
        removed: false,
    }
}

export function itemPremium(sumInsured: number, ratePermille: number): number {
    return Math.round(sumInsured * ratePermille / 1000)
}

export function isEdited(d: DraftItem): boolean {
    if (!d.source) return false
    const s = toDraft(d.source)
    return d.coverage_type !== s.coverage_type || d.coverage_label.trim() !== s.coverage_label ||
        d.sum_insured !== s.sum_insured || d.rate_permille !== s.rate_permille || d.count_in_tsi !== s.count_in_tsi
}

/** Same totals the server derives: TSI from counted items only, premium from all of them. */
export function draftTotals(items: DraftItem[]): { sum_insured: number; premium: number } {
    return items.filter((d) => !d.removed).reduce((t, d) => ({
        sum_insured: t.sum_insured + (d.count_in_tsi ? d.sum_insured : 0),
        premium: t.premium + itemPremium(d.sum_insured, d.rate_permille),
    }), { sum_insured: 0, premium: 0 })
}

/** Only real changes: untouched items and items added then removed send nothing. */
export function draftOps(items: DraftItem[]): CoverageOp[] {
    const ops: CoverageOp[] = []
    for (const d of items) {
        const fields = {
            coverage_type: d.coverage_type,
            coverage_label: d.coverage_label.trim(),
            sum_insured: d.sum_insured,
            rate_permille: d.rate_permille,
            count_in_tsi: d.count_in_tsi,
        }
        if (!d.source) { if (!d.removed) ops.push({ op: "add", ...fields }) }
        else if (d.removed) ops.push({ op: "delete", coverage_id: d.source.coverage_id })
        else if (isEdited(d)) ops.push({ op: "edit", coverage_id: d.source.coverage_id, ...fields })
    }
    return ops
}

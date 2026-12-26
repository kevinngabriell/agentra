import { describe, expect, it } from "vitest"
import type { ApiCoverageItem } from "@/lib/api/policies"
import { draftOps, draftTotals, toDraft, type DraftItem } from "./draft"

const stored = (id: string, sum: number, rate: string, counted: 0 | 1 = 1) => ({
    coverage_id: id, coverage_type: "bangunan", coverage_label: null, sum_insured: String(sum) as unknown as number,
    rate_permille: rate, premium_amount: 0, count_in_tsi: counted, created_at: "", updated_at: "",
}) as ApiCoverageItem

const added = (removed = false): DraftItem => ({
    key: "new-1", source: null, coverage_type: "mesin", coverage_label: "", sum_insured: 1000000,
    rate_permille: 2, count_in_tsi: true, removed,
})

describe("coverage draft", () => {
    const items = [toDraft(stored("a", 100000000, "1.0000")), toDraft(stored("b", 50000000, "2.0000"))]

    it("sends nothing when nothing changed, even though the API answers numbers as strings", () => {
        expect(draftOps(items)).toEqual([])
    })

    it("sends one op per real change", () => {
        const ops = draftOps([{ ...items[0], sum_insured: 200000000 }, { ...items[1], removed: true }, added()])
        expect(ops.map((o) => o.op)).toEqual(["edit", "delete", "add"])
    })

    it("drops an item that was added and then removed", () => {
        expect(draftOps([added(true)])).toEqual([])
    })

    it("totals premium over every item but TSI only over counted ones", () => {
        const extra = toDraft(stored("c", 100000000, "0.5000", 0))
        expect(draftTotals([...items, extra, added(true)])).toEqual({ sum_insured: 150000000, premium: 250000 })
    })
})

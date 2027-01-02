import { sumPct } from "@/lib/format"

export interface CoassuranceRow {
  share_pct: number
  is_leader: boolean
}

/**
 * One rule set for every co-assurance form (quote, new policy, policy detail), FF-02:
 * each share in (0, 100], the total exactly 100%, at most one leader.
 * Returns an error message, or null when the split is valid. An empty list is valid (no co-assurance).
 */
export function validateCoassurance(rows: CoassuranceRow[]): string | null {
  if (rows.length === 0) return null
  if (rows.some((r) => !(r.share_pct > 0 && r.share_pct <= 100))) return "Porsi tiap peserta harus lebih dari 0% dan paling besar 100%."
  const total = sumPct(rows.map((r) => r.share_pct))
  if (total !== 100) return `Total porsi harus 100% (sekarang ${total}%).`
  if (rows.filter((r) => r.is_leader).length > 1) return "Hanya boleh satu leader."
  return null
}

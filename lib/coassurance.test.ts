import { describe, expect, it } from "vitest"
import { validateCoassurance } from "./coassurance"

describe("validateCoassurance", () => {
  it("accepts an empty list and a 100% split", () => {
    expect(validateCoassurance([])).toBeNull()
    expect(validateCoassurance([{ share_pct: 33.3, is_leader: true }, { share_pct: 33.3, is_leader: false }, { share_pct: 33.4, is_leader: false }])).toBeNull()
  })
  it("rejects totals other than 100%, out-of-range shares and two leaders", () => {
    expect(validateCoassurance([{ share_pct: 60, is_leader: true }, { share_pct: 60, is_leader: false }])).toMatch(/100%/)
    expect(validateCoassurance([{ share_pct: 150, is_leader: true }])).toMatch(/Porsi/)
    expect(validateCoassurance([{ share_pct: 0, is_leader: true }, { share_pct: 100, is_leader: false }])).toMatch(/Porsi/)
    expect(validateCoassurance([{ share_pct: 50, is_leader: true }, { share_pct: 50, is_leader: true }])).toMatch(/leader/)
  })
})

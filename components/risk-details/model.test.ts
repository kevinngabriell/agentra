import { describe, expect, it } from "vitest"
import { emptyMember, membersToPayload, riskFormFrom, riskFormToPayload } from "./model"
import type { RiskDetails } from "@/lib/api/risk-details"

describe("riskFormFrom", () => {
  it("returns an empty form without details", () => {
    const f = riskFormFrom(null)
    expect(f.plate_number).toBe("")
    expect(f.ext_flood).toBe(false)
  })
  it("stringifies numbers, keeps booleans, ignores null and unknown keys", () => {
    const f = riskFormFrom({ vehicle_value: 250000000, ext_flood: true, plate_number: null, bogus: "x" } as unknown as RiskDetails)
    expect(f.vehicle_value).toBe("250000000")
    expect(f.ext_flood).toBe(true)
    expect(f.plate_number).toBe("")
    expect("bogus" in f).toBe(false)
  })
})

describe("riskFormToPayload", () => {
  it("sends numbers for money, null for blanks, trimmed text, and booleans", () => {
    const f = riskFormFrom(null)
    f.plate_number = "  B 1234 XYZ "
    f.vehicle_value = "150000000"
    f.ext_flood = true
    const p = riskFormToPayload(f, "motor")
    expect(p.plate_number).toBe("B 1234 XYZ")
    expect(p.vehicle_value).toBe(150000000)
    expect(p.chassis_number).toBeNull()
    expect(p.ext_flood).toBe(true)
    expect(p.ext_earthquake).toBe(false)
  })
  it("only includes fields of the requested group", () => {
    const p = riskFormToPayload(riskFormFrom(null), "motor")
    expect("voyage_from" in p).toBe(false)
  })
})

describe("membersToPayload", () => {
  it("trims names and turns blanks into null", () => {
    const m = emptyMember("insured")
    m.full_name = "  Budi  "
    m.benefit_death = "100000000"
    const [out] = membersToPayload([m])
    expect(out.full_name).toBe("Budi")
    expect(out.id_number).toBeNull()
    expect(out.benefit_death).toBe(100000000)
    expect(out.benefit_medical).toBeNull()
  })
})

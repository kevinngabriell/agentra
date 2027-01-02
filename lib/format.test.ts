import { describe, expect, it } from "vitest"
import { daysUntilLocal, fmtDateID, fmtIDRCompact, maskId, maskPhone, parseDecimalID, sumPct, toApiPhone } from "./format"

describe("parseDecimalID", () => {
  it("reads Indonesian notation", () => {
    expect(parseDecimalID("15.750,5")).toBe(15750.5)
    expect(parseDecimalID("15750,5")).toBe(15750.5)
    expect(parseDecimalID("15.750")).toBe(15750)
    expect(parseDecimalID("15750.5")).toBe(15750.5)
    expect(parseDecimalID("1.234.567")).toBe(1234567)
  })
  it("rejects empty, zero and garbage instead of falling back silently", () => {
    expect(parseDecimalID("")).toBeNull()
    expect(parseDecimalID("0")).toBeNull()
    expect(parseDecimalID("abc")).toBeNull()
    expect(parseDecimalID("-5")).toBeNull()
  })
})

describe("daysUntilLocal", () => {
  const noon = new Date(2026, 11, 31, 12, 0, 0)
  it("treats the last day as today, not as already ended", () => {
    expect(daysUntilLocal("2026-12-31", noon)).toBe(0)
    expect(daysUntilLocal("2027-01-01", noon)).toBe(1)
    expect(daysUntilLocal("2026-12-30", noon)).toBe(-1)
  })
  it("ignores a time part", () => {
    expect(daysUntilLocal("2026-12-31T00:00:00Z", noon)).toBe(0)
  })
})

describe("formatting", () => {
  it("uses a decimal comma and handles negatives", () => {
    expect(fmtIDRCompact(1_500_000)).toBe("Rp 1,5 jt")
    expect(fmtIDRCompact(-2_000_000)).toBe("-Rp 2 jt")
    expect(fmtIDRCompact(2_500_000_000)).toBe("Rp 2,5 M")
  })
  it("formats calendar dates without a time-zone shift", () => {
    expect(fmtDateID("2026-12-31", { day: "numeric", month: "long", year: "numeric" })).toBe("31 Desember 2026")
    expect(fmtDateID(null)).toBe("—")
  })
  it("sums percentages without float noise", () => {
    expect(sumPct([33.3, 33.3, 33.4])).toBe(100)
  })
  it("normalises phones to 62…", () => {
    expect(toApiPhone("0811-4411-307")).toBe("628114411307")
    expect(toApiPhone("628114411307")).toBe("628114411307")
  })
  it("masks identifiers", () => {
    expect(maskId("3171234567890001")).toBe("3171****0001")
    expect(maskPhone("628114411307")).toBe("628***307")
  })
})

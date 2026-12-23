import { describe, expect, it } from "vitest"
import { csvDate } from "./csv"

describe("csvDate", () => {
  it("normalises valid dates", () => {
    expect(csvDate("31/12/2026")).toBe("2026-12-31")
    expect(csvDate("1-2-2026")).toBe("2026-02-01")
    expect(csvDate("2026-12-31")).toBe("2026-12-31")
  })
  it("rejects impossible dates", () => {
    expect(csvDate("32/13/2026")).toBe("")
    expect(csvDate("31/02/2026")).toBe("")
    expect(csvDate("2026-13-40")).toBe("")
    expect(csvDate("soon")).toBe("")
  })
})

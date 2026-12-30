import { describe, it, expect } from "vitest"
import { splitCountryPhone, joinCountryPhone, formatNational } from "./phone-country"

describe("splitCountryPhone", () => {
  it("reads the dial code from a stored value, longest code first", () => {
    expect(splitCountryPhone("628114411307")).toEqual({ dial: "62", national: "8114411307" })
    expect(splitCountryPhone("6598765432")).toEqual({ dial: "65", national: "98765432" })
    expect(splitCountryPhone("855123456789")).toEqual({ dial: "855", national: "123456789" })
  })
  it("reads old 08… numbers as Indonesian with the trunk 0 dropped", () => {
    expect(splitCountryPhone("08114411307")).toEqual({ dial: "62", national: "8114411307" })
  })
  it("returns an empty national part for an empty value", () => {
    expect(splitCountryPhone("")).toEqual({ dial: "62", national: "" })
    expect(splitCountryPhone(null)).toEqual({ dial: "62", national: "" })
  })
})

describe("joinCountryPhone", () => {
  it("joins code and digits, and gives empty when there are no digits", () => {
    expect(joinCountryPhone("62", "8114411307")).toBe("628114411307")
    expect(joinCountryPhone("1", "")).toBe("")
  })
})

describe("formatNational", () => {
  it("groups Indonesian numbers and leaves other countries as typed", () => {
    expect(formatNational("62", "8114411307")).toBe("811-4411-307")
    expect(formatNational("65", "98765432")).toBe("98765432")
  })
})

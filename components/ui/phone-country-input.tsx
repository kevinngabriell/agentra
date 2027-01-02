"use client"

import { useMemo, useState } from "react"
import { Flex, Input } from "@chakra-ui/react"
import { SearchSelect } from "@/components/ui/search-select"
import {
  PHONE_COUNTRIES,
  PHONE_NATIONAL_MAX,
  countryFlag,
  formatNational,
  joinCountryPhone,
  splitCountryPhone,
} from "@/lib/phone-country"

interface PhoneCountryInputProps {
  /** Nilai API: kode negara + digit, mis. "628114411307". Kosong jika belum diisi. */
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  placeholder?: string
  disabled?: boolean
  invalid?: boolean
  ariaLabel?: string
}

// Dropdown kode negara yang bisa dicari (ketik nama negara atau kodenya), lalu kolom nomor.
// Nilai yang disimpan selalu kode + digit tanpa spasi atau tanda strip.
export function PhoneCountryInput({
  value, onChange, onBlur, placeholder = "811-4411-307", disabled, invalid, ariaLabel,
}: PhoneCountryInputProps) {
  // Negara yang dipilih saat nomor masih kosong (nilai kosong tidak punya kode untuk dibaca).
  const [pickedDial, setPickedDial] = useState("62")
  const parsed = splitCountryPhone(value)
  const dial = value ? parsed.dial : pickedDial
  const national = parsed.national

  const options = useMemo(
    () => PHONE_COUNTRIES.map((c) => ({
      value: c.dial,
      // Label ikut dicari, jadi nama negara dan kode sama-sama bisa dipakai untuk mencari.
      label: `${countryFlag(c.iso)} +${c.dial} ${c.name}`,
    })),
    [],
  )

  const changeDial = (nextDial: string) => {
    setPickedDial(nextDial)
    onChange(joinCountryPhone(nextDial, national))
  }

  const changeNational = (raw: string) => {
    // Hanya digit; nol di depan dibuang (kode negara sudah mewakili trunk prefix).
    const digits = raw.replace(/\D/g, "").replace(/^0+/, "").slice(0, PHONE_NATIONAL_MAX)
    onChange(joinCountryPhone(dial, digits))
  }

  return (
    <Flex gap="8px" align="stretch" w="100%">
      <SearchSelect
        value={dial}
        onChange={changeDial}
        options={options}
        ariaLabel={ariaLabel ? `Kode negara untuk ${ariaLabel}` : "Kode negara"}
        disabled={disabled}
        invalid={invalid}
        clearable={false}
        width={{ base: "132px", sm: "168px" }}
        flexShrink={0}
        fontSize="14px"
      />
      <Input
        type="tel"
        inputMode="numeric"
        autoComplete="tel-national"
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        value={formatNational(dial, national)}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => changeNational(e.target.value)}
        onBlur={onBlur}
        minW="0"
        flex="1"
        fontSize="14px"
        borderColor={invalid ? "#DC2626" : undefined}
      />
    </Flex>
  )
}

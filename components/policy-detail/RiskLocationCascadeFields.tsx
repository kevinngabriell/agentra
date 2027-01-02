"use client"

import { Flex, Input, Text } from "@chakra-ui/react"
import { SearchSelect } from "@/components/ui/search-select"
import { useWilayahCascade, type RiskLocationNames } from "@/lib/hooks/useWilayahCascade"
import { INPUT } from "./fields"

const RISK_LABEL = { fontSize: "13px", color: "#5D6D7E", fontWeight: "medium" } as const

// Province → City → District → Village cascade for the endorsement/koreksi
// dialogs. Mount this fresh whenever a dialog re-opens so the initial free-text values get a chance to match master data.
export function RiskLocationCascadeFields({ value, onChange }: {
  value: RiskLocationNames
  onChange: (patch: Partial<RiskLocationNames>) => void
}) {
  const wilayah = useWilayahCascade(value, onChange)

  return (
    <>
      <Flex gap="10px">
        <Flex flexDir="column" gap="4px" flex="1">
          <Text {...RISK_LABEL}>Provinsi{wilayah.provinceManual ? " (ketik manual)" : ""}</Text>
          {wilayah.provinceManual ? (
            <Input
              {...INPUT}
              aria-label="Provinsi"
              value={value.risk_province}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ risk_province: e.target.value })}
            />
          ) : (
            <SearchSelect
              ariaLabel="Provinsi"
              value={wilayah.provinceCode}
              onChange={wilayah.selectProvince}
              placeholder="Pilih provinsi"
              options={wilayah.provinces.map(p => ({ value: p.province_code, label: p.province_name }))}
              clearable
            />
          )}
        </Flex>
        <Flex flexDir="column" gap="4px" flex="1">
          <Text {...RISK_LABEL}>Kota/Kabupaten{wilayah.cityManual && !wilayah.provinceManual ? " (ketik manual)" : ""}</Text>
          {wilayah.cityManual ? (
            <Input
              {...INPUT}
              aria-label="Kota/Kabupaten"
              value={value.risk_city}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ risk_city: e.target.value })}
            />
          ) : (
            <SearchSelect
              disabled={!wilayah.provinceCode || wilayah.cityLoading}
              loading={wilayah.cityLoading}
              ariaLabel="Kota/Kabupaten"
              value={wilayah.cityCode}
              onChange={wilayah.selectCity}
              placeholder={!wilayah.provinceCode ? "Pilih provinsi dahulu" : wilayah.cityLoading ? "Memuat…" : "Pilih kota/kabupaten"}
              options={wilayah.cities.map(c => ({ value: c.city_code, label: c.city_name }))}
              clearable
            />
          )}
        </Flex>
      </Flex>
      <Flex gap="10px">
        <Flex flexDir="column" gap="4px" flex="1">
          <Text {...RISK_LABEL}>Kecamatan{wilayah.districtManual && !wilayah.cityManual ? " (ketik manual)" : ""}</Text>
          {wilayah.districtManual ? (
            <Input
              {...INPUT}
              aria-label="Kecamatan"
              value={value.risk_district}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ risk_district: e.target.value })}
            />
          ) : (
            <SearchSelect
              disabled={!wilayah.cityCode || wilayah.districtLoading}
              loading={wilayah.districtLoading}
              ariaLabel="Kecamatan"
              value={wilayah.districtCode}
              onChange={wilayah.selectDistrict}
              placeholder={!wilayah.cityCode ? "Pilih kota dahulu" : wilayah.districtLoading ? "Memuat…" : "Pilih kecamatan"}
              options={wilayah.districts.map(d => ({ value: d.district_code, label: d.district_name }))}
              clearable
            />
          )}
        </Flex>
        <Flex flexDir="column" gap="4px" flex="1">
          <Text {...RISK_LABEL}>Kelurahan/Desa{wilayah.villageManual && !wilayah.districtManual ? " (ketik manual)" : ""}</Text>
          {wilayah.villageManual ? (
            <Input
              {...INPUT}
              aria-label="Kelurahan/Desa"
              value={value.risk_village}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ risk_village: e.target.value })}
            />
          ) : (
            <SearchSelect
              disabled={!wilayah.districtCode || wilayah.villageLoading}
              loading={wilayah.villageLoading}
              ariaLabel="Kelurahan/Desa"
              value={wilayah.villageCode}
              onChange={wilayah.selectVillage}
              placeholder={!wilayah.districtCode ? "Pilih kecamatan dahulu" : wilayah.villageLoading ? "Memuat…" : "Pilih kelurahan/desa"}
              options={wilayah.villages.map(v => ({ value: v.village_code, label: v.village_name }))}
              clearable
            />
          )}
        </Flex>
      </Flex>
    </>
  )
}

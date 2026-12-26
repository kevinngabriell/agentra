"use client"

import { Box, Flex, Input } from "@chakra-ui/react"
import { SearchSelect } from "@/components/ui/search-select"
import { INPUT, Section, FField } from "./shared"
import { type PolicyForm } from "./usePolicyForm"

/** Address of the insured property (fire products). */
export function RiskLocationSection({ m }: { m: PolicyForm }) {
  const { form, set, wilayah } = m

  return (
    <Section title="Lokasi Risiko">
      <Flex flexDir="column" gap="16px">
        <FField label="Alamat Lokasi Risiko" hint="Alamat properti yang dipertanggungkan" required>
          <Input
            {...INPUT}
            placeholder="Contoh: Jl. Industri No. 5, RT 003/RW 002"
            value={form.risk_address}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_address", e.target.value)}
          />
        </FField>
        <Flex gap="12px">
          <Box flex="1">
            <FField
              label="Provinsi" required
              hint={wilayah.provinceManual ? "Wilayah belum tersedia — ketik manual" : undefined}
            >
              {wilayah.provinceManual ? (
                <Input
                  {...INPUT}
                  aria-label="Provinsi"
                  value={form.risk_province}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_province", e.target.value)}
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
            </FField>
          </Box>
          <Box flex="1">
            <FField
              label="Kota/Kabupaten" required
              hint={wilayah.cityManual && !wilayah.provinceManual ? "Wilayah belum tersedia — ketik manual" : undefined}
            >
              {wilayah.cityManual ? (
                <Input
                  {...INPUT}
                  value={form.risk_city}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_city", e.target.value)}
                />
              ) : (
                <SearchSelect
                  disabled={!wilayah.provinceCode || wilayah.cityLoading}
                  loading={wilayah.cityLoading}
                  value={wilayah.cityCode}
                  onChange={wilayah.selectCity}
                  placeholder={!wilayah.provinceCode ? "Pilih provinsi dahulu" : wilayah.cityLoading ? "Memuat…" : "Pilih kota/kabupaten"}
                  options={wilayah.cities.map(c => ({ value: c.city_code, label: c.city_name }))}
                  clearable
                />
              )}
            </FField>
          </Box>
        </Flex>
        <Flex gap="12px">
          <Box flex="1">
            <FField
              label="Kecamatan" required
              hint={wilayah.districtManual && !wilayah.cityManual ? "Wilayah belum tersedia — ketik manual" : undefined}
            >
              {wilayah.districtManual ? (
                <Input
                  {...INPUT}
                  value={form.risk_district}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_district", e.target.value)}
                />
              ) : (
                <SearchSelect
                  disabled={!wilayah.cityCode || wilayah.districtLoading}
                  loading={wilayah.districtLoading}
                  value={wilayah.districtCode}
                  onChange={wilayah.selectDistrict}
                  placeholder={!wilayah.cityCode ? "Pilih kota dahulu" : wilayah.districtLoading ? "Memuat…" : "Pilih kecamatan"}
                  options={wilayah.districts.map(d => ({ value: d.district_code, label: d.district_name }))}
                  clearable
                />
              )}
            </FField>
          </Box>
          <Box flex="1">
            <FField
              label="Kelurahan/Desa" required
              hint={wilayah.villageManual && !wilayah.districtManual ? "Wilayah belum tersedia — ketik manual" : undefined}
            >
              {wilayah.villageManual ? (
                <Input
                  {...INPUT}
                  value={form.risk_village}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_village", e.target.value)}
                />
              ) : (
                <SearchSelect
                  disabled={!wilayah.districtCode || wilayah.villageLoading}
                  loading={wilayah.villageLoading}
                  value={wilayah.villageCode}
                  onChange={wilayah.selectVillage}
                  placeholder={!wilayah.districtCode ? "Pilih kecamatan dahulu" : wilayah.villageLoading ? "Memuat…" : "Pilih kelurahan/desa"}
                  options={wilayah.villages.map(v => ({ value: v.village_code, label: v.village_name }))}
                  clearable
                />
              )}
            </FField>
          </Box>
        </Flex>
        <Flex gap="12px" flexWrap="wrap">
          <Box w="120px">
            <FField label="Kode Pos">
              <Input
                {...INPUT}
                inputMode="numeric" maxLength={5} placeholder="17530"
                value={form.risk_postal_code}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("risk_postal_code", e.target.value.replace(/\D/g, "").slice(0, 5))
                }
              />
            </FField>
          </Box>
          <Box flex="1" minW="140px">
            <FField label="Latitude" hint="Opsional — isi bersama longitude">
              <Input
                {...INPUT}
                type="number" step="any" placeholder="-6.481"
                value={form.risk_latitude}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_latitude", e.target.value)}
              />
            </FField>
          </Box>
          <Box flex="1" minW="140px">
            <FField label="Longitude" hint="Opsional — isi bersama latitude">
              <Input
                {...INPUT}
                type="number" step="any" placeholder="106.854"
                value={form.risk_longitude}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_longitude", e.target.value)}
              />
            </FField>
          </Box>
        </Flex>
      </Flex>
    </Section>
  )
}

"use client"

import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Box, Flex, Input, Textarea } from "@chakra-ui/react"
import { SearchSelect } from "@/components/ui/search-select"
import { INPUT, Section, FField, errBorder } from "./shared"
import { type PolicyForm } from "./usePolicyForm"
import { geocodeWilayah } from "@/lib/geocode"

const ADDRESS_MAX_LINES = 5

/** Textarea that grows with its content, up to ADDRESS_MAX_LINES, then scrolls. */
function AutoTextarea(props: React.ComponentProps<typeof Textarea>) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    const style = getComputedStyle(el)
    const lineH = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.5
    const pad = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom)
    const max = lineH * ADDRESS_MAX_LINES + pad
    el.style.height = `${Math.min(el.scrollHeight, max)}px`
    el.style.overflowY = el.scrollHeight > max ? "auto" : "hidden"
  }, [props.value])
  return <Textarea ref={ref} {...props} />
}

/** Address of the insured property (fire products). */
export function RiskLocationSection({ m }: { m: PolicyForm }) {
  const { form, set, wilayah, fieldErrors } = m

  // Coordinates estimated from the chosen kelurahan. Kept apart from what the user types, so a
  // re-pick replaces only the estimate and never overwrites values the user entered by hand.
  const [coordSource, setCoordSource] = useState<"estimate" | null>(null)
  const estimate = useRef<{ lat: string; lng: string } | null>(null)
  const currentCoords = useRef({ lat: form.risk_latitude, lng: form.risk_longitude })
  useEffect(() => { currentCoords.current = { lat: form.risk_latitude, lng: form.risk_longitude } }, [form.risk_latitude, form.risk_longitude])

  useEffect(() => {
    const { risk_province, risk_city, risk_district, risk_village } = form
    const clearEstimate = () => {
      const est = estimate.current
      const cur = currentCoords.current
      if (est && cur.lat === est.lat && cur.lng === est.lng) {
        set("risk_latitude", ""); set("risk_longitude", "")
      }
      estimate.current = null
      setCoordSource(null)
    }
    if (!risk_village) { clearEstimate(); return }

    const controller = new AbortController()
    const timer = setTimeout(() => {
      geocodeWilayah({ province: risk_province, city: risk_city, district: risk_district, village: risk_village }, controller.signal)
        .then((found) => {
          if (controller.signal.aborted) return
          const cur = currentCoords.current
          const est = estimate.current
          const typedByHand = (cur.lat || cur.lng) && !(est && cur.lat === est.lat && cur.lng === est.lng)
          if (typedByHand) return
          if (!found) { clearEstimate(); return }
          const lat = found.latitude.toFixed(6)
          const lng = found.longitude.toFixed(6)
          estimate.current = { lat, lng }
          set("risk_latitude", lat); set("risk_longitude", lng)
          setCoordSource("estimate")
        })
        .catch(() => { /* no estimate: the fields stay as they are */ })
    }, 400)
    return () => { clearTimeout(timer); controller.abort() }
    // `set` is recreated on every render; only the location names should restart the lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.risk_province, form.risk_city, form.risk_district, form.risk_village])

  return (
    <Section title="Lokasi Risiko">
      <Flex flexDir="column" gap="16px">
        <FField block label="Alamat Lokasi Risiko" hint="Alamat properti yang dipertanggungkan" required error={fieldErrors.risk_address}>
          <AutoTextarea
            {...INPUT} {...errBorder(fieldErrors.risk_address)}
            h="auto" resize="none" w="100%" py="8px" rows={2}
            placeholder="Contoh: Jl. Industri No. 5, RT 003/RW 002"
            value={form.risk_address}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => set("risk_address", e.target.value)}
          />
        </FField>
        <Flex gap="12px">
          <Box flex="1">
            <FField block
              label="Provinsi" required error={fieldErrors.risk_province}
              hint={wilayah.provinceManual ? "Wilayah belum tersedia — ketik manual" : undefined}
            >
              {wilayah.provinceManual ? (
                <Input
                  {...INPUT} {...errBorder(fieldErrors.risk_province)}
                  aria-label="Provinsi"
                  value={form.risk_province}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_province", e.target.value)}
                />
              ) : (
                <SearchSelect
                  invalid={!!fieldErrors.risk_province}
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
            <FField block
              label="Kota/Kabupaten" required error={fieldErrors.risk_city}
              hint={wilayah.cityManual && !wilayah.provinceManual ? "Wilayah belum tersedia — ketik manual" : undefined}
            >
              {wilayah.cityManual ? (
                <Input
                  {...INPUT} {...errBorder(fieldErrors.risk_city)}
                  value={form.risk_city}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_city", e.target.value)}
                />
              ) : (
                <SearchSelect
                  invalid={!!fieldErrors.risk_city}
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
            <FField block
              label="Kecamatan" required error={fieldErrors.risk_district}
              hint={wilayah.districtManual && !wilayah.cityManual ? "Wilayah belum tersedia — ketik manual" : undefined}
            >
              {wilayah.districtManual ? (
                <Input
                  {...INPUT} {...errBorder(fieldErrors.risk_district)}
                  value={form.risk_district}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_district", e.target.value)}
                />
              ) : (
                <SearchSelect
                  invalid={!!fieldErrors.risk_district}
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
            <FField block
              label="Kelurahan/Desa" required error={fieldErrors.risk_village}
              hint={wilayah.villageManual && !wilayah.districtManual ? "Wilayah belum tersedia — ketik manual" : undefined}
            >
              {wilayah.villageManual ? (
                <Input
                  {...INPUT} {...errBorder(fieldErrors.risk_village)}
                  value={form.risk_village}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => set("risk_village", e.target.value)}
                />
              ) : (
                <SearchSelect
                  invalid={!!fieldErrors.risk_village}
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
            <FField label="Kode Pos" error={fieldErrors.risk_postal_code}>
              <Input
                {...INPUT} {...errBorder(fieldErrors.risk_postal_code)}
                inputMode="numeric" maxLength={5} placeholder="17530"
                value={form.risk_postal_code}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                  set("risk_postal_code", e.target.value.replace(/\D/g, "").slice(0, 5))
                }
              />
            </FField>
          </Box>
          <Box flex="1" minW="140px">
            <FField label="Latitude" hint={coordSource === "estimate" ? "Perkiraan dari kelurahan — bisa diubah" : "Opsional — isi bersama longitude"} error={fieldErrors.risk_latitude}>
              <Input
                {...INPUT} {...errBorder(fieldErrors.risk_latitude)}
                type="number" step="any" placeholder="-6.481"
                value={form.risk_latitude}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => { set("risk_latitude", e.target.value); setCoordSource(null) }}
              />
            </FField>
          </Box>
          <Box flex="1" minW="140px">
            <FField label="Longitude" hint={coordSource === "estimate" ? "Perkiraan dari kelurahan — bisa diubah" : "Opsional — isi bersama latitude"} error={fieldErrors.risk_longitude}>
              <Input
                {...INPUT} {...errBorder(fieldErrors.risk_longitude)}
                type="number" step="any" placeholder="106.854"
                value={form.risk_longitude}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => { set("risk_longitude", e.target.value); setCoordSource(null) }}
              />
            </FField>
          </Box>
        </Flex>
      </Flex>
    </Section>
  )
}

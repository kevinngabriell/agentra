"use client"

import { Box, Button, Field, Flex, Grid, Input, Skeleton, Switch, Text, Textarea } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { errorMessage } from "@/lib/api/client"
import { formatLocalPhone, toApiPhone } from "@/lib/format"
import { PhoneInput } from "@/components/ui/phone-input"
import { updateNotificationSettings, getNotificationSettings } from "@/lib/api/user"
import { lbl, TWO_COL, Toast } from "./ui"

export function NotificationsTab() {
  const [waNumber, setWaNumber]           = useState("")
  const [dailyEnabled, setDailyEnabled]   = useState(false)
  const [dailyTime, setDailyTime]         = useState("08:00")
  const [dailyDays, setDailyDays]         = useState("1,2,3,4,5")
  const [monthlyEnabled, setMonthlyEnabled] = useState(false)
  const [monthlyDay, setMonthlyDay]       = useState(1)
  const [monthlyTime, setMonthlyTime]     = useState("09:00")
  const [renewalReminderEnabled, setRenewalReminderEnabled] = useState(true)
  const [renewalReminderDays, setRenewalReminderDays] = useState(30)
  const [renewalWaTemplate, setRenewalWaTemplate]     = useState("")
  // "error": the current settings could not be read. Saving then would overwrite the
  // user's real settings with these defaults, so saving is blocked until a reload works.
  const [loadState, setLoadState]         = useState<"loading" | "ready" | "error">("loading")
  const loading = loadState === "loading"
  const [saving, setSaving]               = useState(false)
  const [feedback, setFeedback]           = useState<{ type: "success" | "error"; msg: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    getNotificationSettings()
      .then((s) => {
        if (cancelled) return
        setLoadState("ready")
        if (!s) return
        setWaNumber(formatLocalPhone(s.whatsapp_target_number))
        setDailyEnabled(s.daily_digest_enabled)
        setDailyTime((s.daily_digest_time ?? "08:00").slice(0, 5))
        setDailyDays(s.daily_days_of_week ?? "1,2,3,4,5")
        setMonthlyEnabled(s.monthly_digest_enabled)
        setMonthlyDay(s.monthly_digest_day ?? 1)
        setMonthlyTime((s.monthly_digest_time ?? "09:00").slice(0, 5))
        setRenewalReminderEnabled(s.renewal_reminder_enabled ?? true)
        setRenewalReminderDays(s.renewal_reminder_days ?? 30)
        setRenewalWaTemplate(s.renewal_wa_message_template ?? "")
      })
      .catch(() => { if (!cancelled) setLoadState("error") })
    return () => { cancelled = true }
  }, [])

  async function handleSave() {
    if (loadState !== "ready") return
    if (dailyEnabled && activeDays.length === 0) {
      setFeedback({ type: "error", msg: "Pilih paling sedikit satu hari untuk ringkasan setiap hari" })
      return
    }
    if (!Number.isInteger(monthlyDay) || monthlyDay < 1 || monthlyDay > 28) {
      setFeedback({ type: "error", msg: "Tanggal ringkasan bulanan harus antara 1 sampai 28" })
      return
    }
    if (renewalReminderEnabled && (!Number.isInteger(renewalReminderDays) || renewalReminderDays < 1 || renewalReminderDays > 90)) {
      setFeedback({ type: "error", msg: "Pengingat harus antara 1 sampai 90 hari" })
      return
    }

    setSaving(true)
    setFeedback(null)
    try {
      await updateNotificationSettings({
        whatsapp_target_number: toApiPhone(waNumber) || undefined,
        daily_digest_enabled: dailyEnabled,
        daily_digest_time: dailyTime,
        daily_days_of_week: dailyDays,
        monthly_digest_enabled: monthlyEnabled,
        monthly_digest_day: monthlyDay,
        monthly_digest_time: monthlyTime,
        renewal_reminder_enabled: renewalReminderEnabled,
        renewal_reminder_days: renewalReminderDays,
        renewal_wa_message_template: renewalWaTemplate,
      })
      setFeedback({ type: "success", msg: "Pengaturan pesan berhasil disimpan." })
    } catch (err: unknown) {
      setFeedback({ type: "error", msg: errorMessage(err, "Pengaturan belum bisa disimpan") })
    } finally {
      setSaving(false)
    }
  }

  const DAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]

  function toggleDay(dayNum: number) {
    const current = dailyDays.split(",").filter(Boolean).map(Number)
    const updated = current.includes(dayNum)
      ? current.filter((d) => d !== dayNum)
      : [...current, dayNum].sort()
    setDailyDays(updated.join(","))
  }

  const activeDays = dailyDays.split(",").filter(Boolean).map(Number)

  if (loading) {
    return (
      <Flex flexDir="column" gap="16px">
        <Skeleton h="140px" borderRadius="12px" />
        <Skeleton h="200px" borderRadius="12px" />
      </Flex>
    )
  }

  return (
    <Flex flexDir="column" gap="16px">
    <Grid templateColumns={TWO_COL} gap="16px" alignItems="start">
    <Flex flexDir="column" gap="16px" minW={0}>
      {/* WhatsApp */}
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
        <Flex borderLeft="4px solid" borderColor="#25D366" pl="12px" mb="20px">
          <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Nomor WhatsApp untuk Menerima Pesan</Text>
        </Flex>
        <Field.Root maxW="360px">
          <Field.Label {...lbl}>Nomor WhatsApp Anda</Field.Label>
          <PhoneInput value={waNumber} onChange={setWaNumber} fontSize="15px" h="44px" />
          <Field.HelperText fontSize="15px" color="#475569">
            Pesan ringkasan akan dikirim ke nomor ini. Tanpa angka 0 di depan, contoh: 811-4411-307
          </Field.HelperText>
        </Field.Root>
      </Box>

      {/* Daily digest */}
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
        <Flex justify="space-between" align="center" mb={dailyEnabled ? "20px" : "0"}>
          <Flex borderLeft="4px solid" borderColor="#1D4ED8" pl="12px">
            <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Ringkasan Setiap Hari</Text>
          </Flex>
          <Switch.Root
            checked={dailyEnabled}
            onCheckedChange={(e) => setDailyEnabled(e.checked)}
            colorPalette="blue"
          >
            <Switch.HiddenInput aria-label="Aktifkan ringkasan setiap hari" />
            <Switch.Control />
          </Switch.Root>
        </Flex>

        {dailyEnabled && (
          <Flex flexDir="column" gap="16px">
            <Flex gap="16px" flexWrap="wrap">
              <Field.Root maxW="160px">
                <Field.Label {...lbl}>Dikirim pukul</Field.Label>
                <Input type="time" value={dailyTime}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDailyTime(e.target.value)}
                  fontSize="15px" h="44px" />
              </Field.Root>
            </Flex>

            <Flex flexDir="column" gap="8px">
              <Text {...lbl}>Dikirim pada hari</Text>
              <Flex gap="6px" flexWrap="wrap">
                {DAY_LABELS.map((day, i) => {
                  const num = i + 1
                  const active = activeDays.includes(num)
                  return (
                    <Box
                      key={num} as="button" aria-pressed={active} w="40px" h="40px" borderRadius="full" fontSize="15px"
                      fontWeight={active ? "bold" : "normal"} border="1px solid" cursor="pointer"
                      bg={active ? "#1D4ED8" : "white"}
                      color={active ? "white" : "#374151"}
                      borderColor={active ? "#1D4ED8" : "#CBD5E1"}
                      onClick={() => toggleDay(num)}
                    >
                      {day}
                    </Box>
                  )
                })}
              </Flex>
            </Flex>
          </Flex>
        )}
      </Box>

      {/* Monthly digest */}
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
        <Flex justify="space-between" align="center" mb={monthlyEnabled ? "20px" : "0"}>
          <Flex borderLeft="4px solid" borderColor="#7C3AED" pl="12px">
            <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Ringkasan Setiap Bulan</Text>
          </Flex>
          <Switch.Root
            checked={monthlyEnabled}
            onCheckedChange={(e) => setMonthlyEnabled(e.checked)}
            colorPalette="purple"
          >
            <Switch.HiddenInput aria-label="Aktifkan ringkasan bulanan" />
            <Switch.Control />
          </Switch.Root>
        </Flex>

        {monthlyEnabled && (
          <Flex gap="16px" flexWrap="wrap">
            <Field.Root maxW="160px">
              <Field.Label {...lbl}>Dikirim pada tanggal</Field.Label>
              <Input type="number" min={1} max={28} value={monthlyDay}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMonthlyDay(Number(e.target.value))}
                fontSize="15px" h="44px" />
              <Field.HelperText fontSize="15px" color="#475569">1–28</Field.HelperText>
            </Field.Root>
            <Field.Root maxW="160px">
              <Field.Label {...lbl}>Dikirim pukul</Field.Label>
              <Input type="time" value={monthlyTime}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMonthlyTime(e.target.value)}
                fontSize="15px" h="44px" />
            </Field.Root>
          </Flex>
        )}
      </Box>

    </Flex>
    <Flex flexDir="column" gap="16px" minW={0}>
      {/* Renewal reminder */}
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="24px">
        <Flex justify="space-between" align="center" mb={renewalReminderEnabled ? "20px" : "0"}>
          <Flex borderLeft="4px solid" borderColor="#F59E0B" pl="12px">
            <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Pengingat Polis Akan Habis</Text>
          </Flex>
          <Switch.Root
            checked={renewalReminderEnabled}
            onCheckedChange={(e) => setRenewalReminderEnabled(e.checked)}
            colorPalette="orange"
          >
            <Switch.HiddenInput aria-label="Aktifkan pengingat perpanjangan" />
            <Switch.Control />
          </Switch.Root>
        </Flex>
        {renewalReminderEnabled && <Flex flexDir="column" gap="16px">
          <Field.Root maxW="200px">
            <Field.Label {...lbl}>Ingatkan berapa hari sebelum polis habis?</Field.Label>
            <Input type="number" min={1} max={90} value={renewalReminderDays}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setRenewalReminderDays(Number(e.target.value))}
              fontSize="15px" h="44px" />
            <Field.HelperText fontSize="15px" color="#475569">
              Anda akan menerima pesan WhatsApp berisi polis yang akan habis dalam jumlah hari ini. Isi angka 1 sampai 90 (disarankan 30).
            </Field.HelperText>
          </Field.Root>

          <Field.Root>
            <Field.Label {...lbl}>Isi pesan WhatsApp untuk nasabah</Field.Label>
            <Textarea
              rows={4} fontSize="15px"
              placeholder="Halo {customer_name}, polis Anda {policy_number} akan berakhir {days_until_expiry} hari lagi. Konfirmasi perpanjangan ya!"
              value={renewalWaTemplate}
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setRenewalWaTemplate(e.target.value)}
            />
            <Field.HelperText fontSize="15px" color="#475569">
              Pesan ini dipakai saat Anda menekan &ldquo;Kirim WhatsApp&rdquo; di halaman Perpanjangan Polis. Bagian dalam kurung kurawal akan diganti otomatis dengan data nasabah: {"{customer_name}"} = nama nasabah, {"{policy_number}"} = nomor polis, {"{product_type}"} = jenis asuransi, {"{insurer_name}"} = perusahaan asuransi, {"{coverage_end}"} = tanggal habis, {"{days_until_expiry}"} = sisa hari. Kosongkan jika ingin memakai pesan bawaan.
            </Field.HelperText>
          </Field.Root>
        </Flex>}
      </Box>
    </Flex>
    </Grid>

      {loadState === "error" && (
        <Toast type="error" message="Pengaturan belum bisa dibuka. Muat ulang halaman sebelum menyimpan, agar pengaturan lama Anda tidak terhapus." />
      )}
      {feedback && <Toast type={feedback.type} message={feedback.msg} />}

      <Button
        bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" borderRadius="8px"
        px="24px" w="max-content"
        loading={saving}
        disabled={loadState !== "ready"}
        onClick={handleSave}
      >
        Simpan Pengaturan Pesan
      </Button>
    </Flex>
  )
}

// One row per product line (GET /insurers/{id}/products answers every line of /master-products/types).
// An active rate is used for new policies of that line at this insurer, ahead of the master product's rate.

"use client"

import { Box, Button, Field, Flex, Input, Skeleton, Switch, Text, Textarea } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { errorInfo } from "@/lib/api/client"
import { FormDialog, type FormError } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { updateNotificationSettings, getNotificationSettings } from "@/lib/api/user"
import { InfoList, SettingsCard, Toast } from "./ui"

const DAY_LABELS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]

type NotifState = {
  customerEnabled: boolean // pengingat otomatis ke nasabah (pesan resmi Agentra)
  dailyEnabled: boolean
  dailyTime: string
  dailyDays: string // "1,2,3,4,5" (1 = Senin)
  monthlyEnabled: boolean
  monthlyDay: number
  monthlyTime: string
  renewalEnabled: boolean
  renewalDays: number
  renewalTemplate: string
}

// Pesan bawaan Agentra. Harus sama persis dengan DEFAULT_RENEWAL_WA_TEMPLATE di agentra_api/helpers/renewal_message.php.
const DEFAULT_RENEWAL_WA_TEMPLATE = [
  "Yth. Bapak/Ibu {customer_name},",
  "",
  "Dari {company_name}, kami mengingatkan bahwa polis Anda akan berakhir pada {coverage_end} ({days_until_expiry} hari lagi).",
  "",
  "Detail polis:",
  "• No. polis: {policy_number}",
  "• Objek: {insured_object}",
  "• Estimasi premi perpanjangan: {renewal_premium}",
  "",
  "Agar perlindungan tidak terputus, mohon konfirmasi kepada kami jika Bapak/Ibu berkenan melanjutkan perpanjangan.",
  "",
  "Pembayaran hanya kami terima melalui rekening resmi {company_name}. Kami tidak pernah meminta pembayaran ke nomor pribadi.",
  "",
  "Jika Anda merasa pesan ini tidak ditujukan untuk Anda, silakan abaikan. Untuk berhenti menerima pengingat, balas \"STOP\".",
  "",
  "Terima kasih.",
].join("\n")

const DEFAULTS: NotifState = {
  customerEnabled: false, dailyEnabled: false, dailyTime: "08:00", dailyDays: "1,2,3,4,5",
  monthlyEnabled: false, monthlyDay: 1, monthlyTime: "09:00",
  renewalEnabled: true, renewalDays: 30, renewalTemplate: "",
}

const parseDays = (s: string) => s.split(",").filter(Boolean).map(Number)
const dayNames = (s: string) => parseDays(s).map((n) => DAY_LABELS[n - 1]).filter(Boolean).join(", ")

export function NotificationSettings() {
  const [s, setS] = useState<NotifState>(DEFAULTS)
  // "error": the current settings could not be read. Saving then would overwrite the user's real
  // settings with the defaults, so every edit is blocked until a reload works.
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading")
  const [loadRequestId, setLoadRequestId] = useState<string | undefined>(undefined)
  const [editing, setEditing] = useState<"digest" | "reminder" | null>(null)
  const [notice, setNotice] = useState<{ type: "success" | "error"; msg: string } | null>(null)

  useEffect(() => {
    let cancelled = false
    getNotificationSettings()
      .then((r) => {
        if (cancelled) return
        setLoadState("ready")
        if (!r) return
        setS({
          customerEnabled: r.customer_renewal_wa_enabled ?? false,
          dailyEnabled: r.daily_digest_enabled,
          dailyTime: (r.daily_digest_time ?? "08:00").slice(0, 5),
          dailyDays: r.daily_days_of_week ?? "1,2,3,4,5",
          monthlyEnabled: r.monthly_digest_enabled,
          monthlyDay: Number(r.monthly_digest_day ?? 1),
          monthlyTime: (r.monthly_digest_time ?? "09:00").slice(0, 5),
          renewalEnabled: r.renewal_reminder_enabled ?? true,
          renewalDays: r.renewal_reminder_days ?? 30,
          renewalTemplate: r.renewal_wa_message_template ?? DEFAULT_RENEWAL_WA_TEMPLATE,
        })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoadRequestId(errorInfo(err, "").requestId)
        setLoadState("error")
      })
    return () => { cancelled = true }
  }, [])

  // Every dialog saves through here, so the API always receives the complete settings object.
  async function save(patch: Partial<NotifState>) {
    const next = { ...s, ...patch }
    await updateNotificationSettings({
      daily_digest_enabled: next.dailyEnabled,
      daily_digest_time: next.dailyTime,
      daily_days_of_week: next.dailyDays,
      monthly_digest_enabled: next.monthlyEnabled,
      monthly_digest_day: next.monthlyDay,
      monthly_digest_time: next.monthlyTime,
      renewal_reminder_enabled: next.renewalEnabled,
      renewal_reminder_days: next.renewalDays,
      renewal_wa_message_template: next.renewalTemplate,
      customer_renewal_wa_enabled: next.customerEnabled,
    })
    setS(next)
  }

  const locked = loadState !== "ready"

  return (
    <Flex flexDir="column" gap="16px">
      {loadState === "loading" && <Skeleton h="240px" borderRadius="12px" />}
      {loadState === "error" && (
        <Toast type="error" message="Pengaturan belum bisa dibuka. Muat ulang halaman sebelum mengubah, agar pengaturan lama Anda tidak terhapus." requestId={loadRequestId} />
      )}
      {notice && <Toast type={notice.type} message={notice.msg} />}

      {loadState !== "loading" && (
        <>
          <SettingsCard
            title="Notifikasi Polis"
            description="Ringkasan polis dikirim otomatis ke WhatsApp Anda. Pengingat polis dikirim ke nasabah lewat tombol di halaman Perpanjangan Polis."
          >
            <Flex flexDir="column" gap="24px">
              <NotifSection
                title="Ringkasan Polis"
                disabled={locked}
                onAction={() => { setNotice(null); setEditing("digest") }}
              >
                <InfoList items={[
                  { label: "Setiap hari", value: s.dailyEnabled ? `Pukul ${s.dailyTime}, hari ${dayNames(s.dailyDays) || "belum dipilih"}` : "Tidak aktif" },
                  { label: "Setiap bulan", value: s.monthlyEnabled ? `Tanggal ${s.monthlyDay} pukul ${s.monthlyTime}` : "Tidak aktif" },
                ]} />
              </NotifSection>

              <NotifSection
                title="Pengingat Polis Akan Habis"
                disabled={locked}
                onAction={() => { setNotice(null); setEditing("reminder") }}
              >
                <InfoList items={[
                  { label: "Status", value: s.renewalEnabled ? `Aktif, ${s.renewalDays} hari sebelum polis habis` : "Tidak aktif" },
                  { label: "Ke nasabah", value: s.customerEnabled ? "Aktif, memakai pesan resmi Agentra" : "Tidak aktif" },
                  { label: "Isi pesan", value: s.renewalTemplate.trim() && s.renewalTemplate !== DEFAULT_RENEWAL_WA_TEMPLATE ? s.renewalTemplate : "Pesan bawaan Agentra" },
                ]} />
              </NotifSection>
            </Flex>
          </SettingsCard>
        </>
      )}

      {editing === "digest" && (
        <DigestDialog
          initial={s}
          onClose={() => setEditing(null)}
          onSave={async (patch) => { await save(patch); setNotice({ type: "success", msg: "Ringkasan polis disimpan." }) }}
        />
      )}
      {editing === "reminder" && (
        <ReminderDialog
          initial={s}
          onClose={() => setEditing(null)}
          onSave={async (patch) => { await save(patch); setNotice({ type: "success", msg: "Pengingat polis disimpan." }) }}
        />
      )}
    </Flex>
  )
}

/** One group inside the combined card: its own heading with an "Ubah" button, then its read-only rows. */
function NotifSection({ title, disabled, onAction, children }: { title: string; disabled: boolean; onAction: () => void; children: React.ReactNode }) {
  return (
    <Box>
      <Flex justify="space-between" align="center" gap="16px">
        <Text color="#0F172A" fontSize="16px" fontWeight="bold">{title}</Text>
        <Button
          variant="outline" h="40px" px="16px" fontSize="14px" fontWeight="semibold" color="#0D1B3E" borderColor="#94A3B8"
          disabled={disabled} onClick={onAction} flexShrink={0}
        >
          Ubah
        </Button>
      </Flex>
      <Box mt="8px">{children}</Box>
    </Box>
  )
}

/** Shared shell for the three dialogs: runs the save, shows its error, and closes on success. */
function useSaveDialog(onSave: () => Promise<void>) {
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState<FormError | null>(null)
  const [closed, setClosed] = useState(false)
  async function submit() {
    setSaving(true)
    setError(null)
    try {
      await onSave()
      setClosed(true)
    } catch (err: unknown) {
      setError(errorInfo(err, "Pengaturan belum bisa disimpan"))
      setSaving(false)
    }
  }
  return { saving, error, closed, submit }
}

function DigestDialog({ initial, onClose, onSave }: { initial: NotifState; onClose: () => void; onSave: (patch: Partial<NotifState>) => Promise<void> }) {
  const [dailyEnabled, setDailyEnabled]     = useState(initial.dailyEnabled)
  const [dailyTime, setDailyTime]           = useState(initial.dailyTime)
  const [dailyDays, setDailyDays]           = useState(initial.dailyDays)
  const [monthlyEnabled, setMonthlyEnabled] = useState(initial.monthlyEnabled)
  const [monthlyDay, setMonthlyDay]         = useState(initial.monthlyDay)
  const [monthlyTime, setMonthlyTime]       = useState(initial.monthlyTime)
  const activeDays = parseDays(dailyDays)

  function toggleDay(dayNum: number) {
    const next = activeDays.includes(dayNum) ? activeDays.filter((d) => d !== dayNum) : [...activeDays, dayNum].sort()
    setDailyDays(next.join(","))
  }

  const [errors, setErrors] = useState<{ dailyDays?: string; monthlyDay?: string }>({})
  const { saving, error, closed, submit } = useSaveDialog(async () => {
    await onSave({ dailyEnabled, dailyTime, dailyDays, monthlyEnabled, monthlyDay, monthlyTime })
  })

  async function handleSubmit() {
    const errs: { dailyDays?: string; monthlyDay?: string } = {}
    if (dailyEnabled && activeDays.length === 0) errs.dailyDays = "Pilih paling sedikit satu hari untuk ringkasan setiap hari"
    if (monthlyEnabled && (!Number.isInteger(monthlyDay) || monthlyDay < 1 || monthlyDay > 28)) errs.monthlyDay = "Tanggal ringkasan bulanan harus antara 1 sampai 28"
    setErrors(errs)
    if (Object.keys(errs).length > 0) return
    await submit()
  }

  return (
    <FormDialog title="Ringkasan Polis" size="560px" saving={saving} error={error} closed={closed} onClose={onClose} onSubmit={handleSubmit}>
      <Box border="1px solid" borderColor="#CBD5E1" borderRadius="10px" p="16px">
        <Flex justify="space-between" align="center" gap="12px">
          <Text fontSize="15px" fontWeight="bold" color="#0F172A">Setiap hari</Text>
          <Switch.Root checked={dailyEnabled} onCheckedChange={(e) => setDailyEnabled(e.checked)} colorPalette="blue">
            <Switch.HiddenInput aria-label="Aktifkan ringkasan setiap hari" /><Switch.Control />
          </Switch.Root>
        </Flex>
        {dailyEnabled && (
          <Flex flexDir="column" gap="14px" mt="14px">
            <Field.Root maxW="180px">
              <Field.Label {...FIELD_LABEL}>Dikirim pukul</Field.Label>
              <Input type="time" value={dailyTime} fontSize="15px" h="44px" onChange={(e: React.ChangeEvent<HTMLInputElement>) => setDailyTime(e.target.value)} />
            </Field.Root>
            <Field.Root required invalid={!!errors.dailyDays}>
              <Flex flexDir="column" gap="8px" w="100%">
                <Text {...FIELD_LABEL}>Dikirim pada hari <Field.RequiredIndicator /></Text>
                <Flex gap="6px" flexWrap="wrap">
                  {DAY_LABELS.map((day, i) => {
                    const num = i + 1
                    const on = activeDays.includes(num)
                    return (
                      <Box key={num} as="button" aria-pressed={on} minW="44px" h="44px" px="6px" borderRadius="full" fontSize="15px"
                        fontWeight={on ? "bold" : "normal"} border="1px solid" cursor="pointer"
                        bg={on ? "#1D4ED8" : "white"} color={on ? "white" : "#374151"} borderColor={on ? "#1D4ED8" : "#94A3B8"}
                        onClick={() => { toggleDay(num); if (errors.dailyDays) setErrors((p) => ({ ...p, dailyDays: undefined })) }}>
                        {day}
                      </Box>
                    )
                  })}
                </Flex>
                {errors.dailyDays && <Field.ErrorText fontSize="14px">{errors.dailyDays}</Field.ErrorText>}
              </Flex>
            </Field.Root>
          </Flex>
        )}
      </Box>

      <Box border="1px solid" borderColor="#CBD5E1" borderRadius="10px" p="16px">
        <Flex justify="space-between" align="center" gap="12px">
          <Text fontSize="15px" fontWeight="bold" color="#0F172A">Setiap bulan</Text>
          <Switch.Root checked={monthlyEnabled} onCheckedChange={(e) => setMonthlyEnabled(e.checked)} colorPalette="blue">
            <Switch.HiddenInput aria-label="Aktifkan ringkasan bulanan" /><Switch.Control />
          </Switch.Root>
        </Flex>
        {monthlyEnabled && (
          <Flex gap="16px" flexWrap="wrap" mt="14px">
            <Field.Root maxW="160px" required invalid={!!errors.monthlyDay}>
              <Field.Label {...FIELD_LABEL}>Dikirim tanggal <Field.RequiredIndicator /></Field.Label>
              <Input type="number" min={1} max={28} value={monthlyDay} fontSize="15px" h="44px"
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setMonthlyDay(Number(e.target.value)); if (errors.monthlyDay) setErrors((p) => ({ ...p, monthlyDay: undefined })) }} />
              {errors.monthlyDay
                ? <Field.ErrorText fontSize="14px">{errors.monthlyDay}</Field.ErrorText>
                : <Field.HelperText fontSize="14px" color="#475569">Isi angka 1 sampai 28</Field.HelperText>}
            </Field.Root>
            <Field.Root maxW="160px">
              <Field.Label {...FIELD_LABEL}>Dikirim pukul</Field.Label>
              <Input type="time" value={monthlyTime} fontSize="15px" h="44px" onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMonthlyTime(e.target.value)} />
            </Field.Root>
          </Flex>
        )}
      </Box>
    </FormDialog>
  )
}

function ReminderDialog({ initial, onClose, onSave }: { initial: NotifState; onClose: () => void; onSave: (patch: Partial<NotifState>) => Promise<void> }) {
  const [enabled, setEnabled]   = useState(initial.renewalEnabled)
  const [days, setDays]         = useState(initial.renewalDays)
  const [template, setTemplate] = useState(initial.renewalTemplate)
  const [customer, setCustomer] = useState(initial.customerEnabled)

  const [daysError, setDaysError] = useState<string | undefined>(undefined)
  const { saving, error, closed, submit } = useSaveDialog(async () => {
    await onSave({ renewalEnabled: enabled, renewalDays: days, renewalTemplate: template, customerEnabled: customer })
  })

  async function handleSubmit() {
    const invalid = enabled && (!Number.isInteger(days) || days < 1 || days > 90)
    setDaysError(invalid ? "Pengingat harus antara 1 sampai 90 hari" : undefined)
    if (invalid) return
    await submit()
  }

  return (
    <FormDialog title="Pengingat Polis Akan Habis" size="560px" saving={saving} error={error} closed={closed} onClose={onClose} onSubmit={handleSubmit}>
      <Flex justify="space-between" align="center" gap="12px">
        <Text fontSize="15px" fontWeight="bold" color="#0F172A">Aktifkan pengingat</Text>
        <Switch.Root checked={enabled} onCheckedChange={(e) => setEnabled(e.checked)} colorPalette="blue">
          <Switch.HiddenInput aria-label="Aktifkan pengingat perpanjangan" /><Switch.Control />
        </Switch.Root>
      </Flex>

      <Flex justify="space-between" align="center" gap="12px" mt="16px">
        <Box>
          <Text fontSize="15px" fontWeight="bold" color="#0F172A">Kirim juga ke nasabah</Text>
          <Text fontSize="14px" color="#475569">
            Pesan otomatis memakai template resmi Agentra, bukan isi pesan di bawah. Nasabah yang ditandai opt-out tidak dikirimi.
          </Text>
        </Box>
        <Switch.Root checked={customer} onCheckedChange={(e) => setCustomer(e.checked)} colorPalette="blue">
          <Switch.HiddenInput aria-label="Kirim pengingat otomatis ke nasabah" /><Switch.Control />
        </Switch.Root>
      </Flex>

      {enabled && (
        <>
          <Field.Root maxW="240px" required invalid={!!daysError}>
            <Field.Label {...FIELD_LABEL}>Ingatkan berapa hari sebelum polis habis? <Field.RequiredIndicator /></Field.Label>
            <Input type="number" min={1} max={90} value={days} fontSize="15px" h="44px"
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => { setDays(Number(e.target.value)); if (daysError) setDaysError(undefined) }} />
            {daysError
              ? <Field.ErrorText fontSize="14px">{daysError}</Field.ErrorText>
              : <Field.HelperText fontSize="14px" color="#475569">Isi 1 sampai 90 (disarankan 30)</Field.HelperText>}
          </Field.Root>

          <Field.Root>
            <Field.Label {...FIELD_LABEL}>Isi pesan WhatsApp untuk nasabah</Field.Label>
            <Textarea rows={12} fontSize="15px" value={template}
              placeholder="Kosongkan untuk memakai pesan bawaan Agentra"
              onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setTemplate(e.target.value)} />
            <Field.HelperText fontSize="14px" color="#475569">
              Bagian dalam kurung kurawal diganti otomatis dengan data nasabah: {"{customer_name}"} nama, {"{policy_number}"} nomor polis, {"{product_type}"} jenis asuransi, {"{insurer_name}"} perusahaan asuransi, {"{coverage_end}"} tanggal habis, {"{days_until_expiry}"} sisa hari, {"{company_name}"} nama perusahaan, {"{insured_object}"} objek pertanggungan, {"{renewal_premium}"} estimasi premi perpanjangan. Kosongkan untuk memakai pesan bawaan.
            </Field.HelperText>
          </Field.Root>
        </>
      )}
    </FormDialog>
  )
}

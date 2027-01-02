"use client"

import { useState } from "react"
import { Box, Button, Dialog, Flex, Input, Portal, Text, Textarea } from "@chakra-ui/react"
import { LuMail, LuMessageSquare, LuPhone } from "react-icons/lu"
import { SearchSelect } from "@/components/ui/search-select"
import { useOpenOnMount } from "@/components/ui/use-open-on-mount"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import { addPolicyFollowUp, type ApiFollowUp } from "@/lib/api/policies"
import { fmtDateID, fmtDateTimeID, localISODate } from "@/lib/format"

const ACTION_TYPE_LABELS: Record<string, string> = {
  call:      "Telepon",
  whatsapp:  "WhatsApp",
  email:     "Email",
  visit:     "Kunjungan",
  other:     "Lainnya",
}

function ActionIcon({ type }: { type?: string }) {
  if (type === "call") return <LuPhone size={14} />
  if (type === "email") return <LuMail size={14} />
  return <LuMessageSquare size={14} />
}

/** Records what actually happened (channel, notes, outcome). Render conditionally. */
export function FollowUpDialog({ policyId, onClose, onSaved }: { policyId: string; onClose: () => void; onSaved: (f: ApiFollowUp) => void }) {
  const { open, close } = useOpenOnMount()
  const [fuForm, setFuForm] = useState({ action_type: "whatsapp", notes: "", outcome: "" })
  const [fuError, setFuError] = useState<FormError | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit() {
    setSaving(true)
    setFuError(null)
    const notes = fuForm.notes.trim()
    const outcome = fuForm.outcome.trim()
    try {
      const result = await addPolicyFollowUp(policyId, {
        action_type: fuForm.action_type,
        ...(notes ? { notes } : {}),
        ...(outcome ? { outcome } : {}),
      })
      onSaved({
        follow_up_id: result.follow_up_id,
        follow_up_date: localISODate(),
        action_type: fuForm.action_type,
        notes: notes || undefined,
        outcome: outcome || undefined,
        created_at: new Date().toISOString(),
      })
      close()
    } catch (err: unknown) {
      setFuError(errorInfo(err, "Gagal mencatat follow-up"))
    }
    setSaving(false)
  }

  return (
    <Dialog.Root
      open={open} lazyMount unmountOnExit onExitComplete={onClose}
      onOpenChange={(d) => { if (!d.open && !saving) close() }}
    >
      <Portal>
      <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
      <Dialog.Positioner>
        <Dialog.Content bg="white" borderRadius="12px" maxW="440px" w="90vw" shadow="xl">
          <Dialog.Header px="24px" pt="24px" pb="0">
            <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Catat Hubungan dengan Nasabah</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body px="24px" py="16px">
            <Flex flexDir="column" gap="14px">
              <Flex flexDir="column" gap="4px">
                <Text fontSize="15px" color="#5D6D7E" fontWeight="medium">Jenis Aksi</Text>
                <SearchSelect
                  ariaLabel="Jenis aksi follow-up"
                  value={fuForm.action_type}
                  onChange={(v) => setFuForm((f) => ({ ...f, action_type: v || "other" }))}
                  options={Object.entries(ACTION_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
                />
              </Flex>
              <Flex flexDir="column" gap="4px">
                <Text fontSize="15px" color="#5D6D7E" fontWeight="medium">Catatan</Text>
                <Textarea
                  aria-label="Catatan follow-up"
                  fontSize="15px" rows={3} placeholder="Contoh: Nasabah minta penawaran ulang minggu depan"
                  value={fuForm.notes}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setFuForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </Flex>
              <Flex flexDir="column" gap="4px">
                <Text fontSize="15px" color="#5D6D7E" fontWeight="medium">Hasil (opsional)</Text>
                <Input
                  aria-label="Hasil follow-up"
                  fontSize="15px" placeholder="Contoh: Setuju perpanjang"
                  value={fuForm.outcome}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setFuForm((f) => ({ ...f, outcome: e.target.value }))}
                />
              </Flex>
              {fuError && <ErrorAlert status="error" message={fuError.message} requestId={fuError.requestId} />}
            </Flex>
          </Dialog.Body>
          <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
            <Button
              flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
              fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
              disabled={saving}
              onClick={close}
            >
              Batal
            </Button>
            <Button
              flex="1" bg="#0D1B3E" color="white" fontSize="15px" borderRadius="8px"
              loading={saving} loadingText="Menyimpan..."
              onClick={submit}
            >
              Simpan
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

export function FollowUpList({ followUps }: { followUps: ApiFollowUp[] }) {
  return (
    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p={{ base: "16px", md: "24px" }}>
      <Flex align="center" gap="8px" mb="20px">
        <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Riwayat Hubungan dengan Nasabah</Text>
      </Flex>
      {followUps.length === 0 ? (
        <Flex align="center" justify="center" py="24px">
          <Text color="#64748B" fontSize="15px">Belum ada follow-up tercatat</Text>
        </Flex>
      ) : (
        <Flex flexDir="column" gap="16px">
          {followUps.map((f) => (
            <Flex key={f.follow_up_id} gap="12px">
              <Box p="8px" bg="#F1F5F9" borderRadius="full" h="fit-content" color="#64748B" flexShrink={0}>
                <ActionIcon type={f.action_type} />
              </Box>
              <Flex flexDir="column" gap="4px">
                <Flex align="center" gap="8px">
                  <Text color="#1C2833" fontSize="14px" fontWeight="semibold">
                    {ACTION_TYPE_LABELS[f.action_type ?? ""] ?? "Hubungi Lagi"}
                  </Text>
                  <Text color="#64748B" fontSize="13px">
                    {f.created_at ? fmtDateTimeID(f.created_at) : fmtDateID(f.follow_up_date)}
                  </Text>
                </Flex>
                {f.notes && <Text color="#64748B" fontSize="13px" lineHeight="1.6">{f.notes}</Text>}
                {f.outcome && <Text color="#1C2833" fontSize="13px" fontStyle="italic">Hasil: {f.outcome}</Text>}
              </Flex>
            </Flex>
          ))}
        </Flex>
      )}
    </Box>
  )
}

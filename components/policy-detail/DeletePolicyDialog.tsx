"use client"

import { useState } from "react"
import { Box, Button, Dialog, Flex, Input, Portal, Text } from "@chakra-ui/react"
import { useOpenOnMount } from "@/components/ui/use-open-on-mount"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import { deletePolicy, type ApiPolicyDetail } from "@/lib/api/policies"

/** Permanent delete. The policy number has to be typed to enable it (FF-12). Render conditionally. */
export function DeletePolicyDialog({ policy, onClose, onDeleted }: { policy: ApiPolicyDetail; onClose: () => void; onDeleted: () => void }) {
  const { open, close } = useOpenOnMount()
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<FormError | null>(null)
  const [deleteConfirmText, setDeleteConfirmText] = useState("")

  async function submit() {
    setDeleting(true)
    setDeleteError(null)
    try {
      await deletePolicy(policy.policy_id)
      onDeleted()
    } catch (err: unknown) {
      setDeleteError(errorInfo(err, "Gagal menghapus polis"))
      setDeleting(false)
    }
  }

  return (
    <Dialog.Root
      open={open} lazyMount unmountOnExit onExitComplete={onClose}
      onOpenChange={(d) => { if (!d.open && !deleting) close() }}
    >
      <Portal>
      <Dialog.Backdrop bg="rgba(0,0,0,0.5)" />
      <Dialog.Positioner>
        <Dialog.Content bg="white" borderRadius="12px" maxW="420px" w="90vw" shadow="xl">
          <Dialog.Header px="24px" pt="24px" pb="0">
            <Dialog.Title color="#DC2626" fontSize="15px" fontWeight="bold">Hapus Polis</Dialog.Title>
          </Dialog.Header>
          <Dialog.Body px="24px" py="16px">
            <Flex flexDir="column" gap="12px">
              <Box bg="#FEF2F2" border="1px solid" borderColor="#FECACA" borderRadius="8px" px="14px" py="10px">
                <Text fontSize="13px" color="#DC2626" fontWeight="semibold" mb="2px">Tindakan tidak dapat dibatalkan</Text>
                <Text fontSize="13px" color="#DC2626" lineHeight="1.6">
                  Semua data terkait (komisi, coverage, ko-asuransi, follow-up, riwayat audit) akan dihapus permanen.
                </Text>
              </Box>
              <Text color="#5D6D7E" fontSize="14px" lineHeight="1.7">
                Anda yakin ingin menghapus polis{" "}
                <Text as="span" fontWeight="bold" color="#1C2833">{policy.policy_number}</Text>?{" "}
                Untuk polis yang dibatalkan atau lapse, gunakan{" "}
                <Text as="span" fontWeight="semibold">Batalkan Polis</Text> di bagian Tagihan sebagai gantinya.
              </Text>
              <Box>
                <Text fontSize="14px" color="#1C2833" mb="6px">Ketik nomor polis untuk melanjutkan:</Text>
                <Input
                  value={deleteConfirmText} onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={policy.policy_number} aria-label="Ketik nomor polis untuk konfirmasi hapus"
                  autoComplete="off" disabled={deleting}
                />
              </Box>
              {deleteError && <ErrorAlert status="error" message={deleteError.message} requestId={deleteError.requestId} />}
            </Flex>
          </Dialog.Body>
          <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
            <Button
              flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151"
              fontSize="15px" borderRadius="8px" _hover={{ bg: "#F1F5F9" }}
              disabled={deleting}
              onClick={close}
            >
              Batal
            </Button>
            <Button
              flex="1" bg="#DC2626" color="white" fontSize="15px" borderRadius="8px"
              loading={deleting} loadingText="Menghapus..."
              disabled={deleteConfirmText.trim().toLowerCase() !== policy.policy_number.trim().toLowerCase()}
              _hover={{ bg: "#B91C1C" }}
              onClick={submit}
            >
              Ya, Hapus Polis
            </Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

"use client"

import { Avatar, Box, Button, Flex, Text } from "@chakra-ui/react"
import { useRouter } from "next/navigation"
import { FaWhatsapp } from "react-icons/fa"
import { LuCalendar, LuCircleCheck, LuClipboard, LuCreditCard, LuMessageSquare, LuPencil, LuTrash2, LuUser } from "react-icons/lu"
import type { ApiPolicyDetail } from "@/lib/api/policies"
import { ErrorAlert } from "@/components/ui/error-alert"
import type { FormError } from "@/components/ui/form-dialog"
import { daysUntilLocal, fmtDateID, getInitials, whatsappUrl } from "@/lib/format"

/** Expiry countdown with the policy actions, the customer's contact and the internal notes. */
export function PolicySidebar({ policy, renewing, actionError, onMarkRenewed, onEndorse, onFollowUp, onCorrect, onDelete }: {
  policy: ApiPolicyDetail
  renewing: boolean
  actionError: FormError | null
  onMarkRenewed: () => void
  onEndorse: () => void
  onFollowUp: () => void
  onCorrect: () => void
  onDelete: () => void
}) {
  const router = useRouter()
  const days = daysUntilLocal(policy.coverage_end)

  return (
    <>
      {/* Days to expiry + actions */}
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px" textAlign="center">
        <Text color="#64748B" fontSize="13px" fontWeight="bold" letterSpacing="0.08em" mb="12px">
          {days > 0 ? "HARI MENUJU EXPIRY" : days === 0 ? "BERAKHIR HARI INI" : "SUDAH BERAKHIR"}
        </Text>
        <Text color={days < 0 ? "#DC2626" : "#0D1B3E"} fontSize="52px" fontWeight="bold" lineHeight="1">
          {Math.abs(days)}
        </Text>
        <Text color={days < 0 ? "#DC2626" : "#0D1B3E"} fontSize="17px" fontWeight="semibold" mb="12px">Hari</Text>
        <Flex align="center" justify="center" gap="6px" color="#64748B" fontSize="13px" mb="20px">
          <LuCalendar size={13} /> Berakhir: {fmtDateID(policy.coverage_end)}
        </Flex>
        <Flex flexDir="column" gap="8px">
          {policy.payment_status === "unpaid" && (
            <Button
              w="100%" variant="outline" borderColor="#3B82F6" color="#3B82F6" fontSize="14px" gap="6px"
              _hover={{ bg: "#EFF6FF" }}
              onClick={() => document.getElementById("pembayaran")?.scrollIntoView({ behavior: "smooth" })}
            >
              <LuCreditCard size={13} /> Catat Pembayaran
            </Button>
          )}
          <Button
            w="100%" bg="#16A34A" color="white" fontSize="14px" gap="6px"
            _hover={{ bg: "#15803D" }}
            loading={renewing}
            disabled={policy.renewal_status === "renewed"}
            onClick={onMarkRenewed}
          >
            <LuCircleCheck size={13} /> Tandai Sudah Diperbarui
          </Button>
          <Button
            w="100%" variant="outline" borderColor="#D97706" color="#D97706" fontSize="14px" gap="6px"
            _hover={{ bg: "#FFFBEB" }}
            onClick={onEndorse}
          >
            <LuClipboard size={13} /> Endosemen Data Polis
          </Button>
          <Button
            w="100%" h="auto" minH="40px" py="8px" whiteSpace="normal" textAlign="center" lineHeight="1.3"
            variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="14px" gap="6px"
            onClick={onFollowUp}
          >
            <LuMessageSquare size={13} /> Catat Hubungan dengan Nasabah
          </Button>

          <Box h="1px" bg="#E2E8F0" my="4px" />

          {actionError && <ErrorAlert status="error" message={actionError.message} requestId={actionError.requestId} />}

          <Button
            w="100%" variant="outline" borderColor="#93C5FD" color="#1D4ED8" fontSize="14px" gap="6px"
            _hover={{ bg: "#EFF6FF" }}
            onClick={onCorrect}
          >
            <LuPencil size={13} /> Koreksi Data Polis
          </Button>
          <Button
            w="100%" variant="outline" borderColor="#FECACA" color="#DC2626" fontSize="14px" gap="6px"
            _hover={{ bg: "#FEF2F2" }}
            onClick={onDelete}
          >
            <LuTrash2 size={13} /> Hapus Polis
          </Button>
        </Flex>
      </Box>

      {/* Customer contact */}
      <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px">
        <Text color="#1C2833" fontSize="15px" fontWeight="semibold" mb="14px">Kontak Nasabah</Text>
        <Flex align="center" gap="10px" mb="14px">
          <Avatar.Root w="36px" h="36px" bg="#1D4ED8" borderRadius="full">
            <Avatar.Fallback color="white" fontSize="13px" fontWeight="bold">
              {getInitials(policy.customer?.display_name ?? policy.customer_name)}
            </Avatar.Fallback>
          </Avatar.Root>
          <Flex flexDir="column">
            <Text color="#1C2833" fontSize="14px" fontWeight="semibold">{policy.customer?.display_name ?? policy.customer_name}</Text>
            <Text color="#64748B" fontSize="13px">
              {(policy.customer?.customer_type ?? policy.customer_type) === "company" ? "Korporat" : "Perorangan"}
            </Text>
          </Flex>
        </Flex>
        <Flex gap="8px">
          <Button
            flex="1" size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" fontSize="13px" gap="4px"
            onClick={() => router.push(`/agentra/customer/detail?id=${encodeURIComponent(policy.customer?.customer_id ?? policy.customer_id)}`)}
          >
            <LuUser size={12} /> Detail
          </Button>
          {(policy.customer?.personal_whatsapp ?? policy.customer?.pic_whatsapp) && (
            <Button
              flex="1" size="sm" bg="#25D366" color="white" fontSize="13px" gap="4px"
              onClick={() => {
                const wa = policy.customer?.personal_whatsapp ?? policy.customer?.pic_whatsapp
                const url = wa ? whatsappUrl(wa) : null
                if (url) window.open(url, "_blank", "noopener,noreferrer")
              }}
            >
              <FaWhatsapp size={12} /> WhatsApp
            </Button>
          )}
        </Flex>
      </Box>

      {/* Notes */}
      {policy.notes && (
        <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px">
          <Text color="#1C2833" fontSize="15px" fontWeight="semibold" mb="8px">Catatan Internal</Text>
          <Text color="#64748B" fontSize="14px" lineHeight="1.6">{policy.notes}</Text>
        </Box>
      )}
    </>
  )
}

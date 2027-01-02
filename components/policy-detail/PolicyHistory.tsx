import { Badge, Box, Flex, Text } from "@chakra-ui/react"
import { LuClipboard, LuCreditCard, LuFileText, LuFolderOpen, LuHistory, LuMessageSquare, LuPencil, LuRefreshCw, LuShieldAlert, LuTrash2 } from "react-icons/lu"
import type { ApiPolicyLog } from "@/lib/api/policies"
import { fmtDateID, fmtDateTimeID } from "@/lib/format"

const LOG_EVENT: Record<string, { label: string; bg: string; color: string }> = {
  policy_created:          { label: "Polis Dibuat",        bg: "#DCFCE7", color: "#16A34A" },
  policy_updated:          { label: "Polis Diperbarui",    bg: "#DBEAFE", color: "#1D4ED8" },
  endorsement:             { label: "Endosemen",           bg: "#FEF3C7", color: "#D97706" },
  payment_status_changed:  { label: "Status Pembayaran",   bg: "#CFFAFE", color: "#0891B2" },
  renewal_status_changed:  { label: "Status Perpanjangan", bg: "#EDE9FE", color: "#7C3AED" },
  followup_logged:         { label: "Hubungi Lagi",           bg: "#F1F5F9", color: "#64748B" },
  document_uploaded:       { label: "Dokumen Diunggah",    bg: "#E0F2FE", color: "#0369A1" },
  document_deleted:        { label: "Dokumen Dihapus",     bg: "#FEE2E2", color: "#DC2626" },
  claim_registered:        { label: "Klaim Didaftarkan",   bg: "#FEE2E2", color: "#DC2626" },
  claim_status_changed:    { label: "Status Klaim",        bg: "#FEF3C7", color: "#B45309" },
  claim_deleted:           { label: "Klaim Dihapus",       bg: "#F1F5F9", color: "#64748B" },
}

/** The API stores log metadata as JSON text; accept either that or an already parsed object. */
function logMeta(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object") return raw as Record<string, unknown>
  if (typeof raw === "string") {
    try { const v = JSON.parse(raw); return v && typeof v === "object" ? v : {} } catch { return {} }
  }
  return {}
}

function LogIcon({ type }: { type: string }) {
  if (type === "policy_created")         return <LuFileText size={14} />
  if (type === "policy_updated")         return <LuPencil size={14} />
  if (type === "endorsement")            return <LuClipboard size={14} />
  if (type === "payment_status_changed") return <LuCreditCard size={14} />
  if (type === "renewal_status_changed") return <LuRefreshCw size={14} />
  if (type === "document_uploaded")      return <LuFolderOpen size={14} />
  if (type === "document_deleted")       return <LuTrash2 size={14} />
  if (type.startsWith("claim_"))         return <LuShieldAlert size={14} />
  return <LuMessageSquare size={14} />
}

export function PolicyHistory({ logs, loading: logsLoading }: { logs: ApiPolicyLog[]; loading: boolean }) {
  return (
    <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p={{ base: "16px", md: "24px" }}>
      <Flex align="center" gap="8px" mb="20px">
        <Box color="#64748B"><LuHistory size={16} /></Box>
        <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Riwayat Polis</Text>
      </Flex>
      {logsLoading ? (
        <Flex align="center" justify="center" py="24px">
          <Text color="#64748B" fontSize="15px">Memuat riwayat...</Text>
        </Flex>
      ) : logs.length === 0 ? (
        <Flex align="center" justify="center" py="24px">
          <Text color="#64748B" fontSize="15px">Belum ada riwayat perubahan</Text>
        </Flex>
      ) : (
        <Flex flexDir="column">
          {logs.map((log, idx) => {
            const meta = logMeta(log.metadata)
            const isCorrection = meta.kind === "correction"
            const cfg = isCorrection
              ? { label: "Koreksi", bg: "#E0F2FE", color: "#0369A1" }
              : LOG_EVENT[log.event_type] ?? { label: log.event_type, bg: "#F1F5F9", color: "#64748B" }
            return (
              <Flex key={log.log_id} gap="12px" pb={idx < logs.length - 1 ? "16px" : "0"}>
                <Flex flexDir="column" align="center">
                  <Box p="8px" borderRadius="full" bg={cfg.bg} color={cfg.color} flexShrink={0}>
                    <LogIcon type={log.event_type} />
                  </Box>
                  {idx < logs.length - 1 && (
                    <Box w="1px" flex="1" bg="#E2E8F0" mt="4px" minH="12px" />
                  )}
                </Flex>
                <Flex flexDir="column" gap="2px">
                  <Flex align="center" gap="6px" flexWrap="wrap">
                    <Badge px="6px" py="1px" borderRadius="full" fontSize="13px" bg={cfg.bg} color={cfg.color}>
                      {cfg.label}
                    </Badge>
                    <Text color="#64748B" fontSize="13px">{fmtDateTimeID(log.created_at)}</Text>
                  </Flex>
                  <Text color="#1C2833" fontSize="14px" lineHeight="1.5">{log.description}</Text>
                  {isCorrection && typeof meta.reason === "string" && (
                    <Text color="#64748B" fontSize="13px">Alasan: {meta.reason}</Text>
                  )}
                  {!isCorrection && (typeof meta.endorsement_number === "string" || typeof meta.effective_date === "string") && (
                    <Text color="#64748B" fontSize="13px">
                      {typeof meta.endorsement_number === "string" && `No. endosemen ${meta.endorsement_number}`}
                      {typeof meta.endorsement_number === "string" && typeof meta.effective_date === "string" && " · "}
                      {typeof meta.effective_date === "string" && `efektif ${fmtDateID(meta.effective_date)}`}
                    </Text>
                  )}
                  {typeof meta.customer_from === "string" && (
                    <Text color="#64748B" fontSize="13px">{meta.customer_from} → {String(meta.customer_to ?? "")}</Text>
                  )}
                  {log.old_value && log.new_value && (
                    <Text color="#64748B" fontSize="13px" fontFamily="mono">
                      {log.old_value} → {log.new_value}
                    </Text>
                  )}
                </Flex>
              </Flex>
            )
          })}
        </Flex>
      )}
    </Box>
  )
}

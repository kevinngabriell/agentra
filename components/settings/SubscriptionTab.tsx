"use client"

import { Box, Button, Flex, Grid, Skeleton, Text } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { LuCheck, LuCrown } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import { getCurrentSubscription, type ApiSubscription } from "@/lib/api/subscription"
import { getPlans, formatPlanPrice, formatBillingCycle, type Plan } from "@/lib/plans/plans"
import { startPlanPayment } from "@/components/layout/PlanGate"
import { Toast } from "./ui"
import { fmtDateID } from "@/lib/format"

// Mobile: satu kolom. lg+: tiga kartu paket sejajar; kartu paket aktif mengisi satu baris penuh di atasnya.
const PLAN_COLS = { base: "minmax(0, 1fr)", lg: "repeat(3, minmax(0, 1fr))" } as const

const planTier = (p: { name: string; price_idr: number }) =>
  p.price_idr <= 0 ? 0 : /\b(tim|team)\b/i.test(p.name) ? 2 : 1

export function SubscriptionTab() {
  const [sub, setSub] = useState<ApiSubscription | null>(null)
  const [plans, setPlans] = useState<Plan[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<{ message: string; requestId?: string } | null>(null)
  const [payingId, setPayingId] = useState<string | null>(null)

  const refresh = () => {
    return getCurrentSubscription().then(setSub).catch((err: unknown) => setError(errorInfo(err, "Data langganan belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.")))
  }

  useEffect(() => {
    Promise.all([
      refresh(),
      getPlans().then(setPlans).catch(() => setError((e) => e ?? { message: "Daftar paket belum bisa dimuat. Muat ulang halaman untuk mencoba lagi." })),
    ]).finally(() => setLoading(false))
  }, [])

  async function pay(serviceId: string) {
    setPayingId(serviceId)
    setError(null)
    try {
      await startPlanPayment(sub, serviceId)
      await refresh()
      setPayingId(null)
    } catch (err) {
      setError(errorInfo(err, "Pembayaran belum bisa dibuat"))
      setPayingId(null)
    }
  }

  if (loading) return <Skeleton h="320px" borderRadius="12px" />

  const eff = sub?.effective
  const used = sub?.usage.active_policy_count ?? 0
  const cap = eff?.policy_limit ?? null
  const currentRank = eff ? ({ starter: 0, pro: 1, team: 2 } as const)[eff.tier] : 0

  return (
    <Flex flexDir="column" gap="16px">
      {error && <Toast type="error" message={error.message} requestId={error.requestId} />}

      <Grid templateColumns={PLAN_COLS} gap="16px" alignItems="stretch">
      {sub && eff && (
        <Box gridColumn="1 / -1" bg="white" border="1px solid" borderColor="#CBD5E1" borderRadius="12px" p="20px">
          <Flex align="center" gap="8px" mb="4px">
            <LuCrown size={16} color="#1D4ED8" />
            <Text fontSize="15px" fontWeight="bold" color="#0F172A">Paket {eff.plan_name}</Text>
          </Flex>
          {!eff.in_effect ? (
            <Text fontSize="15px" color="#B45309">
              Paket {sub.plan.name} belum dibayar — akun memakai batas Starter sampai pembayaran selesai.
            </Text>
          ) : eff.tier === "starter" ? (
            <Text fontSize="15px" color="#374151">Gratis, tanpa biaya bulanan.</Text>
          ) : (
            <Text fontSize="15px" color="#374151">
              Aktif sampai {fmtDateID(sub.next_billing_date, { day: "numeric", month: "long", year: "numeric" })}.
            </Text>
          )}
          <Flex mt="12px" align="center" gap="12px">
            <Text fontSize="15px" color="#334155">
              Polis aktif: <b>{used}</b>{cap !== null ? ` / ${cap}` : " (tanpa batas)"}
            </Text>
            {cap !== null && (
              <Box flex="1" maxW="240px" h="6px" bg="#CBD5E1" borderRadius="full" overflow="hidden">
                <Box h="100%" w={`${Math.min(100, (used / cap) * 100)}%`} bg={used >= cap ? "#DC2626" : "#1D4ED8"} />
              </Box>
            )}
          </Flex>
          {sub.pending_payment?.bank_transfer && (
            <Box mt="12px" p="12px" bg="#F8FAFC" border="1px solid" borderColor="#CBD5E1" borderRadius="8px">
              <Text fontSize="15px" fontWeight="bold" color="#0F172A">Transfer ke rekening berikut</Text>
              <Text mt="6px" fontSize="15px" color="#334155">
                {sub.pending_payment.bank_transfer.bank_name} · <b>{sub.pending_payment.bank_transfer.account_number}</b>
              </Text>
              <Text fontSize="15px" color="#334155">a.n. {sub.pending_payment.bank_transfer.account_name}</Text>
              <Text mt="6px" fontSize="15px" color="#334155">
                Nominal: <b>{formatPlanPrice(sub.pending_payment.bank_transfer.amount)}</b>
              </Text>
              <Text fontSize="15px" color="#334155">
                Berita transfer: <b>{sub.pending_payment.bank_transfer.transfer_note}</b>
              </Text>
              <Text mt="8px" fontSize="15px" color="#374151">
                Paket aktif setelah transfer kami konfirmasi secara manual. Tulis berita transfer persis seperti di atas supaya pembayaran mudah dicocokkan.
              </Text>
            </Box>
          )}
        </Box>
      )}

        {plans.map((plan) => {
          const rank = planTier(plan)
          const isCurrent = eff?.in_effect ? plan.plan_id === sub?.plan.plan_id : rank === 0
          const isAwaiting = !eff?.in_effect && plan.plan_id === sub?.plan.plan_id
          const canBuy = rank > 0 && (isAwaiting || rank > currentRank || (rank === currentRank && !isCurrent))
          return (
            <Flex key={plan.plan_id} flexDir="column" bg="white" borderRadius="12px" p="20px" gap="8px"
              border="1px solid" borderColor={isCurrent ? "#1D4ED8" : "#CBD5E1"}>
              <Text fontSize="15px" fontWeight="bold" color="#0F172A">{plan.name}</Text>
              <Text fontSize="15px" color="#374151">{plan.tagline}</Text>
              <Text fontSize="18px" fontWeight="bold" color="#0F172A">
                {formatPlanPrice(plan.price_idr)} <Text as="span" fontSize="15px" fontWeight="normal" color="#475569">{formatBillingCycle(plan.billing_cycle)}</Text>
              </Text>
              <Flex flexDir="column" gap="4px" flex="1" my="4px">
                {plan.features.map((f) => (
                  <Flex key={f.label} gap="6px" align="center">
                    <LuCheck size={13} color="#16A34A" />
                    <Text fontSize="15px" color="#334155">{f.label}</Text>
                  </Flex>
                ))}
              </Flex>
              {isCurrent ? (
                <Button variant="outline" disabled>Paket yang sedang dipakai</Button>
              ) : canBuy ? (
                <Button bg="#0D1B3E" color="white" _hover={{ bg: "#1a2f5c" }}
                  disabled={payingId !== null} onClick={() => pay(plan.plan_id)}>
                  {payingId === plan.plan_id ? "Mohon tunggu…" : isAwaiting ? "Bayar Sekarang" : "Pindah ke Paket Ini"}
                </Button>
              ) : null}
            </Flex>
          )
        })}
      </Grid>
    </Flex>
  )
}

"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Badge, Box, Flex, Skeleton, Text } from "@chakra-ui/react"
import { LuListChecks } from "react-icons/lu"
import { getTasks, setTaskDone, type ApiTask } from "@/lib/api/tasks"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import { TaskRow } from "./TaskRow"

/** Dashboard widget: open tasks due today or overdue. */
export function TodayTasksCard() {
    const [reloadKey, setReloadKey] = useState(0)
    const [error, setError] = useState<{ message: string; requestId?: string } | null>(null)
    const [result, setResult] = useState<{ key: number; items: ApiTask[]; error: { message: string; requestId?: string } | null } | null>(null)

    useEffect(() => {
        let cancelled = false
        getTasks({ status: "open", due: "today_overdue", limit: 8 })
            .then((r) => { if (!cancelled) setResult({ key: reloadKey, items: r.items, error: null }) })
            .catch((err: unknown) => { if (!cancelled) setResult({ key: reloadKey, items: [], error: errorInfo(err, "Data tugas belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") }) })
        return () => { cancelled = true }
    }, [reloadKey])

    const loading = result?.key !== reloadKey
    const items = loading ? [] : result?.items ?? []
    const shownError = error ?? result?.error ?? null

    async function complete(t: ApiTask) {
        setError(null)
        try { await setTaskDone(t.task_id, true); setReloadKey((k) => k + 1) }
        catch (err: unknown) { setError(errorInfo(err, "Gagal memperbarui tugas")) }
    }

    return (
        <Box bg="white" borderRadius="16px" border="1px solid" borderColor="#CBD5E1" overflow="hidden">
            <Flex px="24px" py="20px" align="center" gap="12px" flexWrap="wrap" borderBottom="1px solid" borderColor="#E2E8F0">
                <LuListChecks size={24} color="#1E3A8A" aria-hidden="true" />
                <Text as="h2" color="#0D1B3E" fontSize="17px" fontWeight="bold" flex="1">Tugas Saya Hari Ini</Text>
                {!loading && <Badge px="12px" py="2px" borderRadius="full" fontSize="15px" fontWeight="bold" bg="#DBEAFE" color="#1E3A8A">{items.length}</Badge>}
                <Link href="/agentra/tasks" style={{ fontSize: "15px", color: "#0B5A8A", fontWeight: 700, textDecoration: "underline" }}>Lihat semua</Link>
            </Flex>
            <Box px="24px" pb="8px">
                {shownError && <ErrorAlert status="error" message={shownError.message} requestId={shownError.requestId} />}
                {loading ? <Skeleton h="60px" mt="12px" borderRadius="8px" /> : items.length === 0 ? (
                    <Text color="#374151" fontSize="15px" py="20px">Tidak ada tugas untuk hari ini. 🎉</Text>
                ) : items.map((t) => <TaskRow key={t.task_id} task={t} onToggle={complete} />)}
            </Box>
        </Box>
    )
}

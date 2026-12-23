"use client"

import { useEffect, useState } from "react"
import { Box, Button, Flex, Skeleton, Text } from "@chakra-ui/react"
import { LuListChecks, LuPlus } from "react-icons/lu"
import { getAccessToken } from "@/lib/auth/session"
import { deleteTask, getTasks, setTaskDone, type ApiTask } from "@/lib/api/tasks"
import { errorMessage } from "@/lib/api/client"
import { TaskDialog, type TaskLink } from "./TaskDialog"
import { TaskRow } from "./TaskRow"
import { useConfirm } from "@/components/ui/confirm-dialog"

/** "Tugas" card for the customer, policy and claim detail pages: open tasks tied to that record. */
export function TasksPanel({ link }: { link: TaskLink }) {
    const { confirm, dialog: confirmDialog } = useConfirm()
    const [reloadKey, setReloadKey] = useState(0)
    const [dialog, setDialog] = useState<{ task?: ApiTask } | null>(null)
    const [showDone, setShowDone] = useState(false)
    const [actionError, setActionError] = useState<string | null>(null)
    const { customer_id, policy_id, claim_id } = link
    const key = `${JSON.stringify({ customer_id, policy_id, claim_id })}|${reloadKey}`
    // Tasks being toggled right now: a second click on the same row must not flip it back (FF-45).
    const [busyIds, setBusyIds] = useState<Set<string>>(new Set())
    const [result, setResult] = useState<{ key: string; open: ApiTask[]; done: ApiTask[]; error: string | null } | null>(null)

    useEffect(() => {
        const token = getAccessToken()
        if (!token) return
        const scope = { customer_id, policy_id, claim_id }
        let cancelled = false
        Promise.all([
            getTasks(token, { ...scope, status: "open", limit: 100 }),
            getTasks(token, { ...scope, status: "done", limit: 10 }),
        ])
            .then(([open, done]) => { if (!cancelled) setResult({ key, open: open.items, done: done.items, error: null }) })
            .catch((err: unknown) => { if (!cancelled) setResult({ key, open: [], done: [], error: errorMessage(err, "Data tugas belum bisa dibuka. Periksa sinyal internet, lalu coba lagi.") }) })
        return () => { cancelled = true }
    }, [key, customer_id, policy_id, claim_id])

    const loading = result?.key !== key
    const open = loading ? [] : result?.open ?? []
    const done = loading ? [] : result?.done ?? []

    async function toggle(t: ApiTask) {
        const token = getAccessToken()
        if (!token) return
        if (busyIds.has(t.task_id)) return
        setActionError(null)
        setBusyIds((prev) => new Set(prev).add(t.task_id))
        try { await setTaskDone(token, t.task_id, t.status === "open"); setReloadKey((k) => k + 1) }
        catch (err: unknown) { setActionError(errorMessage(err, "Gagal memperbarui tugas")) }
        finally { setBusyIds((prev) => { const next = new Set(prev); next.delete(t.task_id); return next }) }
    }

    async function remove(t: ApiTask) {
        const token = getAccessToken()
        if (!token) return
        if (!(await confirm({ title: `Hapus tugas "${t.title}"?`, confirmLabel: "Hapus", danger: true }))) return
        setActionError(null)
        try { await deleteTask(token, t.task_id); setReloadKey((k) => k + 1) }
        catch (err: unknown) { setActionError(errorMessage(err, "Gagal menghapus tugas")) }
    }

    return (
        <Box id="tugas" bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" overflow="hidden" scrollMarginTop="80px">
      {confirmDialog}
            <Flex justify="space-between" align="center" px="24px" pt="20px" pb="8px" gap="12px" flexWrap="wrap">
                <Flex gap="10px" align="center">
                    <Box p="8px" bg="#EFF6FF" borderRadius="8px" color="#1D4ED8"><LuListChecks size={18} /></Box>
                    <Flex flexDir="column">
                        <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Tugas</Text>
                        <Text color="#5D6D7E" fontSize="15px">{loading ? "Memuat..." : `${open.length} tugas terbuka`}</Text>
                    </Flex>
                </Flex>
                <Button size="sm" bg="#0D1B3E" color="white" gap="6px" fontSize="15px" _hover={{ bg: "#1A2F5C" }} onClick={() => setDialog({})}>
                    <LuPlus size={14} /> Tambah Tugas
                </Button>
            </Flex>

            <Box px="24px" pb="16px">
                {open.length >= 100 && <Text color="#92400E" fontSize="14px" role="status" py="4px">Hanya 100 tugas terbuka pertama yang ditampilkan.</Text>}
                {(result?.error || actionError) && <Text color="#DC2626" fontSize="15px" role="alert" py="8px">{actionError ?? result?.error}</Text>}
                {loading ? <Skeleton h="60px" borderRadius="8px" /> : open.length === 0 ? (
                    <Text color="#64748B" fontSize="15px" py="12px">Belum ada tugas terbuka.</Text>
                ) : open.map((t) => (
                    <TaskRow key={t.task_id} task={t} showLink={false} busy={busyIds.has(t.task_id)} onToggle={toggle} onEdit={(x) => setDialog({ task: x })} onDelete={remove} />
                ))}
                {done.length > 0 && (
                    <>
                        <Box as="button" fontSize="15px" color="#1D4ED8" mt="8px" onClick={() => setShowDone((v) => !v)}>
                            {showDone ? "Sembunyikan" : "Tampilkan"} tugas selesai ({done.length})
                        </Box>
                        {showDone && done.map((t) => <TaskRow key={t.task_id} task={t} showLink={false} busy={busyIds.has(t.task_id)} onToggle={toggle} onDelete={remove} />)}
                    </>
                )}
            </Box>

            {dialog && (
                <TaskDialog task={dialog.task} link={link} onClose={() => setDialog(null)}
                    onSaved={() => { setDialog(null); setReloadKey((k) => k + 1) }} />
            )}
        </Box>
    )
}

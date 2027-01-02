"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { Button, Dialog, Flex, Portal, Text } from "@chakra-ui/react"
import { LuPencil } from "react-icons/lu"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import { updatePolicy } from "@/lib/api/policies"
import { getSubAgent } from "@/lib/api/sub-agents"
import { SubAgentSelect, subAgentLabel } from "./SubAgentSelect"
import { OpenOnMount } from "@/components/ui/open-on-mount"

/** The policy's sub-agent (or "Langsung") with a dialog to change it. */
export function PolicySubAgent({ policyId, subAgentId, onChanged }: {
    policyId: string
    subAgentId: string | null | undefined
    /** Called after the change is saved so the page can reload the policy. */
    onChanged: () => void | Promise<void>
}) {
    const current = subAgentId ?? ""
    const [name, setName] = useState<{ id: string; label: string } | null>(null)
    const [open, setOpen] = useState(false)
    const [value, setValue] = useState(current)
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<{ message: string; requestId?: string } | null>(null)

    useEffect(() => {
        if (!current) return
        let cancelled = false
        getSubAgent(current)
            .then((a) => { if (!cancelled) setName({ id: current, label: subAgentLabel(a) }) })
            .catch(() => { if (!cancelled) setName({ id: current, label: "Sub-agen tidak dikenal" }) })
        return () => { cancelled = true }
    }, [current])

    async function save() {
        setSaving(true); setError(null)
        try {
            await updatePolicy(policyId, { issuing_agent_id: value })
            await onChanged()
            setOpen(false)
        } catch (err) {
            setError(errorInfo(err, "Gagal mengubah sub-agen"))
        } finally {
            setSaving(false)
        }
    }

    return (
        <>
            <Flex align="center" gap="8px" flexWrap="wrap">
                {current ? (
                    <Link href={`/agentra/sub-agents/${encodeURIComponent(current)}`} style={{ textDecoration: "none" }}>
                        <Text color="#1D4ED8" fontSize="15px">{name?.id === current ? name.label : "Memuat..."}</Text>
                    </Link>
                ) : (
                    <Text color="#1C2833" fontSize="15px">Langsung</Text>
                )}
                <Button size="xs" variant="ghost" color="#64748B" gap="4px" aria-label="Ubah sub-agen"
                    onClick={() => { setValue(current); setError(null); setOpen(true) }}>
                    <LuPencil size={12} /> Ubah
                </Button>
            </Flex>

            {open && (
                <OpenOnMount>{(shown) => (
                <Dialog.Root open={shown} onOpenChange={(d) => { if (!d.open && !saving) setOpen(false) }}>
                    <Portal>
                    <Dialog.Backdrop bg="rgba(0,0,0,0.25)" zIndex={1500} />
                    <Dialog.Positioner zIndex={1501}>
                        <Dialog.Content bg="white" borderRadius="12px" maxW="440px" w="92vw" shadow="xl">
                            <Dialog.Header px="24px" pt="24px" pb="0">
                                <Dialog.Title color="#1C2833" fontSize="15px" fontWeight="bold">Ubah Sub-Agen Polis</Dialog.Title>
                            </Dialog.Header>
                            <Dialog.Body px="24px" py="16px">
                                <Flex flexDir="column" gap="10px">
                                    <SubAgentSelect value={value} onChange={setValue} />
                                    <Text color="#64748B" fontSize="13px">
                                        Komisi polis yang masih berstatus pending akan dihitung ulang dengan bagi hasil sub-agen yang baru.
                                    </Text>
                                    {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
                                </Flex>
                            </Dialog.Body>
                            <Dialog.Footer px="24px" pb="24px" pt="8px" gap="8px">
                                <Button flex="1" variant="outline" bg="white" borderColor="#E2E8F0" color="#374151" fontSize="15px" borderRadius="8px"
                                    _hover={{ bg: "#F1F5F9" }} disabled={saving} onClick={() => setOpen(false)}>Batal</Button>
                                <Button flex="1" bg="#0D1B3E" color="white" fontSize="15px" borderRadius="8px" _hover={{ bg: "#1A2F5C" }}
                                    loading={saving} loadingText="Menyimpan..." disabled={value === current} onClick={save}>Simpan</Button>
                            </Dialog.Footer>
                        </Dialog.Content>
                    </Dialog.Positioner>
                    </Portal>
                </Dialog.Root>
                )}</OpenOnMount>
            )}
        </>
    )
}

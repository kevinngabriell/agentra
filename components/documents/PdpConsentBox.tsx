"use client"

import { Box, Checkbox, Text } from "@chakra-ui/react"
import { fmtDateID } from "@/lib/format"

// KTP, NPWP, NIB and akta are personal data (UU PDP No. 27/2022). The agent records that the customer
// was told why the document is collected and agreed. Once recorded, the box stays checked and locked.
export function PdpConsentBox({ checked, onChange, recordedAt }: { checked: boolean; onChange: (v: boolean) => void; recordedAt?: string | null }) {
    const locked = !!recordedAt
    return (
        <Box w="100%" textAlign="left" border="1px solid" borderColor={checked ? "#BBF7D0" : "#E2E8F0"}
            bg={checked ? "#F0FDF4" : "#F8FAFC"} borderRadius="10px" p="12px">
            <Checkbox.Root size="sm" checked={checked} disabled={locked} alignItems="flex-start"
                onCheckedChange={(e) => onChange(e.checked === true)}>
                <Checkbox.HiddenInput />
                <Checkbox.Control />
                <Checkbox.Label fontSize="13px" color="#1C2833" lineHeight="1.5">
                    Nasabah sudah diberi tahu dan menyetujui pengumpulan dokumen identitas ini untuk verifikasi (KYC APU-PPT).
                </Checkbox.Label>
            </Checkbox.Root>
            <Text fontSize="12px" color="#64748B" lineHeight="1.5" mt="8px">
                Disimpan di penyimpanan privat terenkripsi, hanya diakses tim berwenang, dan dihapus sesuai kebijakan retensi.
                Nasabah berhak meminta akses, koreksi, atau penghapusan data.
            </Text>
            {locked && <Text fontSize="12px" color="#16A34A" fontWeight="medium" mt="6px">Persetujuan tercatat {fmtDateID(recordedAt)}</Text>}
        </Box>
    )
}

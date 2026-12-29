"use client"

import { useCallback, useEffect, useState } from "react"
import { Box, Button, Field, Flex, Input, Skeleton, Table, Text } from "@chakra-ui/react"
import { LuDownload, LuPencil, LuPlus, LuTrash2, LuUpload } from "react-icons/lu"
import { errorInfo, saveBlob } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import {
    BAND_KEY_HINTS, TARIFF_TYPE_LABELS, deleteOccupation, deleteTariffBand, downloadOccupationTemplate, getOccupations, getTariffBands, importOccupationFile,
    saveOccupation, saveTariffBand,
    type Occupation, type TariffBand, type TariffType,
} from "@/lib/api/tariffs"
import { FormDialog, FormField, FormRow } from "@/components/ui/form-dialog"
import { FIELD_LABEL } from "@/components/ui/styles"
import { SearchSelect } from "@/components/ui/search-select"
import { CLAIM_INPUT } from "@/components/claims/fields"
import { useConfirm } from "@/components/ui/confirm-dialog"

const TH = { px: "16px", py: "12px", fontSize: "14px", fontWeight: "bold", color: "#374151", bg: "#F1F5F9", textAlign: "start" } as const
const TD = { px: "16px", py: "12px", fontSize: "15px", color: "#111827", borderColor: "#E2E8F0", verticalAlign: "middle" } as const
const BTN_OUT = { variant: "outline", h: "40px", px: "12px", fontSize: "14px", color: "#111827", borderColor: "#94A3B8", gap: "6px" } as const
const BTN_DEL = { variant: "outline", h: "40px", px: "12px", fontSize: "14px", color: "#B91C1C", borderColor: "#FCA5A5", gap: "6px" } as const

const CARD = { bg: "white", borderRadius: "16px", border: "1px solid", borderColor: "#CBD5E1", p: "24px" } as const

function OccupationDialog({ editing, onClose, onSaved }: { editing: Occupation | null; onClose: () => void; onSaved: () => void }) {
    const [f, setF] = useState({ code: editing?.code ?? "", description: editing?.description ?? "", tariff_class: editing?.tariff_class ?? "", notes: editing?.notes ?? "" })
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<{ message: string; requestId?: string } | null>(null)
    const [errors, setErrors] = useState<Record<string, string | undefined>>({})
    async function submit() {
        const fe: Record<string, string | undefined> = {}
        if (!f.code.trim()) fe.code = "Kode dan deskripsi wajib diisi"
        if (!f.description.trim()) fe.description = "Kode dan deskripsi wajib diisi"
        if (Object.keys(fe).length > 0) { setErrors(fe); return }
        setErrors({})
        setSaving(true); setError(null)
        try { await saveOccupation(editing?.occupation_id ?? null, { code: f.code.trim(), description: f.description.trim(), tariff_class: f.tariff_class.trim() || null, notes: f.notes.trim() || null }); onSaved() }
        catch (err) { setError(errorInfo(err, "Belum bisa disimpan")); setSaving(false) }
    }
    return (
        <FormDialog title={editing ? `Ubah okupasi ${editing.code}` : "Tambah kode okupasi"} saving={saving} error={error} onClose={onClose} onSubmit={submit}>
            <FormRow>
                <Field.Root required invalid={!!errors.code}>
                    <Field.Label {...FIELD_LABEL}>Kode <Field.RequiredIndicator /></Field.Label>
                    <Input {...CLAIM_INPUT} maxLength={40} placeholder="Contoh: 101" value={f.code} onChange={(e) => { setF({ ...f, code: e.target.value }); if (errors.code) setErrors((p) => ({ ...p, code: undefined })) }} />
                    {errors.code && <Field.ErrorText fontSize="14px">{errors.code}</Field.ErrorText>}
                </Field.Root>
                <FormField label="Kelas tarif" hint="Opsional: rentang tarif bisa diisi per kelas, bukan per kode"><Input {...CLAIM_INPUT} maxLength={40} placeholder="Contoh: Kelas 1" value={f.tariff_class} onChange={(e) => setF({ ...f, tariff_class: e.target.value })} /></FormField>
            </FormRow>
            <Field.Root required invalid={!!errors.description}>
                <Field.Label {...FIELD_LABEL}>Deskripsi <Field.RequiredIndicator /></Field.Label>
                <Input {...CLAIM_INPUT} maxLength={300} placeholder="Contoh: Gedung perkantoran" value={f.description} onChange={(e) => { setF({ ...f, description: e.target.value }); if (errors.description) setErrors((p) => ({ ...p, description: undefined })) }} />
                {errors.description && <Field.ErrorText fontSize="14px">{errors.description}</Field.ErrorText>}
            </Field.Root>
            <FormField label="Catatan"><Input {...CLAIM_INPUT} maxLength={300} placeholder="Opsional" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></FormField>
        </FormDialog>
    )
}

function BandDialog({ editing, onClose, onSaved }: { editing: TariffBand | null; onClose: () => void; onSaved: () => void }) {
    const s = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v))
    const [f, setF] = useState({ type: (editing?.tariff_type ?? "property") as TariffType, key: editing?.band_key ?? "", description: editing?.description ?? "",
        min: s(editing?.rate_min), max: s(editing?.rate_max), discount: s(editing?.discount_max_percent) })
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState<{ message: string; requestId?: string } | null>(null)
    const [errors, setErrors] = useState<Record<string, string | undefined>>({})
    const n = (v: string) => (v.trim() === "" ? null : Number(v.replace(",", ".")))
    async function submit() {
        if (!f.key.trim()) { setErrors({ key: "Kunci rentang wajib diisi" }); return }
        setErrors({})
        setSaving(true); setError(null)
        try {
            await saveTariffBand(editing?.band_id ?? null, { tariff_type: f.type, band_key: f.key.trim(), description: f.description.trim() || null,
                rate_min: n(f.min), rate_max: n(f.max), discount_max_percent: n(f.discount) })
            onSaved()
        } catch (err) { setError(errorInfo(err, "Belum bisa disimpan")); setSaving(false) }
    }
    return (
        <FormDialog title={editing ? "Ubah rentang tarif" : "Tambah rentang tarif"} saving={saving} error={error} onClose={onClose} onSubmit={submit}>
            <FormField label="Jenis tarif"><SearchSelect value={f.type} onChange={(v) => setF({ ...f, type: v as TariffType })}
                options={(Object.entries(TARIFF_TYPE_LABELS) as [TariffType, string][]).map(([value, label]) => ({ value, label }))} /></FormField>
            <Field.Root required invalid={!!errors.key}>
                <Field.Label {...FIELD_LABEL}>Kunci <Field.RequiredIndicator /></Field.Label>
                <Input {...CLAIM_INPUT} maxLength={100} placeholder="Contoh: 2976:I" value={f.key} onChange={(e) => { setF({ ...f, key: e.target.value }); if (errors.key) setErrors((p) => ({ ...p, key: undefined })) }} />
                {errors.key
                    ? <Field.ErrorText fontSize="14px">{errors.key}</Field.ErrorText>
                    : <Field.HelperText fontSize="14px" color="#475569">{`Format: ${BAND_KEY_HINTS[f.type]}`}</Field.HelperText>}
            </Field.Root>
            <FormRow>
                <FormField label="Rate minimum (‰)"><Input {...CLAIM_INPUT} inputMode="decimal" placeholder="Contoh: 1,5" value={f.min} onChange={(e) => setF({ ...f, min: e.target.value.replace(/[^\d.,]/g, "") })} /></FormField>
                <FormField label="Rate maksimum (‰)"><Input {...CLAIM_INPUT} inputMode="decimal" placeholder="Contoh: 3" value={f.max} onChange={(e) => setF({ ...f, max: e.target.value.replace(/[^\d.,]/g, "") })} /></FormField>
            </FormRow>
            {f.type === "motor" && <Text fontSize="15px" color="#475569">Tarif kendaraan ditulis dalam ‰ (2,5% = 25‰).</Text>}
            <FormRow>
                <FormField label="Diskon maksimum (%)"><Input {...CLAIM_INPUT} inputMode="decimal" placeholder="Contoh: 20" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value.replace(/[^\d.,]/g, "") })} /></FormField>
                <FormField label="Keterangan"><Input {...CLAIM_INPUT} maxLength={300} placeholder="Sumber: surat edaran OJK" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></FormField>
            </FormRow>
        </FormDialog>
    )
}

/** Settings → Tarif & Okupasi: the company's occupation codes and the regulator tariff bands used for rate warnings. */
export function TariffsTab() {
    const [occ, setOcc] = useState<Occupation[] | null>(null)
    const [bands, setBands] = useState<TariffBand[] | null>(null)
    const [search, setSearch] = useState("")
    const [error, setError] = useState<{ message: string; requestId?: string } | null>(null)
    const [notice, setNotice] = useState<string | null>(null)
    const [importing, setImporting] = useState(false)
    // Client-side size check on the chosen file; shown under the import button, not in the error box.
    const [importError, setImportError] = useState<string | null>(null)
    const [dialog, setDialog] = useState<null | { occ: Occupation | null } | { band: TariffBand | null }>(null)
    const { confirm, dialog: confirmDialog } = useConfirm()

    const load = useCallback(() => {
        getOccupations().then(setOcc).catch((err) => setError(errorInfo(err, "Daftar jenis usaha belum bisa dibuka")))
        getTariffBands().then(setBands).catch((err) => setError(errorInfo(err, "Daftar tarif belum bisa dibuka")))
    }, [])
    useEffect(() => { load() }, [load])
    const saved = () => { setDialog(null); load() }

    async function importFile(file: File | undefined) {
        if (!file) return
        setImportError(null)
        if (file.size > 5 * 1024 * 1024) { setImportError("File terlalu besar. Maksimal 5 MB."); return }
        setImporting(true)
        try { await doImport(file) } finally { setImporting(false) }
    }

    async function doImport(file: File) {
        try {
            const res = await importOccupationFile(file)
            setNotice(`${res.imported} kode okupasi diimpor.`); load()
        } catch (err) { setError(errorInfo(err, "File belum bisa dimasukkan")) }
    }

    async function getTemplate() {
        try {
            const { blob, filename } = await downloadOccupationTemplate("xlsx")
            saveBlob(blob, filename)
        } catch (err) { setError(errorInfo(err, "Gagal mengunduh template")) }
    }

    async function removeOcc(o: Occupation) {
        if (!(await confirm({ title: `Hapus ${o.code}?`, danger: true, confirmLabel: "Hapus" }))) return
        try { await deleteOccupation(o.occupation_id); load() } catch (err) { setError(errorInfo(err, "Belum bisa dihapus")) }
    }
    async function removeBand(b: TariffBand) {
        if (!(await confirm({ title: `Hapus ${b.band_key}?`, danger: true, confirmLabel: "Hapus" }))) return
        try { await deleteTariffBand(b.band_id); load() } catch (err) { setError(errorInfo(err, "Belum bisa dihapus")) }
    }

    const q = search.trim().toLowerCase()
    const shownOcc = (occ ?? []).filter((o) => !q || `${o.code} ${o.description} ${o.tariff_class ?? ""}`.toLowerCase().includes(q))

    return (
        <Flex flexDir="column" gap="20px">
            <Text fontSize="15px" color="#1F2937" maxW="820px" lineHeight="1.5">
                Isi daftar tarif dari surat edaran resmi yang berlaku. Agentra tidak membawa angka tarif sendiri, jadi peringatan &ldquo;tarif terlalu rendah / terlalu tinggi&rdquo; hanya seakurat daftar yang Anda isi di sini.
            </Text>
            {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}
            {notice && <Text color="#166534" fontSize="15px">{notice}</Text>}

            <Box {...CARD}>
                <Flex justify="space-between" align="center" mb="12px" gap="8px" flexWrap="wrap">
                    <Text as="h2" fontSize="18px" fontWeight="bold" color="#0D1B3E">Daftar Kode Okupasi ({occ?.length ?? 0})</Text>
                    <Flex gap="8px" flexWrap="wrap">
                        <Button variant="outline" h="44px" px="16px" fontSize="15px" color="#111827" borderColor="#94A3B8" gap="6px" onClick={getTemplate}><LuDownload size={16} /> Unduh template Excel</Button>
                        <Button as="label" variant="outline" h="44px" px="16px" fontSize="15px" cursor="pointer" color="#111827" borderColor="#94A3B8" gap="6px">
                            <LuUpload size={16} /> {importing ? "Mengimpor…" : "Impor dari file Excel"}
                            <input type="file" accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden disabled={importing} onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = "" }} />
                        </Button>
                        <Button h="44px" px="16px" fontSize="15px" bg="#0D1B3E" color="white" gap="6px" onClick={() => setDialog({ occ: null })}><LuPlus size={16} /> Tambah</Button>
                    </Flex>
                </Flex>
                {importError && <Field.Root invalid mb="8px"><Field.ErrorText fontSize="14px">{importError}</Field.ErrorText></Field.Root>}
                <Input {...CLAIM_INPUT} mb="8px" placeholder="Ketik untuk mencari kode atau nama" value={search} onChange={(e) => { setSearch(e.target.value); setImportError(null) }} />
                {!occ ? <Skeleton h="60px" /> : shownOcc.length === 0 ? (
                    <Box fontSize="15px" color="#475569">
                        <Text>Belum ada data. Anda bisa mengisinya satu per satu dengan tombol Tambah, atau memasukkan banyak sekaligus dari file Excel (.xlsx).</Text>
                        <Text mt="8px">Kolom file Excel (baris pertama harus header):</Text>
                        <Box as="ul" pl="20px" mt="4px">
                            <li><b>Kode</b> (wajib): kode okupasi dari surat edaran tarif.</li>
                            <li><b>Deskripsi</b> (wajib): nama jenis usaha atau pekerjaan.</li>
                            <li><b>Kelas</b> (opsional): kelas tarif, misalnya I, II, atau III.</li>
                            <li><b>Catatan</b> (opsional): keterangan tambahan.</li>
                        </Box>
                        <Text mt="8px">Unduh template Excel di atas untuk format kolom yang benar. Impor juga menerima CSV. Baris yang Kode atau Deskripsinya kosong akan menghentikan impor dan nomor barisnya ditampilkan.</Text>
                    </Box>
                ) : (
                    <Box maxH="420px" overflow="auto" border="1px solid" borderColor="#CBD5E1" borderRadius="10px">
                        <Table.Root minW="640px" size="md" stickyHeader>
                            <Table.Header>
                                <Table.Row>
                                    <Table.ColumnHeader {...TH}>Kode</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH}>Okupasi</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH}>Kelas Tarif</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH} textAlign="end">Tindakan</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {shownOcc.map((o) => (
                                    <Table.Row key={o.occupation_id}>
                                        <Table.Cell {...TD} fontWeight="semibold">{o.code}</Table.Cell>
                                        <Table.Cell {...TD}>{o.description}</Table.Cell>
                                        <Table.Cell {...TD}>{o.tariff_class || "—"}</Table.Cell>
                                        <Table.Cell {...TD}>
                                            <Flex gap="8px" justify="flex-end">
                                                <Button {...BTN_OUT} onClick={() => setDialog({ occ: o })}><LuPencil size={16} /> Ubah</Button>
                                                <Button {...BTN_DEL} onClick={() => removeOcc(o)}><LuTrash2 size={16} /> Hapus</Button>
                                            </Flex>
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}
            </Box>

            <Box {...CARD}>
                <Flex justify="space-between" align="center" mb="12px">
                    <Text as="h2" fontSize="18px" fontWeight="bold" color="#0D1B3E">Daftar Batas Tarif ({bands?.length ?? 0})</Text>
                    <Button h="44px" px="16px" fontSize="15px" bg="#0D1B3E" color="white" gap="6px" onClick={() => setDialog({ band: null })}><LuPlus size={16} /> Tambah</Button>
                </Flex>
                {!bands ? <Skeleton h="60px" /> : bands.length === 0 ? <Text fontSize="15px" color="#475569">Belum ada data. Tekan Tambah untuk mengisi.</Text> : (
                    <Box overflowX="auto" border="1px solid" borderColor="#CBD5E1" borderRadius="10px">
                        <Table.Root minW="820px" size="md">
                            <Table.Header>
                                <Table.Row>
                                    <Table.ColumnHeader {...TH}>Kunci</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH}>Jenis Tarif</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH} textAlign="end">Rate Min (‰)</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH} textAlign="end">Rate Maks (‰)</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH} textAlign="end">Diskon Maks</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH}>Keterangan</Table.ColumnHeader>
                                    <Table.ColumnHeader {...TH} textAlign="end">Tindakan</Table.ColumnHeader>
                                </Table.Row>
                            </Table.Header>
                            <Table.Body>
                                {bands.map((b) => (
                                    <Table.Row key={b.band_id}>
                                        <Table.Cell {...TD} fontWeight="semibold">{b.band_key}</Table.Cell>
                                        <Table.Cell {...TD}>{TARIFF_TYPE_LABELS[b.tariff_type]}</Table.Cell>
                                        <Table.Cell {...TD} textAlign="end">{b.rate_min ?? "—"}</Table.Cell>
                                        <Table.Cell {...TD} textAlign="end">{b.rate_max ?? "—"}</Table.Cell>
                                        <Table.Cell {...TD} textAlign="end">{b.discount_max_percent !== null ? `${b.discount_max_percent}%` : "—"}</Table.Cell>
                                        <Table.Cell {...TD}>{b.description || "—"}</Table.Cell>
                                        <Table.Cell {...TD}>
                                            <Flex gap="8px" justify="flex-end">
                                                <Button {...BTN_OUT} onClick={() => setDialog({ band: b })}><LuPencil size={16} /> Ubah</Button>
                                                <Button {...BTN_DEL} onClick={() => removeBand(b)}><LuTrash2 size={16} /> Hapus</Button>
                                            </Flex>
                                        </Table.Cell>
                                    </Table.Row>
                                ))}
                            </Table.Body>
                        </Table.Root>
                    </Box>
                )}
                <Text mt="8px" fontSize="15px" color="#475569">Kategori kendaraan dihitung dari nilai: 1 ≤ 125 jt, 2 ≤ 200 jt, 3 ≤ 400 jt, 4 ≤ 800 jt, 5 di atasnya.</Text>
            </Box>

            {dialog && "occ" in dialog && <OccupationDialog editing={dialog.occ} onClose={() => setDialog(null)} onSaved={saved} />}
            {dialog && "band" in dialog && <BandDialog editing={dialog.band} onClose={() => setDialog(null)} onSaved={saved} />}
            {confirmDialog}
        </Flex>
    )
}


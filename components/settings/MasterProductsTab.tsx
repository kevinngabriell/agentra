"use client"

import { Box, Button, Dialog, Field, Flex, Input, Portal, Skeleton, Switch, Table, Text } from "@chakra-ui/react"
import { useEffect, useState } from "react"
import { LuPencil, LuTrash2, LuPlus } from "react-icons/lu"
import { invalidateProductOptions } from "@/lib/hooks/useProductOptions"
import { errorInfo } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import { SearchSelect } from "@/components/ui/search-select"
import { getInsurers, type ApiInsurer } from "@/lib/api/insurers"
import {
  getMasterProducts,
  createMasterProduct,
  updateMasterProduct,
  deleteMasterProduct,
  getProductTypes,
  type ApiMasterProduct,
  type ApiProductTypeInfo,
  type ApiProductTypeCode,
} from "@/lib/api/master-products"
import { lbl, TH, TD, BTN_OUT, BTN_DEL, DataTable, Toast } from "./ui"

const EMPTY_PRODUCT_FORM = { insurer_id: "", product_code: "", product_name: "", product_type: "" as ApiProductTypeCode | "", commission_rate: "", default_tax_rate: "2.5", policy_prefixes: "" }

type ProductForm = typeof EMPTY_PRODUCT_FORM
type ProductFormErrors = Partial<Record<keyof ProductForm, string>>

/** Hapus error dari field yang nilainya berubah, supaya pesan merah hilang begitu field diisi. */
function withErrorsCleared(prevForm: ProductForm, nextForm: ProductForm, prevErrors: ProductFormErrors): ProductFormErrors {
  const next = { ...prevErrors }
  for (const key of Object.keys(nextForm) as (keyof ProductForm)[]) {
    if (prevForm[key] !== nextForm[key]) delete next[key]
  }
  return next
}

/** Kosong, atau angka 0–100. Input di luar rentang ditolak saat mengetik, sehingga tidak bisa melewati 100%. */
function isPercentInput(value: string): boolean {
  if (value === "") return true
  const n = Number(value)
  return !Number.isNaN(n) && n >= 0 && n <= 100
}

function validateProductForm(form: ProductForm): ProductFormErrors {
  const errors: ProductFormErrors = {}
  if (!form.insurer_id) errors.insurer_id = "Perusahaan asuransi wajib dipilih"
  const code = form.product_code.trim()
  if (!code) errors.product_code = "Kode produk wajib diisi"
  else if (!/^[a-z0-9_-]+$/.test(code)) errors.product_code = "Hanya huruf kecil, angka, - dan _ tanpa spasi"
  if (!form.product_name.trim()) errors.product_name = "Nama produk wajib diisi"
  if (!form.product_type) errors.product_type = "Jenis produk wajib dipilih"
  const commission = form.commission_rate.trim()
  if (!commission) errors.commission_rate = "Komisi wajib diisi"
  else if (isNaN(Number(commission)) || Number(commission) < 0 || Number(commission) > 100) errors.commission_rate = "Harus 0 - 100"
  const tax = form.default_tax_rate.trim()
  if (tax && (isNaN(Number(tax)) || Number(tax) < 0 || Number(tax) > 100)) errors.default_tax_rate = "Harus 0 - 100"
  const prefixes = form.policy_prefixes.trim()
  if (prefixes && !/^[^,\s]+(\s*,\s*[^,\s]+)*$/.test(prefixes)) errors.policy_prefixes = "Pisahkan dengan koma, contoh: 01,08,88"
  return errors
}

function ProductFormFields({
  form,
  errors,
  types,
  insurers,
  onChange,
}: {
  form: ProductForm
  errors: ProductFormErrors
  types: ApiProductTypeInfo[]
  insurers: ApiInsurer[]
  onChange: (f: ProductForm) => void
}) {
  return (
    <Flex flexDir="column" gap="16px">
      <Field.Root required invalid={!!errors.insurer_id}>
        <Field.Label {...lbl}>Perusahaan asuransi <Field.RequiredIndicator /></Field.Label>
        <SearchSelect
          value={form.insurer_id}
          onChange={(v) => onChange({ ...form, insurer_id: v })}
          placeholder="Pilih perusahaan asuransi"
          invalid={!!errors.insurer_id}
          options={[...insurers].sort((a, b) => a.name.localeCompare(b.name)).map((i) => ({ value: i.insurer_id, label: i.name }))}
        />
        {errors.insurer_id
          ? <Field.ErrorText fontSize="15px">{errors.insurer_id}</Field.ErrorText>
          : <Field.HelperText fontSize="15px" color="#475569">Komisi berlaku untuk perusahaan ini</Field.HelperText>}
      </Field.Root>
      <Field.Root required invalid={!!errors.product_type}>
        <Field.Label {...lbl}>Jenis asuransi <Field.RequiredIndicator /></Field.Label>
        <SearchSelect
          value={form.product_type}
          onChange={(v) => onChange({ ...form, product_type: v as ApiProductTypeCode | "" })}
          placeholder="Pilih jenis asuransi"
          invalid={!!errors.product_type}
          options={types.map((t) => ({ value: t.product_type, label: t.label }))}
        />
        {errors.product_type
          ? <Field.ErrorText fontSize="15px">{errors.product_type}</Field.ErrorText>
          : <Field.HelperText fontSize="15px" color="#475569">Menentukan isian yang muncul pada polis, misalnya kelas bangunan untuk asuransi kebakaran</Field.HelperText>}
      </Field.Root>
      <Flex gap="12px">
        <Field.Root required flex="1" invalid={!!errors.product_code}>
          <Field.Label {...lbl}>Kode produk <Field.RequiredIndicator /></Field.Label>
          <Input fontSize="15px" color="#1C2833" maxLength={50} placeholder="kebakaran" value={form.product_code}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...form, product_code: e.target.value.toLowerCase() })} />
          {errors.product_code
            ? <Field.ErrorText fontSize="15px">{errors.product_code}</Field.ErrorText>
            : <Field.HelperText fontSize="15px" color="#475569">Huruf kecil, tanpa spasi. Contoh: kebakaran</Field.HelperText>}
        </Field.Root>
        <Field.Root required w="120px" invalid={!!errors.commission_rate}>
          <Field.Label {...lbl}>Komisi % <Field.RequiredIndicator /></Field.Label>
          <Input fontSize="15px" color="#1C2833" type="number" min={0} max={100} step="0.5" placeholder="15" value={form.commission_rate}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { if (isPercentInput(e.target.value)) onChange({ ...form, commission_rate: e.target.value }) }} />
          {errors.commission_rate && <Field.ErrorText fontSize="15px">{errors.commission_rate}</Field.ErrorText>}
        </Field.Root>
        <Field.Root w="120px" invalid={!!errors.default_tax_rate}>
          <Field.Label {...lbl}>Pajak PPh %</Field.Label>
          <Input fontSize="15px" color="#1C2833" type="number" min={0} max={100} step="0.5" placeholder="2.5" value={form.default_tax_rate}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => { if (isPercentInput(e.target.value)) onChange({ ...form, default_tax_rate: e.target.value }) }} />
          {errors.default_tax_rate
            ? <Field.ErrorText fontSize="15px">{errors.default_tax_rate}</Field.ErrorText>
            : <Field.HelperText fontSize="15px" color="#475569">Otomatis terisi di polis baru</Field.HelperText>}
        </Field.Root>
      </Flex>
      <Field.Root required invalid={!!errors.product_name}>
        <Field.Label {...lbl}>Nama produk <Field.RequiredIndicator /></Field.Label>
        <Input fontSize="15px" color="#1C2833" maxLength={150} placeholder="Asuransi Kebakaran" value={form.product_name}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...form, product_name: e.target.value })} />
        {errors.product_name && <Field.ErrorText fontSize="15px">{errors.product_name}</Field.ErrorText>}
      </Field.Root>
      <Field.Root invalid={!!errors.policy_prefixes}>
        <Field.Label {...lbl}>Awalan nomor polis</Field.Label>
        <Input fontSize="15px" color="#1C2833" maxLength={100} placeholder="01,08,88" value={form.policy_prefixes}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => onChange({ ...form, policy_prefixes: e.target.value })} />
        {errors.policy_prefixes
          ? <Field.ErrorText fontSize="15px">{errors.policy_prefixes}</Field.ErrorText>
          : <Field.HelperText fontSize="15px" color="#475569">Pisahkan dengan koma. Dipakai agar komisi terisi otomatis saat mencatat polis</Field.HelperText>}
      </Field.Root>
    </Flex>
  )
}

export function MasterProductsTab() {
  const [products, setProducts]     = useState<ApiMasterProduct[]>([])
  const [productTypes, setProductTypes] = useState<ApiProductTypeInfo[]>([])
  const [insurers, setInsurers]     = useState<ApiInsurer[]>([])
  const [loading, setLoading]       = useState(true)
  const [addOpen, setAddOpen]       = useState(false)
  const [addForm, setAddForm]       = useState(EMPTY_PRODUCT_FORM)
  const [adding, setAdding]         = useState(false)
  const [editTarget, setEditTarget] = useState<ApiMasterProduct | null>(null)
  const [editForm, setEditForm]     = useState(EMPTY_PRODUCT_FORM)
  const [saving, setSaving]         = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  // Shown inside the confirm dialog: a failure in the tab behind the overlay went unseen (FF-07).
  const [deleteError, setDeleteError] = useState<{ message: string; requestId?: string } | null>(null)
  const [feedback, setFeedback]     = useState<{ type: "success" | "error"; msg: string; requestId?: string } | null>(null)
  const [addErrors, setAddErrors]   = useState<ProductFormErrors>({})
  const [editErrors, setEditErrors] = useState<ProductFormErrors>({})
  const [addError, setAddError]     = useState<{ message: string; requestId?: string } | null>(null)
  const [editError, setEditError]   = useState<{ message: string; requestId?: string } | null>(null)

  useEffect(() => {
    getProductTypes().then(setProductTypes).catch(() => {})
    getInsurers().then(setInsurers).catch(() => {})
    getMasterProducts()
      .then(setProducts)
      .catch((err: unknown) => { const e = errorInfo(err, "Daftar produk belum bisa dibuka. Periksa sinyal internet, lalu coba lagi."); setFeedback({ type: "error", msg: e.message, requestId: e.requestId }) })
      .finally(() => setLoading(false))
  }, [])

  async function handleAdd() {
    const errors = validateProductForm(addForm)
    setAddErrors(errors)
    if (Object.keys(errors).length > 0) return
    setAdding(true)
    setAddError(null)
    setFeedback(null)
    try {
      const taxRate = parseFloat(addForm.default_tax_rate) || 0
      const { product_id } = await createMasterProduct({
        insurer_id: addForm.insurer_id,
        product_code: addForm.product_code,
        product_name: addForm.product_name,
        product_type: addForm.product_type as ApiProductTypeCode,
        commission_rate: parseFloat(addForm.commission_rate) || 0,
        default_tax_rate: taxRate / 100,
        policy_prefixes: addForm.policy_prefixes || undefined,
      })
      setProducts((prev) => [{
        product_id,
        insurer_id:       addForm.insurer_id,
        product_code:     addForm.product_code,
        product_name:     addForm.product_name,
        product_type:     addForm.product_type as ApiProductTypeCode,
        commission_rate:  addForm.commission_rate,
        default_tax_rate: taxRate / 100,
        policy_prefixes:  addForm.policy_prefixes || null,
        is_active:        1,
      } as import("@/lib/api/master-products").ApiMasterProduct, ...prev])
      invalidateProductOptions()
      setAddForm(EMPTY_PRODUCT_FORM)
      setAddOpen(false)
      setFeedback({ type: "success", msg: `${addForm.product_name} berhasil ditambahkan.` })
    } catch (err: unknown) {
      setAddError(errorInfo(err, "Produk belum bisa ditambahkan"))
    } finally {
      setAdding(false)
    }
  }

  function openEdit(p: ApiMasterProduct) {
    setEditTarget(p)
    setEditErrors({})
    setEditError(null)
    setEditForm({
      insurer_id: p.insurer_id ?? "",
      product_code: p.product_code,
      product_name: p.product_name,
      product_type: p.product_type ?? "",
      commission_rate: p.commission_rate,
      default_tax_rate: p.default_tax_rate != null ? String(p.default_tax_rate * 100) : "2.5",
      policy_prefixes: p.policy_prefixes ?? "",
    })
  }

  async function handleSaveEdit() {
    if (!editTarget) return
    const errors = validateProductForm(editForm)
    setEditErrors(errors)
    if (Object.keys(errors).length > 0) return
    setSaving(true)
    setEditError(null)
    try {
      const taxRate = parseFloat(editForm.default_tax_rate) || 0
      await updateMasterProduct(editTarget.product_id, {
        insurer_id: editForm.insurer_id,
        product_code: editForm.product_code,
        product_name: editForm.product_name,
        product_type: editForm.product_type as ApiProductTypeCode,
        commission_rate: parseFloat(editForm.commission_rate) || 0,
        default_tax_rate: taxRate / 100,
        policy_prefixes: editForm.policy_prefixes || "",
      })
      setProducts((prev) => prev.map((p) =>
        p.product_id === editTarget.product_id
          ? {
              ...p,
              insurer_id:       editForm.insurer_id,
              product_code:     editForm.product_code,
              product_name:     editForm.product_name,
              product_type:     editForm.product_type as ApiProductTypeCode,
              commission_rate:  editForm.commission_rate,
              default_tax_rate: taxRate / 100,
              policy_prefixes:  editForm.policy_prefixes || null,
            }
          : p
      ))
      invalidateProductOptions()
      setEditTarget(null)
    } catch (err: unknown) {
      setEditError(errorInfo(err, "Belum bisa disimpan"))
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(p: ApiMasterProduct) {
    const next = p.is_active ? 0 : 1
    setProducts((prev) => prev.map((prod) => prod.product_id === p.product_id ? { ...prod, is_active: next } : prod))
    try {
      await updateMasterProduct(p.product_id, { is_active: Boolean(next) })
      invalidateProductOptions()
    } catch (err: unknown) {
      setProducts((prev) => prev.map((prod) => prod.product_id === p.product_id ? { ...prod, is_active: p.is_active } : prod))
      const e = errorInfo(err, "Status belum bisa diubah"); setFeedback({ type: "error", msg: e.message, requestId: e.requestId })
    }
  }

  async function handleDelete(productId: string) {
    setDeletingId(productId)
    setDeleteError(null)
    try {
      await deleteMasterProduct(productId)
      invalidateProductOptions()
      setProducts((prev) => prev.filter((p) => p.product_id !== productId))
      setConfirmDeleteId(null)
    } catch (err: unknown) {
      setDeleteError(errorInfo(err, "Produk belum bisa dihapus"))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <Flex flexDir="column" gap="16px">
      {/* Header */}
      <Flex justify="space-between" align="center">
        <Flex flexDir="column" gap="2px">
          <Text color="#1C2833" fontSize="15px" fontWeight="semibold">Daftar Produk Asuransi</Text>
          <Text color="#475569" fontSize="15px">Produk asuransi yang Anda jual, beserta persentase komisinya</Text>
        </Flex>
        <Button
          bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" gap="6px"
          onClick={() => { setAddForm(EMPTY_PRODUCT_FORM); setAddErrors({}); setAddError(null); setAddOpen(true); setFeedback(null) }}
        >
          <LuPlus size={16} /> Tambah Produk
        </Button>
      </Flex>

      {feedback && <Toast type={feedback.type} message={feedback.msg} requestId={feedback.requestId} />}

      {/* Product table */}
      {loading
        ? <Skeleton h="240px" borderRadius="12px" />
        : products.length === 0
          ? (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#CBD5E1" p="40px" textAlign="center">
              <Text color="#374151" fontSize="15px">Belum ada produk. Tekan tombol &quot;Tambah Produk&quot; di atas untuk memulai.</Text>
            </Box>
          )
          : (
            <DataTable minW="760px">
              <Table.Header>
                <Table.Row>
                  <Table.ColumnHeader {...TH}>Nama Produk</Table.ColumnHeader>
                  <Table.ColumnHeader {...TH}>Perusahaan Asuransi</Table.ColumnHeader>
                  <Table.ColumnHeader {...TH}>Jenis Asuransi</Table.ColumnHeader>
                  <Table.ColumnHeader {...TH} textAlign="end">Komisi</Table.ColumnHeader>
                  <Table.ColumnHeader {...TH} textAlign="end">Pajak PPh</Table.ColumnHeader>
                  <Table.ColumnHeader {...TH}>Awalan No. Polis</Table.ColumnHeader>
                  <Table.ColumnHeader {...TH}>Status</Table.ColumnHeader>
                  <Table.ColumnHeader {...TH} textAlign="end">Tindakan</Table.ColumnHeader>
                </Table.Row>
              </Table.Header>
              <Table.Body>
                {products.map((p) => {
                  const isActive = Boolean(p.is_active)
                  return (
                    <Table.Row key={p.product_id}>
                      <Table.Cell {...TD}>
                        <Text fontWeight="semibold">{p.product_name}</Text>
                        <Text fontSize="13px" color="#475569">Kode: {p.product_code}</Text>
                      </Table.Cell>
                      <Table.Cell data-label="Perusahaan Asuransi" {...TD}>
                        {p.insurer_id
                          ? (() => {
                              const ins = insurers.find((i) => i.insurer_id === p.insurer_id)
                              return ins ? (ins.short_name || ins.name) : "—"
                            })()
                          : <Text as="span" color="#B91C1C" fontWeight="semibold">Belum dipilih</Text>}
                      </Table.Cell>
                      <Table.Cell data-label="Jenis Asuransi" {...TD}>
                        {p.product_type
                          ? (productTypes.find((t) => t.product_type === p.product_type)?.label ?? p.product_type)
                          : <Text as="span" color="#B91C1C" fontWeight="semibold">Belum dipilih</Text>}
                      </Table.Cell>
                      <Table.Cell data-label="Komisi" {...TD} textAlign="end" fontWeight="bold">{parseFloat(p.commission_rate).toFixed(1)}%</Table.Cell>
                      <Table.Cell data-label="Pajak PPh" {...TD} textAlign="end">{p.default_tax_rate != null ? `${(p.default_tax_rate * 100).toFixed(1)}%` : "—"}</Table.Cell>
                      <Table.Cell data-label="Awalan No. Polis" {...TD}>{p.policy_prefixes || "—"}</Table.Cell>
                      <Table.Cell data-label="Status" {...TD}>
                        <Flex align="center" gap="8px">
                          <Switch.Root checked={isActive} onCheckedChange={() => toggleActive(p)} colorPalette="blue">
                            <Switch.HiddenInput aria-label={`${p.product_name} dipakai`} /><Switch.Control />
                          </Switch.Root>
                          <Text fontSize="14px" fontWeight="semibold" color={isActive ? "#166534" : "#475569"}>{isActive ? "Dipakai" : "Tidak dipakai"}</Text>
                        </Flex>
                      </Table.Cell>
                      <Table.Cell {...TD}>
                        <Flex gap="8px" justify="flex-end" flexWrap="wrap">
                          <Button {...BTN_OUT} onClick={() => openEdit(p)}><LuPencil size={16} /> Ubah</Button>
                          <Button {...BTN_DEL} loading={deletingId === p.product_id} onClick={() => setConfirmDeleteId(p.product_id)}><LuTrash2 size={16} /> Hapus</Button>
                        </Flex>
                      </Table.Cell>
                    </Table.Row>
                  )
                })}
              </Table.Body>
            </DataTable>
          )
      }

      {/* Delete confirmation dialog */}
      <Dialog.Root open={confirmDeleteId !== null} onOpenChange={({ open }) => { if (!open) { setConfirmDeleteId(null); setDeleteError(null) } }}>
        <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content borderRadius="16px" maxW="400px" mx="16px">
            <Dialog.Header borderBottom="1px solid" borderColor="#CBD5E1" pb="16px">
              <Dialog.Title fontSize="18px" fontWeight="bold" color="#0D1B3E">Hapus Produk?</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body py="20px">
              <Text fontSize="15px" color="#1F2937">Data yang dihapus tidak bisa dikembalikan. Apakah Anda yakin ingin menghapus <b>{products.find((p) => p.product_id === confirmDeleteId)?.product_name ?? "produk ini"}</b>?</Text>
              {deleteError && <Box mt="12px"><ErrorAlert status="error" message={deleteError.message} requestId={deleteError.requestId} /></Box>}
            </Dialog.Body>
            <Dialog.Footer borderTop="1px solid" borderColor="#CBD5E1" pt="16px" gap="8px">
              <Button variant="outline" h="44px" px="24px" fontSize="15px" color="#111827" borderColor="#94A3B8" onClick={() => { setConfirmDeleteId(null); setDeleteError(null) }}>Batal</Button>
              <Button h="44px" px="28px" fontSize="15px" fontWeight="semibold" bg="#B91C1C" color="white" _hover={{ bg: "#991B1B" }} loading={deletingId === confirmDeleteId} onClick={() => { if (confirmDeleteId) handleDelete(confirmDeleteId) }}>
                Hapus
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      {/* Add dialog */}
      <Dialog.Root open={addOpen} onOpenChange={({ open }) => { setAddOpen(open); if (!open) { setAddForm(EMPTY_PRODUCT_FORM); setAddErrors({}); setAddError(null) } }}>
        <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content borderRadius="16px" maxW="480px" mx="16px">
            <Dialog.Header borderBottom="1px solid" borderColor="#CBD5E1" pb="16px">
              <Dialog.Title fontSize="18px" fontWeight="bold" color="#0D1B3E">Tambah Produk Baru</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body py="20px">
              <Flex flexDir="column" gap="16px">
                <ProductFormFields form={addForm} errors={addErrors} types={productTypes} insurers={insurers}
                  onChange={(next) => { setAddErrors(withErrorsCleared(addForm, next, addErrors)); setAddForm(next) }} />
                {addError && <Toast type="error" message={addError.message} requestId={addError.requestId} />}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer borderTop="1px solid" borderColor="#CBD5E1" pt="16px" gap="8px">
              <Dialog.ActionTrigger asChild>
                <Button variant="ghost" h="44px" px="24px" color="#111827" fontSize="15px">Batal</Button>
              </Dialog.ActionTrigger>
              <Button h="44px" px="28px" bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" loading={adding} onClick={handleAdd}>
                Simpan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>

      {/* Edit dialog */}
      <Dialog.Root open={!!editTarget} onOpenChange={({ open }) => { if (!open) setEditTarget(null) }}>
        <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content borderRadius="16px" maxW="480px" mx="16px">
            <Dialog.Header borderBottom="1px solid" borderColor="#CBD5E1" pb="16px">
              <Dialog.Title fontSize="18px" fontWeight="bold" color="#0D1B3E">Ubah Produk</Dialog.Title>
            </Dialog.Header>
            <Dialog.Body py="20px">
              <Flex flexDir="column" gap="16px">
                <ProductFormFields form={editForm} errors={editErrors} types={productTypes} insurers={insurers}
                  onChange={(next) => { setEditErrors(withErrorsCleared(editForm, next, editErrors)); setEditForm(next) }} />
                {editError && <Toast type="error" message={editError.message} requestId={editError.requestId} />}
              </Flex>
            </Dialog.Body>
            <Dialog.Footer borderTop="1px solid" borderColor="#CBD5E1" pt="16px" gap="8px">
              <Dialog.ActionTrigger asChild>
                <Button variant="ghost" h="44px" px="24px" color="#111827" fontSize="15px">Batal</Button>
              </Dialog.ActionTrigger>
              <Button h="44px" px="28px" bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" loading={saving} onClick={handleSaveEdit}>
                Simpan Perubahan
              </Button>
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
        </Portal>
      </Dialog.Root>
    </Flex>
  )
}

// Two groups: what every new agent needs first, and what can wait.

"use client"

import { Badge, Box, Button, Field, Flex, Table, Text } from "@chakra-ui/react"
import { Suspense, useEffect, useRef, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { LuCircleCheck, LuDownload, LuFileSpreadsheet, LuTriangleAlert, LuUpload } from "react-icons/lu"
import {
  downloadImportTemplate, getPolicyImportJob, previewImport, runImport, startPolicyImportJob,
  type ImportKind, type ImportPreviewResult, type ImportResult, type PolicyImportJob,
} from "@/lib/api/imports"
import { errorInfo, saveBlob } from "@/lib/api/client"
import type { FormError } from "@/components/ui/form-dialog"
import { ErrorAlert } from "@/components/ui/error-alert"
import { fmtFileSize, fmtIDR } from "@/lib/format"

const KINDS: { key: ImportKind; label: string; hint: string; next: string; nextLabel: string }[] = [
  {
    key: "customers", label: "Nasabah",
    hint: "Individu (wajib NIK 16 digit) dan perusahaan (wajib nama legal, NPWP, dan data PIC) dalam satu file. NIK/NPWP yang sudah terdaftar akan ditolak.",
    next: "/agentra/customer", nextLabel: "Lihat customer",
  },
  {
    key: "policies", label: "Polis",
    hint: "Customer dicocokkan lewat NIK/NPWP (kolom customer_identifier) atau nama persis; penanggung lewat nama singkat, kode agen, atau nama lengkap. Impor customer terlebih dahulu. Komisi dihitung dari aturan produk jika commission_rate dikosongkan.",
    next: "/agentra/policies", nextLabel: "Lihat polis",
  },
]

/** How often the page asks for a policy import job's status. */
const JOB_POLL_MS = 2000

const colHeader = {
  color: "#64748B", fontSize: "15px", fontWeight: "bold", letterSpacing: "0.05em", px: "16px", py: "10px",
}

function ImportData() {
  const router = useRouter()
  const initialType = useSearchParams().get("type")
  const fileInput = useRef<HTMLInputElement>(null)
  const [kind, setKind]         = useState<ImportKind>(initialType === "policies" ? "policies" : "customers")
  const [file, setFile]         = useState<File | null>(null)
  const [preview, setPreview]   = useState<ImportPreviewResult | null>(null)
  const [result, setResult]     = useState<ImportResult | null>(null)
  const [busy, setBusy]         = useState<"preview" | "import" | "template" | null>(null)
  const [error, setError]       = useState<FormError | null>(null)
  // Client-side check of the picked file (type and size), shown under the file picker.
  const [fileError, setFileError] = useState<string | null>(null)
  // Policy import runs as a background job: jobId is polled until the job is done or failed.
  const [jobId, setJobId]       = useState<string | null>(null)
  const [job, setJob]           = useState<PolicyImportJob | null>(null)
  const jobRunning = job !== null && (job.status === "queued" || job.status === "running")

  const meta = KINDS.find((k) => k.key === kind)!

  function reset(nextKind?: ImportKind) {
    if (nextKind) setKind(nextKind)
    setFile(null)
    setPreview(null)
    setResult(null)
    setError(null)
    setFileError(null)
    setJobId(null)
    setJob(null)
    if (fileInput.current) fileInput.current.value = ""
  }

  async function template(format: "xlsx" | "csv") {
    setBusy("template")
    setError(null)
    try {
      const { blob, filename } = await downloadImportTemplate(kind, format)
      saveBlob(blob, filename)
    } catch (err: unknown) {
      setError(errorInfo(err, "Gagal mengunduh template"))
    } finally {
      setBusy(null)
    }
  }

  // Only the most recently picked file may show its preview; "Jalankan" uploads the picked file, so the two must match (FF-16).
  const pickId = useRef(0)

  async function pick(f: File | null) {
    const id = ++pickId.current
    setPreview(null)
    setResult(null)
    setError(null)
    setFileError(null)
    setJob(null)
    if (f && !/\.(csv|xlsx)$/i.test(f.name)) { setFile(null); setFileError("Format file tidak didukung. Gunakan CSV atau Excel (.xlsx)."); return }
    if (f && f.size > MAX_IMPORT_BYTES) { setFile(null); setFileError("File terlalu besar. Maksimal 10 MB."); return }
    setFile(f)
    if (!f) return
    setBusy("preview")
    try {
      const p = await previewImport(kind, f)
      if (pickId.current === id) setPreview(p)
    } catch (err: unknown) {
      if (pickId.current === id) setError(errorInfo(err, "Gagal memeriksa file"))
    } finally {
      if (pickId.current === id) setBusy(null)
    }
  }

  // Polls the policy import job every JOB_POLL_MS until it is done or failed. Stops on unmount, on a
  // network or 404 error, and when jobId is cleared by reset().
  useEffect(() => {
    if (!jobId) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    async function poll() {
      try {
        const j = await getPolicyImportJob(jobId!)
        if (cancelled) return
        if (j.status === "done") {
          setResult({ dry_run: false, total: j.total_rows, inserted: j.inserted_count, failed_count: j.failed_count, failed: j.failed })
          setJob(null)
          setJobId(null)
          return
        }
        if (j.status === "failed") {
          setJob(j)
          setJobId(null)
          return
        }
        setJob(j)
        timer = setTimeout(poll, JOB_POLL_MS)
      } catch (err: unknown) {
        if (cancelled) return
        setError(errorInfo(err, "Gagal mengambil status import"))
        setJob(null)
        setJobId(null)
      }
    }
    poll()
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [jobId])

  async function confirm() {
    if (!file) return
    setBusy("import")
    setError(null)
    if (kind === "policies") {
      try {
        const started = await startPolicyImportJob(file)
        setPreview(null)
        setJob({
          job_id: started.job_id, file_name: file.name, status: "queued", total_rows: started.total_rows,
          processed_rows: 0, inserted_count: 0, failed_count: 0, failed: [], error: null,
          created_at: new Date().toISOString(), started_at: null, finished_at: null,
        })
        setJobId(started.job_id)
      } catch (err: unknown) {
        setError(errorInfo(err, "Gagal memulai import"))
      } finally {
        setBusy(null)
      }
      return
    }
    try {
      setResult(await runImport(kind, file))
      setPreview(null)
    } catch (err: unknown) {
      setError(errorInfo(err, "Pemindahan data gagal"))
    } finally {
      setBusy(null)
    }
  }

  return (
    <Box bg="#F4F6F9">

      <Box ml={{ base: 0, md: "250px" }} pt={{ base: "56px", md: 0 }} pb={{ base: "150px", md: "96px" }}>

        <Flex flexDir="column" gap="24px" p={{ base: "16px", md: "32px" }} maxW="1100px">

          <Flex flexDir="column" gap="4px">
            <Text color="#1C2833" fontSize="22px" fontWeight="bold">Pindahkan Data dari Excel</Text>
            <Text color="#5D6D7E" fontSize="15px">
              Unggah file CSV atau Excel. File diperiksa baris demi baris sebelum apa pun disimpan.
            </Text>
          </Flex>

          <Flex gap="8px" role="tablist">
            {KINDS.map(({ key, label }) => {
              const active = kind === key
              return (
                <Button key={key} role="tab" aria-selected={active} size="sm" onClick={() => reset(key)}
                  bg={active ? "#0D1B3E" : "white"} color={active ? "white" : "#374151"}
                  border="1px solid" borderColor={active ? "#0D1B3E" : "#E2E8F0"} borderRadius="8px" px="16px">
                  {label}
                </Button>
              )
            })}
          </Flex>

          {/* Step 1 + 2 */}
          <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px">
            <Flex flexDir="column" gap="16px">
              <Text color="#5D6D7E" fontSize="15px">{meta.hint}</Text>

              <Flex gap="10px" flexWrap="wrap" align="center">
                <Text fontSize="15px" fontWeight="bold" color="#1C2833">1. Template</Text>
                <Button size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" gap="6px"
                  loading={busy === "template"} onClick={() => template("xlsx")}>
                  <LuDownload size={13} /> Excel (.xlsx)
                </Button>
                <Button size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" gap="6px"
                  loading={busy === "template"} onClick={() => template("csv")}>
                  <LuDownload size={13} /> CSV
                </Button>
              </Flex>

              <Field.Root invalid={!!fileError}>
              <Flex gap="10px" flexWrap="wrap" align="center">
                <Text fontSize="15px" fontWeight="bold" color="#1C2833">2. File</Text>
                <input ref={fileInput} type="file" hidden aria-label="Pilih file import"
                  accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(e) => pick(e.target.files?.[0] ?? null)} />
                <Button size="sm" bg="#0D1B3E" color="white" gap="6px" loading={busy === "preview"} loadingText="Memeriksa..."
                  disabled={busy === "import" || jobRunning} onClick={() => fileInput.current?.click()}>
                  <LuUpload size={13} /> {file ? "Ganti file" : "Pilih file"}
                </Button>
                {file && (
                  <Flex align="center" gap="6px">
                    <LuFileSpreadsheet size={14} color="#64748B" />
                    <Text fontSize="15px" color="#1C2833">{file.name}</Text>
                    <Text fontSize="15px" color="#64748B">{fmtFileSize(file.size)}</Text>
                  </Flex>
                )}
              </Flex>
              {fileError && <Field.ErrorText fontSize="15px">{fileError}</Field.ErrorText>}
              </Field.Root>
            </Flex>
          </Box>

          {error && <ErrorAlert status="error" message={error.message} requestId={error.requestId} />}

          {/* Step 3: preview */}
          {preview && (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" overflow="hidden">
              <Flex p="20px" gap="16px" align="center" justify="space-between" flexWrap="wrap" borderBottom="1px solid" borderColor="#E2E8F0">
                <Flex gap="12px" flexWrap="wrap" align="center">
                  <Text fontSize="15px" fontWeight="bold" color="#1C2833">3. Pratinjau</Text>
                  <Badge bg="#DCFCE7" color="#16A34A" borderRadius="full" px="10px" py="2px">{preview.valid_count} baris valid</Badge>
                  <Badge bg={preview.failed_count ? "#FEE2E2" : "#F1F5F9"} color={preview.failed_count ? "#DC2626" : "#64748B"} borderRadius="full" px="10px" py="2px">
                    {preview.failed_count} baris bermasalah
                  </Badge>
                  <Text fontSize="15px" color="#64748B">dari {preview.total} baris</Text>
                </Flex>
                <Button bg="#0D1B3E" color="white" borderRadius="8px" px="20px" disabled={preview.valid_count === 0}
                  loading={busy === "import"} loadingText="Mengimpor..." onClick={confirm}>
                  Impor {preview.valid_count} baris valid
                </Button>
              </Flex>
              {preview.failed_count > 0 && (
                <Text px="20px" py="10px" fontSize="15px" color="#92400E" bg="#FFFBEB" borderBottom="1px solid" borderColor="#FDE68A">
                  Baris bermasalah dilewati saat impor. Perbaiki di file lalu unggah ulang jika ingin menyertakannya.
                </Text>
              )}

              <Box overflowX="auto">
                <Table.Root size="sm">
                  <Table.Header>
                    <Table.Row bg="#F8FAFC">
                      {(kind === "customers"
                        ? ["BARIS", "TIPE", "NAMA", "NIK / NPWP", "STATUS"]
                        : ["BARIS", "NO. POLIS", "CUSTOMER", "PENANGGUNG", "PRODUK", "PREMI", "STATUS"]
                      ).map((h) => <Table.ColumnHeader key={h} {...colHeader}>{h}</Table.ColumnHeader>)}
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {preview.preview.map((r) => {
                      const ok = r.errors.length === 0
                      return (
                        <Table.Row key={r.row} bg={ok ? undefined : "#FEF2F2"}>
                          <Table.Cell px="16px" py="8px"><Text fontSize="15px" color="#64748B">{r.row}</Text></Table.Cell>
                          {kind === "customers" ? (
                            <>
                              <Table.Cell px="16px" py="8px"><Text fontSize="15px">{r.customer_type || "—"}</Text></Table.Cell>
                              <Table.Cell px="16px" py="8px"><Text fontSize="15px">{r.display_name || "—"}</Text></Table.Cell>
                              <Table.Cell px="16px" py="8px"><Text fontSize="15px" fontFamily="mono">{r.identifier || "—"}</Text></Table.Cell>
                            </>
                          ) : (
                            <>
                              <Table.Cell px="16px" py="8px"><Text fontSize="15px" fontFamily="mono">{r.policy_number || "—"}</Text></Table.Cell>
                              <Table.Cell px="16px" py="8px"><Text fontSize="15px">{r.customer_name ?? "—"}</Text></Table.Cell>
                              <Table.Cell px="16px" py="8px"><Text fontSize="15px">{r.insurer_name ?? "—"}</Text></Table.Cell>
                              <Table.Cell px="16px" py="8px"><Text fontSize="15px">{r.product_type || "—"}</Text></Table.Cell>
                              <Table.Cell px="16px" py="8px"><Text fontSize="15px">{r.premium_amount ? fmtIDR(r.premium_amount) : "—"}</Text></Table.Cell>
                            </>
                          )}
                          <Table.Cell px="16px" py="8px">
                            {ok ? (
                              <Flex align="center" gap="4px" color="#16A34A"><LuCircleCheck size={13} /><Text fontSize="15px">Valid</Text></Flex>
                            ) : (
                              <Flex flexDir="column" gap="2px">
                                {r.errors.map((m) => (
                                  <Flex key={m} align="flex-start" gap="4px" color="#DC2626">
                                    <Box mt="2px" flexShrink={0}><LuTriangleAlert size={12} /></Box>
                                    <Text fontSize="15px">{m}</Text>
                                  </Flex>
                                ))}
                              </Flex>
                            )}
                          </Table.Cell>
                        </Table.Row>
                      )
                    })}
                  </Table.Body>
                </Table.Root>
              </Box>
              {preview.total > preview.preview.length && (
                <Text px="20px" py="10px" fontSize="15px" color="#64748B">
                  Menampilkan {preview.preview.length} baris pertama. Semua baris bermasalah tetap terdaftar di bawah.
                </Text>
              )}
              {preview.failed.length > 0 && preview.total > preview.preview.length && (
                <Box px="20px" pb="16px">
                  <Text fontSize="15px" fontWeight="bold" color="#1C2833" mb="4px">Seluruh baris bermasalah</Text>
                  <Box maxH="200px" overflowY="auto">
                    {preview.failed.map((f) => (
                      <Text key={f.row} fontSize="15px" color="#DC2626">Baris {f.row}: {f.reason}</Text>
                    ))}
                  </Box>
                </Box>
              )}
            </Box>
          )}

          {/* Policy import job: progress while queued or running */}
          {jobRunning && job && (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px">
              <Flex flexDir="column" gap="12px">
                <Flex justify="space-between" align="baseline" gap="8px" flexWrap="wrap">
                  <Text fontSize="15px" fontWeight="bold" color="#1C2833">
                    {job.status === "queued" ? "Menunggu diproses..." : "Mengimpor di latar belakang..."}
                  </Text>
                  <Text fontSize="15px" color="#64748B">{job.processed_rows} dari {job.total_rows} baris</Text>
                </Flex>
                <Box h="14px" bg="#E2E8F0" borderRadius="full" overflow="hidden" role="progressbar" aria-label="Progres impor polis"
                  aria-valuenow={job.processed_rows} aria-valuemin={0} aria-valuemax={job.total_rows}>
                  <Box h="100%" bg="#0B5A8A" borderRadius="full" transition="width 0.3s"
                    w={`${job.total_rows > 0 ? Math.min(100, Math.round((job.processed_rows / job.total_rows) * 100)) : 0}%`} />
                </Box>
                <Text fontSize="15px" color="#5D6D7E">
                  Import berjalan di latar belakang. Worker memproses antrean sekitar setiap menit, jadi proses bisa menunggu hingga 1 menit sebelum dimulai. Halaman ini memperbarui progres otomatis.
                </Text>
              </Flex>
            </Box>
          )}

          {/* Policy import job failed */}
          {job?.status === "failed" && !jobRunning && (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#FECACA" p="20px">
              <Flex align="center" gap="8px" mb="8px" color="#DC2626">
                <LuTriangleAlert size={18} />
                <Text fontSize="15px" fontWeight="bold" role="alert">{job.error || "Import gagal diproses."}</Text>
              </Flex>
              {job.failed.length > 0 && (
                <Box mb="12px">
                  <Text fontSize="15px" fontWeight="bold" color="#1C2833" mb="4px">{job.failed_count} baris dilewati</Text>
                  <Box maxH="200px" overflowY="auto">
                    {job.failed.map((f) => (
                      <Text key={f.row} fontSize="15px" color="#DC2626">Baris {f.row}: {f.reason}</Text>
                    ))}
                  </Box>
                </Box>
              )}
              <Flex gap="10px">
                <Button size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" onClick={() => reset()}>Impor lagi</Button>
              </Flex>
            </Box>
          )}

          {/* Result */}
          {result && (
            <Box bg="white" borderRadius="12px" border="1px solid" borderColor="#E2E8F0" p="20px">
              <Flex align="center" gap="8px" mb="8px" color={result.inserted ? "#16A34A" : "#D97706"}>
                <LuCircleCheck size={18} />
                <Text fontSize="15px" fontWeight="bold">{result.inserted} dari {result.total} baris berhasil diimpor</Text>
              </Flex>
              {result.failed.length > 0 && (
                <Box mb="12px">
                  <Text fontSize="15px" fontWeight="bold" color="#1C2833" mb="4px">{result.failed_count} baris dilewati</Text>
                  <Box maxH="200px" overflowY="auto">
                    {result.failed.map((f) => (
                      <Text key={f.row} fontSize="15px" color="#DC2626">Baris {f.row}: {f.reason}</Text>
                    ))}
                  </Box>
                </Box>
              )}
              <Flex gap="10px">
                <Button size="sm" bg="#0D1B3E" color="white" onClick={() => router.push(meta.next)}>{meta.nextLabel}</Button>
                <Button size="sm" variant="outline" borderColor="#E2E8F0" color="#374151" onClick={() => reset()}>Impor lagi</Button>
              </Flex>
            </Box>
          )}
        </Flex>
      </Box>

    </Box>
  )
}

const MAX_IMPORT_BYTES = 10 * 1024 * 1024

export default function ImportDataPage() {
  return (
    <Suspense fallback={null}>
      <ImportData />
    </Suspense>
  )
}

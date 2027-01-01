"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { Badge, Box, Button, Dialog, Flex, Portal, Table, Text } from "@chakra-ui/react"
import { LuCircleCheck, LuDownload, LuFileSpreadsheet, LuTriangleAlert, LuUpload } from "react-icons/lu"
import {
  downloadImportTemplate, getPolicyImportJob, previewImport, runImport, startPolicyImportJob,
  type ImportKind, type ImportPreviewResult, type ImportPreviewRow, type ImportResult, type PolicyImportJob,
} from "@/lib/api/imports"
import { errorInfo, saveBlob } from "@/lib/api/client"
import { ErrorAlert } from "@/components/ui/error-alert"
import { useOpenOnMount } from "@/components/ui/use-open-on-mount"
import { fmtFileSize, fmtIDR } from "@/lib/format"

// Same limit as the server (helpers/import.php IMPORT_MAX_BYTES).
const MAX_BYTES = 5 * 1024 * 1024
// How often the dialog asks for a policy import job's status.
const JOB_POLL_MS = 2000
// How long a finished job stays on screen at 100% before the result panel replaces it.
const FINISH_HOLD_MS = 1200

type FormErr = { message: string; requestId?: string }

const COPY: Record<ImportKind, { title: string; hint: string; allOrNothing: boolean; columns: string[] }> = {
  customers: {
    title: "Impor nasabah",
    hint: "Individu (wajib NIK 16 digit) dan perusahaan (wajib nama legal dan data PIC; NPWP opsional) dalam satu file. NIK/NPWP yang sudah terdaftar akan ditolak. Satu baris salah membatalkan seluruh file.",
    allOrNothing: true,
    columns: ["BARIS", "TIPE", "NAMA", "NIK / NPWP", "STATUS"],
  },
  policies: {
    title: "Impor polis",
    hint: "Customer dicocokkan lewat NIK/NPWP (kolom customer_identifier) atau nama persis; penanggung lewat nama singkat, kode agen, atau nama lengkap. Impor customer terlebih dahulu. Komisi dihitung dari aturan produk jika commission_rate dikosongkan. Satu baris salah membatalkan seluruh file.",
    allOrNothing: true,
    columns: ["BARIS", "NO. POLIS", "CUSTOMER", "PENANGGUNG", "PRODUK", "PREMI", "STATUS"],
  },
  occupations: {
    title: "Impor kode okupasi",
    hint: "Kolom wajib: Kode dan Deskripsi. Kelas dan Catatan opsional. Kode yang sudah ada akan diperbarui.",
    allOrNothing: true,
    columns: ["BARIS", "KODE", "DESKRIPSI", "KELAS", "STATUS"],
  },
}

const colHeader = { color: "#64748B", fontSize: "13px", fontWeight: "bold", letterSpacing: "0.05em", px: "12px", py: "8px" } as const
const cell = { px: "12px", py: "6px" } as const

/**
 * Import dialog shared by nasabah, polis and kode okupasi. Steps: 1 template, 2 file, 3 check (preview) and import.
 * The file is checked on the server before anything is saved (dry run); a row error is shown per row.
 * Every import is all-or-nothing: the import is blocked while any row is invalid, and the server rejects such a file too.
 * Policies run as a background job and the dialog polls it. Closing the dialog does not stop a job that is already queued.
 */
export function ImportDialog({ kind, onClose, onDone }: { kind: ImportKind; onClose: () => void; onDone: (inserted: number) => void }) {
  const { open, close: requestClose } = useOpenOnMount()
  const meta = COPY[kind]
  const inputRef = useRef<HTMLInputElement>(null)
  // Only the most recently picked file may show its preview; the import uploads the picked file, so the two must match.
  const pickId = useRef(0)
  // The job poll reads the latest onDone without restarting the poll.
  const onDoneRef = useRef(onDone)
  useEffect(() => {
    onDoneRef.current = onDone
  })

  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [importing, setImporting] = useState(false)
  const [pct, setPct] = useState(0)
  const [templateBusy, setTemplateBusy] = useState(false)
  const [error, setError] = useState<FormErr | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)
  const [jobId, setJobId] = useState<string | null>(null)
  const [job, setJob] = useState<PolicyImportJob | null>(null)
  const finishTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const jobRunning = job !== null && (job.status === "queued" || job.status === "running")
  useEffect(() => () => clearTimeout(finishTimer.current), [])
  const busy = checking || importing

  // Creeps toward 95% while the server works on a synchronous import; the answer moves it to 100%.
  useEffect(() => {
    if (!importing) return undefined
    const timer = setInterval(() => setPct((p) => p + (95 - p) * 0.08), 250)
    return () => clearInterval(timer)
  }, [importing])

  // Polls the policy job until it is done or failed. Stops on unmount or when jobId is cleared.
  useEffect(() => {
    if (!jobId) return undefined
    let cancelled = false
    let timer: ReturnType<typeof setTimeout> | undefined
    async function poll() {
      try {
        const j = await getPolicyImportJob(jobId!)
        if (cancelled) return
        if (j.status === "done") {
          // Keep the job on screen at 100% for a moment, so the finish is visible before the result panel replaces it.
          const r: ImportResult = { dry_run: false, total: j.total_rows, inserted: j.inserted_count, failed_count: j.failed_count, failed: j.failed }
          setJob({ ...j, processed_rows: j.total_rows })
          setJobId(null)
          finishTimer.current = setTimeout(() => {
            setResult(r)
            setJob(null)
            onDoneRef.current(j.inserted_count)
          }, FINISH_HOLD_MS)
          return
        }
        if (j.status === "failed") {
          setJob(j)
          setJobId(null)
          return
        }
        setJob(j)
        timer = setTimeout(poll, JOB_POLL_MS)
      } catch (err) {
        if (cancelled) return
        setError(errorInfo(err, "Gagal mengambil status import"))
        setJob(null)
        setJobId(null)
      }
    }
    poll()
    return () => { cancelled = true; clearTimeout(timer) }
  }, [jobId])

  const close = () => { if (!busy) requestClose() }

  function reset() {
    pickId.current++
    setFile(null)
    setFileError(null)
    setPreview(null)
    setChecking(false)
    setImporting(false)
    setPct(0)
    setError(null)
    setResult(null)
    setJobId(null)
    setJob(null)
    if (inputRef.current) inputRef.current.value = ""
  }

  async function template(format: "xlsx" | "csv") {
    setTemplateBusy(true)
    setError(null)
    try {
      const { blob, filename } = await downloadImportTemplate(kind, format)
      saveBlob(blob, filename)
    } catch (err) {
      setError(errorInfo(err, "Gagal mengunduh template"))
    } finally {
      setTemplateBusy(false)
    }
  }

  async function pick(f: File | null) {
    const id = ++pickId.current
    setPreview(null)
    setResult(null)
    setError(null)
    setFileError(null)
    setJob(null)
    if (f && !/\.(csv|xlsx)$/i.test(f.name)) { setFile(null); setFileError("Format file tidak didukung. Gunakan CSV atau Excel (.xlsx)."); return }
    if (f && f.size > MAX_BYTES) { setFile(null); setFileError("File terlalu besar. Maksimal 5 MB."); return }
    setFile(f)
    if (!f) return
    setChecking(true)
    try {
      const p = await previewImport(kind, f)
      if (pickId.current === id) setPreview(p)
    } catch (err) {
      if (pickId.current === id) setError(errorInfo(err, "Gagal memeriksa file"))
    } finally {
      if (pickId.current === id) setChecking(false)
    }
  }

  async function confirmImport() {
    if (!file) return
    setError(null)
    if (kind === "policies") {
      setImporting(true)
      try {
        const started = await startPolicyImportJob(file)
        setPreview(null)
        setJob({
          job_id: started.job_id, file_name: file.name, status: "queued", total_rows: started.total_rows,
          processed_rows: 0, inserted_count: 0, failed_count: 0, failed: [], error: null,
          created_at: new Date().toISOString(), started_at: null, finished_at: null,
        })
        setJobId(started.job_id)
      } catch (err) {
        setError(errorInfo(err, "Gagal memulai import"))
      } finally {
        setImporting(false)
      }
      return
    }
    setImporting(true)
    setPct(10)
    try {
      const res = await runImport(kind, file)
      setPct(100)
      setPreview(null)
      setResult(res)
      onDoneRef.current(res.inserted)
    } catch (err) {
      setError(errorInfo(err, "Pemindahan data gagal"))
    } finally {
      setImporting(false)
    }
  }

  const canImport = !!preview && preview.valid_count > 0 && !(meta.allOrNothing && preview.failed_count > 0)
  const finished = result !== null
  const jobFailed = job?.status === "failed" && !jobRunning

  return (
    <Dialog.Root open={open} scrollBehavior="inside" lazyMount unmountOnExit
      onOpenChange={(d) => { if (!d.open) close() }} onExitComplete={onClose}>
      <Portal>
        <Dialog.Backdrop bg="rgba(0,0,0,0.25)" zIndex={1500} />
        <Dialog.Positioner zIndex={1501}>
          <Dialog.Content bg="white" borderRadius="16px" maxW="760px" w="94vw" shadow="xl">
            <Dialog.Header px="24px" pt="24px" pb="0" display="block">
              <Dialog.Title color="#0D1B3E" fontSize="18px" fontWeight="bold">{meta.title}</Dialog.Title>
              <Text mt="4px" fontSize="14px" color="#475569">{meta.hint}</Text>
            </Dialog.Header>

            <Dialog.Body px="24px" py="16px">
              <Flex flexDir="column" gap="20px">
                <Box>
                  <StepTitle n={1} title="Unduh template" />
                  <Flex gap="8px" flexWrap="wrap">
                    <Button variant="outline" h="40px" px="14px" fontSize="14px" color="#111827" borderColor="#94A3B8" gap="6px"
                      loading={templateBusy} disabled={busy} onClick={() => template("xlsx")}>
                      <LuDownload size={14} /> Excel (.xlsx)
                    </Button>
                    <Button variant="outline" h="40px" px="14px" fontSize="14px" color="#111827" borderColor="#94A3B8" gap="6px"
                      loading={templateBusy} disabled={busy} onClick={() => template("csv")}>
                      <LuDownload size={14} /> CSV
                    </Button>
                  </Flex>
                </Box>

                <Box>
                  <StepTitle n={2} title="Pilih file" />
                  <input ref={inputRef} type="file" hidden aria-label="Pilih file import" disabled={busy}
                    accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    onChange={(e) => pick(e.target.files?.[0] ?? null)} />
                  <Flex gap="10px" align="center" flexWrap="wrap">
                    <Button variant="outline" h="40px" px="14px" fontSize="14px" color="#111827" borderColor="#94A3B8" gap="6px"
                      loading={checking} loadingText="Memeriksa..." disabled={busy || jobRunning} onClick={() => inputRef.current?.click()}>
                      <LuUpload size={14} /> {file ? "Ganti file" : "Pilih file"}
                    </Button>
                    {file && (
                      <Flex align="center" gap="6px">
                        <LuFileSpreadsheet size={14} color="#64748B" />
                        <Text fontSize="14px" color="#1C2833">{file.name}</Text>
                        <Text fontSize="14px" color="#64748B">{fmtFileSize(file.size)}</Text>
                      </Flex>
                    )}
                  </Flex>
                  {fileError && <Text mt="6px" fontSize="14px" color="#B91C1C">{fileError}</Text>}
                </Box>

                <Box>
                  <StepTitle n={3} title="Pratinjau dan impor" />

                  {!file && !finished && <Text fontSize="14px" color="#64748B">Pilih file untuk memeriksa isinya sebelum disimpan.</Text>}
                  {checking && <Text fontSize="14px" color="#64748B">Memeriksa file…</Text>}

                  {preview && !finished && (
                    <Box border="1px solid" borderColor="#E2E8F0" borderRadius="10px" overflow="hidden">
                      <Flex p="12px" gap="8px" align="center" flexWrap="wrap" borderBottom="1px solid" borderColor="#E2E8F0">
                        <Badge bg="#DCFCE7" color="#16A34A" borderRadius="full" px="10px" py="2px">{preview.valid_count} baris valid</Badge>
                        <Badge bg={preview.failed_count ? "#FEE2E2" : "#F1F5F9"} color={preview.failed_count ? "#DC2626" : "#64748B"} borderRadius="full" px="10px" py="2px">
                          {preview.failed_count} baris bermasalah
                        </Badge>
                        <Text fontSize="14px" color="#64748B">dari {preview.total} baris</Text>
                      </Flex>
                      {preview.failed_count > 0 && (
                        <Text px="12px" py="8px" fontSize="14px" color="#92400E" bg="#FFFBEB" borderBottom="1px solid" borderColor="#FDE68A">
                          {meta.allOrNothing
                            ? "Ada baris bermasalah. Impor dibatalkan untuk semua baris sampai file diperbaiki."
                            : "Baris bermasalah dilewati saat impor. Perbaiki di file lalu unggah ulang jika ingin menyertakannya."}
                        </Text>
                      )}
                      <Box maxH="260px" overflow="auto">
                        <Table.Root size="sm">
                          <Table.Header>
                            <Table.Row bg="#F8FAFC">
                              {meta.columns.map((h) => <Table.ColumnHeader key={h} {...colHeader}>{h}</Table.ColumnHeader>)}
                            </Table.Row>
                          </Table.Header>
                          <Table.Body>
                            {preview.preview.map((r) => <PreviewRow key={r.row} kind={kind} r={r} />)}
                          </Table.Body>
                        </Table.Root>
                      </Box>
                      {preview.total > preview.preview.length && (
                        <Text px="12px" py="8px" fontSize="13px" color="#64748B" borderTop="1px solid" borderColor="#E2E8F0">
                          Menampilkan {preview.preview.length} baris pertama dari {preview.total}. Semua baris bermasalah tetap dihitung di atas.
                        </Text>
                      )}
                      {preview.failed.length > 0 && preview.total > preview.preview.length && (
                        <Box px="12px" pb="12px" maxH="140px" overflowY="auto">
                          {preview.failed.map((f) => (
                            <Text key={f.row} fontSize="13px" color="#DC2626">Baris {f.row}: {f.reason}</Text>
                          ))}
                        </Box>
                      )}
                    </Box>
                  )}

                  {importing && (
                    <Box mt="8px">
                      <Flex justify="space-between" mb="6px" fontSize="14px" color="#475569">
                        <Text>Mengimpor…</Text>
                        <Text fontWeight="bold">{Math.round(pct)}%</Text>
                      </Flex>
                      <Bar pct={pct} label="Progres impor" />
                    </Box>
                  )}

                  {job && job.status !== "failed" && (
                    <Box mt="8px">
                      <Flex justify="space-between" mb="6px" fontSize="14px" color="#475569" gap="8px" flexWrap="wrap">
                        <Text fontWeight={job.status === "done" ? "bold" : undefined} color={job.status === "done" ? "#16A34A" : undefined}>
                          {job.status === "done" ? "Impor selesai" : job.status === "queued" ? "Menunggu diproses…" : "Mengimpor di latar belakang…"}
                        </Text>
                        <Text>{job.processed_rows} dari {job.total_rows} baris</Text>
                      </Flex>
                      <Bar pct={job.status === "done" ? 100 : job.total_rows > 0 ? Math.min(100, Math.round((job.processed_rows / job.total_rows) * 100)) : 0} label="Progres impor polis" />
                      {jobRunning && (
                        <Text mt="6px" fontSize="13px" color="#64748B">
                          Import berjalan di latar belakang. Worker memproses antrean sekitar setiap menit, jadi proses bisa menunggu hingga 1 menit sebelum dimulai. Dialog ini memperbarui progres otomatis.
                        </Text>
                      )}
                    </Box>
                  )}

                  {jobFailed && job && (
                    <Box mt="8px">
                      <Flex align="center" gap="8px" color="#DC2626" mb="6px">
                        <LuTriangleAlert size={16} />
                        <Text fontSize="14px" fontWeight="bold" role="alert">{job.error || "Import gagal diproses."}</Text>
                      </Flex>
                      {job.failed.map((f) => (
                        <Text key={f.row} fontSize="13px" color="#DC2626">Baris {f.row}: {f.reason}</Text>
                      ))}
                    </Box>
                  )}

                  {result && <ResultView kind={kind} result={result} />}

                  {error && <Box mt="8px"><ErrorAlert status="error" message={error.message} requestId={error.requestId} /></Box>}
                </Box>
              </Flex>
            </Dialog.Body>

            <Dialog.Footer px="24px" pb="24px" pt="12px" gap="12px" flexWrap="wrap">
              {(finished || jobFailed) && (
                <Button variant="outline" h="44px" px="20px" fontSize="15px" color="#111827" borderColor="#94A3B8" disabled={busy} onClick={reset}>
                  Impor lagi
                </Button>
              )}
              <Button variant="outline" h="44px" px="24px" fontSize="15px" color="#111827" borderColor="#94A3B8" disabled={busy} onClick={close}>
                {finished || job !== null ? "Tutup" : "Batal"}
              </Button>
              {!finished && job === null && (
                <Button h="44px" px="24px" bg="#0D1B3E" color="white" fontSize="15px" fontWeight="semibold" _hover={{ bg: "#1A2F5C" }}
                  loading={importing} loadingText="Mengimpor..." disabled={!canImport || busy} onClick={confirmImport}>
                  {preview ? `Impor ${preview.valid_count} baris valid` : "Impor"}
                </Button>
              )}
            </Dialog.Footer>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

function StepTitle({ n, title }: { n: number; title: string }) {
  return <Text fontSize="15px" fontWeight="bold" color="#0D1B3E" mb="6px">{n}. {title}</Text>
}

function Bar({ pct, label }: { pct: number; label: string }) {
  return (
    <Box h="10px" bg="#E2E8F0" borderRadius="full" overflow="hidden" role="progressbar" aria-label={label}
      aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
      <Box h="100%" bg={pct >= 100 ? "#16A34A" : "#0D1B3E"} borderRadius="full" transition="width 0.6s ease-out, background-color 0.3s" w={`${Math.round(pct)}%`} />
    </Box>
  )
}

function PreviewRow({ kind, r }: { kind: ImportKind; r: ImportPreviewRow }) {
  const ok = r.errors.length === 0
  const cells: ReactNode[] = kind === "customers"
    ? [r.customer_type || "—", r.display_name || "—", r.identifier || "—"]
    : kind === "policies"
      ? [r.policy_number || "—", r.customer_name ?? "—", r.insurer_name ?? "—", r.product_type || "—", r.premium_amount ? fmtIDR(r.premium_amount) : "—"]
      : [r.code || "—", r.description || "—", r.tariff_class || "—"]
  return (
    <Table.Row bg={ok ? undefined : "#FEF2F2"}>
      <Table.Cell {...cell}><Text fontSize="14px" color="#64748B">{r.row}</Text></Table.Cell>
      {cells.map((c, i) => <Table.Cell key={i} {...cell}><Text fontSize="14px">{c}</Text></Table.Cell>)}
      <Table.Cell {...cell}>
        {ok ? (
          <Flex align="center" gap="4px" color="#16A34A"><LuCircleCheck size={13} /><Text fontSize="14px">Valid</Text></Flex>
        ) : (
          <Flex flexDir="column" gap="2px">
            {r.errors.map((m) => (
              <Flex key={m} align="flex-start" gap="4px" color="#DC2626">
                <Box mt="2px" flexShrink={0}><LuTriangleAlert size={12} /></Box>
                <Text fontSize="14px">{m}</Text>
              </Flex>
            ))}
          </Flex>
        )}
      </Table.Cell>
    </Table.Row>
  )
}

const NOUN: Record<ImportKind, string> = { customers: "nasabah", policies: "polis", occupations: "kode okupasi" }

function ResultView({ kind, result }: { kind: ImportKind; result: ImportResult }) {
  const allOk = result.inserted > 0 && result.failed_count === 0
  return (
    <Box>
      <Flex align="flex-start" gap="10px" mb="8px" p="12px" borderRadius="10px"
        bg={allOk ? "#DCFCE7" : "#FFFBEB"} color={allOk ? "#166534" : "#92400E"} role="status">
        <LuCircleCheck size={20} />
        <Box>
          <Text fontSize="15px" fontWeight="bold">
            {allOk ? "Impor berhasil" : result.inserted ? "Impor selesai dengan catatan" : "Tidak ada yang diimpor"}
          </Text>
          <Text fontSize="14px">
            {result.inserted} {NOUN[kind]} diimpor dari {result.total} baris
            {result.failed_count > 0 ? `, ${result.failed_count} baris dilewati` : ""}.
          </Text>
        </Box>
      </Flex>
      {result.failed.length > 0 && (
        <Box>
          <Text fontSize="14px" fontWeight="bold" color="#1C2833" mb="4px">{result.failed_count} baris dilewati</Text>
          <Box maxH="140px" overflowY="auto">
            {result.failed.map((f) => (
              <Text key={f.row} fontSize="13px" color="#DC2626">Baris {f.row}: {f.reason}</Text>
            ))}
          </Box>
        </Box>
      )}
    </Box>
  )
}

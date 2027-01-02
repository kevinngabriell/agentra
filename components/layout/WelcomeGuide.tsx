"use client"

import { Button, Dialog, Flex, Portal, Text } from "@chakra-ui/react"
import { useState, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"

const KEY = "agentra_guide_done"
const STEPS = [
  { title: "Selamat datang di Agentra", body: "Agentra membantu Anda mencatat nasabah, polis, dan mengingatkan kapan polis harus diperpanjang. Panduan ini hanya 4 langkah." },
  { title: "1. Catat nasabah", body: "Buka menu Nasabah di sebelah kiri (atau tombol Nasabah di bagian bawah layar pada HP dan tablet), lalu tekan Tambah Nasabah dan isi datanya." },
  { title: "2. Catat polis", body: "Buka menu Polis, tekan Tambah Polis, lalu ikuti langkah-langkahnya. Kolom bertanda * wajib diisi." },
  { title: "3. Perpanjangan polis", body: "Buka menu Perpanjangan Polis untuk melihat polis yang akan habis. Tekan WhatsApp untuk menghubungi nasabah." },
  { title: "Butuh bantuan?", body: "Tekan tombol hijau Butuh Bantuan di pojok kanan bawah kapan saja. Langkah lengkap setiap pekerjaan ada di halaman Bantuan (agentra.getmovira.com/help)." },
]

function readDone() {
  try { return localStorage.getItem(KEY) === "1" } catch { return true }
}

// Shown once, on the dashboard only; skippable. Stored per-browser so it never nags.
export function WelcomeGuide() {
  const pathname = usePathname()
  const done = useSyncExternalStore(() => () => {}, readDone, () => true)
  const [closed, setClosed] = useState(false)
  const [step, setStep] = useState(0)

  if (done || closed || pathname !== "/agentra/dashboard") return null

  function finish() {
    try { localStorage.setItem(KEY, "1") } catch { /* private mode: it just shows again next visit */ }
    setClosed(true)
  }

  const last = step === STEPS.length - 1
  const s = STEPS[step]

  return (
    // Chakra's Dialog traps focus, focuses the first control, closes on Escape and restores focus (FI-20).
    <Dialog.Root open placement="center" onOpenChange={({ open }) => { if (!open) finish() }}>
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner p="16px">
          <Dialog.Content borderRadius="16px" p="24px" maxW="480px" w="100%" aria-label="Panduan singkat">
            <Text fontSize="13px" color="#475569" mb="4px">Langkah {step + 1} dari {STEPS.length}</Text>
            <Dialog.Title fontSize="22px" fontWeight="bold" color="#0F172A" mb="8px">{s.title}</Dialog.Title>
            <Dialog.Description fontSize="17px" color="#1E293B" lineHeight="1.6">{s.body}</Dialog.Description>
            <Flex mt="24px" gap="12px" justify="space-between" wrap="wrap">
              <Button variant="ghost" minH="48px" fontSize="15px" color="#475569" onClick={finish}>Lewati</Button>
              <Flex gap="8px">
                {step > 0 && <Button variant="outline" minH="48px" fontSize="15px" onClick={() => setStep(step - 1)}>Kembali</Button>}
                <Button minH="48px" fontSize="15px" bg="#1D4ED8" color="white" onClick={() => (last ? finish() : setStep(step + 1))}>
                  {last ? "Mulai Pakai" : "Lanjut"}
                </Button>
              </Flex>
            </Flex>
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  )
}

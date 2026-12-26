import type { Metadata } from "next"
import { LegalPage, type LegalSection } from "@/components/LegalPage"
import { PARENT_NAME, SUPPORT_EMAIL, SUPPORT_WHATSAPP_DISPLAY } from "../seo"

export const metadata: Metadata = {
  title: "Syarat & Ketentuan",
  description:
    "Syarat dan ketentuan penggunaan Agentra, platform CRM untuk agen asuransi: akun, langganan, data nasabah, dan tanggung jawab.",
  alternates: {
    canonical: "/terms",
  },
}

const SECTIONS: LegalSection[] = [
  {
    title: "Layanan",
    paragraphs: [
      "Agentra adalah perangkat lunak untuk mencatat nasabah, polis, perpanjangan, klaim, dan komisi. Agentra bukan perusahaan asuransi, pialang, atau agen, dan tidak menerbitkan polis. Ketentuan polis mengikuti dokumen resmi perusahaan asuransi.",
    ],
  },
  {
    title: "Akun dan keamanan",
    items: [
      "Data pendaftaran harus benar, dan nomor WhatsApp harus milik Anda karena dipakai untuk verifikasi dan pemulihan akun.",
      "Anda bertanggung jawab menjaga password serta aktivitas pengguna yang Anda beri akses, termasuk sub-agen.",
      "Segera hubungi kami bila mencurigai akses tanpa izin.",
    ],
  },
  {
    title: "Langganan dan pembayaran",
    paragraphs: [
      "Paket Starter gratis dengan batasan yang tercantum di halaman harga. Paket berbayar aktif setelah pembayaran dikonfirmasi; sebelum itu akun berjalan dengan batasan Starter. Harga dan isi paket dapat berubah dan perubahannya berlaku untuk periode tagihan berikutnya.",
    ],
  },
  {
    title: "Data nasabah",
    items: [
      "Data yang Anda masukkan tetap milik Anda atau perusahaan Anda.",
      "Anda memastikan punya dasar yang sah (misalnya persetujuan nasabah) untuk mencatat data mereka dan mengirim pesan kepada mereka, sesuai UU PDP.",
      "Kami memproses data tersebut hanya untuk menjalankan layanan, sebagaimana dijelaskan di Kebijakan Privasi.",
    ],
  },
  {
    title: "Penggunaan yang dilarang",
    items: [
      "Mengirim spam atau pesan menyesatkan, termasuk lewat fitur WhatsApp.",
      "Memasukkan data yang diperoleh secara melawan hukum.",
      "Mencoba mengakses data perusahaan lain, mengganggu layanan, atau menguji keamanannya tanpa izin tertulis.",
    ],
  },
  {
    title: "Ketersediaan dan tanggung jawab",
    paragraphs: [
      "Kami berupaya menjaga layanan tetap tersedia, tetapi tidak menjamin bebas gangguan. Pengingat dan perhitungan (termasuk premi dan komisi) adalah alat bantu; periksa kembali sebelum dipakai untuk keputusan, dan simpan salinan data penting lewat fitur ekspor.",
      "Sejauh diizinkan hukum, kami tidak bertanggung jawab atas kerugian tidak langsung, seperti kehilangan keuntungan atau polis yang terlewat diperpanjang.",
    ],
  },
  {
    title: "Penghentian",
    paragraphs: [
      "Anda dapat berhenti kapan saja. Kami dapat menangguhkan akun yang melanggar ketentuan ini atau hukum yang berlaku. Sebelum menutup akun, ekspor data yang masih Anda perlukan.",
    ],
  },
  {
    title: "Perubahan, hukum, dan kontak",
    paragraphs: [
      `Ketentuan ini dapat diperbarui oleh ${PARENT_NAME}; perubahan penting diumumkan di halaman ini dengan tanggal berlaku yang baru. Ketentuan ini tunduk pada hukum Republik Indonesia.`,
      `Kontak: ${SUPPORT_EMAIL} atau WhatsApp ${SUPPORT_WHATSAPP_DISPLAY}.`,
    ],
  },
]

export default function TermsPage() {
  return (
    <LegalPage
      title="Syarat & Ketentuan"
      intro="Dengan mendaftar atau memakai Agentra, Anda menyetujui ketentuan berikut."
      sections={SECTIONS}
    />
  )
}

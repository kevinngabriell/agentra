import type { Metadata } from "next"
import { LegalPage, type LegalSection } from "@/components/LegalPage"
import { PARENT_NAME, SUPPORT_EMAIL, SUPPORT_WHATSAPP_DISPLAY } from "../seo"

export const metadata: Metadata = {
  title: "Kebijakan Privasi",
  description:
    "Kebijakan privasi Agentra: data yang kami proses, untuk apa, siapa yang menerimanya, dan hak Anda menurut UU Pelindungan Data Pribadi (UU PDP).",
  alternates: {
    canonical: "/privacy",
  },
}

const SECTIONS: LegalSection[] = [
  {
    title: "Siapa yang bertanggung jawab",
    paragraphs: [
      `Agentra dikelola oleh ${PARENT_NAME}, software house di Tangerang. Untuk data akun Anda, kami bertindak sebagai Pengendali Data Pribadi.`,
      "Untuk data nasabah yang Anda masukkan, Anda (agen atau perusahaan Anda) adalah Pengendali Data Pribadi dan kami memprosesnya atas perintah Anda sebagai Prosesor, sebagaimana diatur UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi (UU PDP).",
    ],
  },
  {
    title: "Data yang diproses",
    items: [
      "Data akun: nama, email, nomor telepon, nama bisnis, kota, paket langganan, dan catatan persetujuan Anda (versi dokumen, waktu, alamat IP, dan jenis peramban).",
      "Data yang Anda masukkan tentang nasabah: identitas (termasuk NIK, NPWP, dan tanggal lahir bila diisi), kontak, alamat, data polis, klaim, pembayaran, serta dokumen yang diunggah.",
      "Data teknis: catatan permintaan ke server (waktu, halaman yang diakses, alamat IP, dan pengguna) untuk keamanan dan pemecahan masalah.",
    ],
  },
  {
    title: "Tujuan pemrosesan",
    items: [
      "Menyediakan layanan yang Anda daftarkan, termasuk pengingat jatuh tempo dan pesan WhatsApp yang Anda kirim.",
      "Memverifikasi akun, menagih langganan, dan memberi bantuan.",
      "Menjaga keamanan layanan, mencegah penyalahgunaan, dan memenuhi kewajiban hukum.",
    ],
    paragraphs: ["Kami tidak menjual data Anda atau data nasabah Anda, dan tidak memakainya untuk iklan."],
  },
  {
    title: "Pihak yang ikut memproses data",
    paragraphs: [
      "Data hanya diteruskan sejauh diperlukan untuk menjalankan layanan: penyedia server dan basis data, penyedia penyimpanan berkas (untuk dokumen yang Anda unggah), penyedia jaringan dan keamanan web, serta WhatsApp untuk pesan yang dikirim lewat Agentra. Data juga dapat diberikan kepada pihak berwenang bila diwajibkan oleh hukum.",
    ],
  },
  {
    title: "Cookie dan penyimpanan di peramban",
    items: [
      "Cookie sesi yang tidak bisa dibaca skrip halaman, agar Anda tetap masuk. Jika Anda tidak mencentang \"Ingat Saya\", cookie ini hilang saat peramban ditutup.",
      "Cookie penanda bahwa Anda sudah masuk, serta alamat email yang Anda minta untuk diingat.",
      "Kami tidak memasang cookie iklan atau pelacak pihak ketiga.",
    ],
  },
  {
    title: "Keamanan",
    paragraphs: [
      "Sambungan ke Agentra memakai HTTPS, password disimpan dalam bentuk hash, dan data setiap perusahaan dipisahkan. Tidak ada sistem yang bebas risiko. Bila terjadi kegagalan pelindungan data pribadi, kami memberi tahu pihak yang terdampak dan lembaga yang berwenang sesuai tenggat UU PDP.",
    ],
  },
  {
    title: "Penyimpanan dan penghapusan",
    paragraphs: [
      "Data disimpan selama akun Anda aktif. Dokumen yang Anda hapus di aplikasi tidak lagi ditampilkan. Untuk penghapusan permanen atau penutupan akun, hubungi kami. Data yang wajib disimpan menurut hukum tetap disimpan selama masa yang diwajibkan.",
    ],
  },
  {
    title: "Hak Anda",
    paragraphs: [
      "Anda dapat meminta akses, salinan, perbaikan, penghapusan, atau pembatasan pemrosesan data pribadi Anda, serta menarik persetujuan. Menarik persetujuan dapat membuat layanan tidak bisa dipakai. Nasabah yang ingin menggunakan haknya atas data yang dicatat agen dapat menghubungi agen tersebut; kami membantu agen memenuhi permintaan itu.",
    ],
  },
  {
    title: "Perubahan dan kontak",
    paragraphs: [
      "Perubahan penting akan diumumkan di halaman ini dengan tanggal berlaku yang baru.",
      `Pertanyaan atau permintaan terkait data: ${SUPPORT_EMAIL} atau WhatsApp ${SUPPORT_WHATSAPP_DISPLAY}.`,
    ],
  },
]

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Kebijakan Privasi"
      intro="Kebijakan ini menjelaskan data pribadi apa yang diproses saat Anda memakai Agentra, untuk apa, dan apa hak Anda."
      sections={SECTIONS}
    />
  )
}

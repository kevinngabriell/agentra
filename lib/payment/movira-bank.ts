// Rekening default Movira untuk pembayaran paket (cadangan, sama dengan Aluria: constants/payment.js).
// Dipakai di halaman verifikasi hanya bila server tidak mengirim rincian transfer (rekening di
// system_setting belum diatur). Sumber utama tetap billing.bank_account di movira_core_dev.
export const MOVIRA_BANK_ACCOUNT = {
  bankName: "BCA",
  accountNumber: "0292470167",
  accountHolder: "Kevin Gabriel Florentino",
} as const

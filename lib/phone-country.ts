// Nomor telepon dengan pilihan kode negara (sama dengan daftar di Aluria, utils/phone.js).
// Format di API: kode negara + digit nasional tanpa "+", mis. "628114411307" atau "6598765432".
// Default Indonesia (62). Nomor lama "08…" tanpa kode dibaca sebagai Indonesia.

export interface PhoneCountry {
  iso: string
  name: string
  dial: string // kode tanpa "+"
}

export const PHONE_COUNTRIES: PhoneCountry[] = [
  { iso: "ID", name: "Indonesia", dial: "62" },
  { iso: "MY", name: "Malaysia", dial: "60" },
  { iso: "SG", name: "Singapura", dial: "65" },
  { iso: "PH", name: "Filipina", dial: "63" },
  { iso: "TH", name: "Thailand", dial: "66" },
  { iso: "VN", name: "Vietnam", dial: "84" },
  { iso: "KH", name: "Kamboja", dial: "855" },
  { iso: "LA", name: "Laos", dial: "856" },
  { iso: "MM", name: "Myanmar", dial: "95" },
  { iso: "BN", name: "Brunei", dial: "673" },
  { iso: "TL", name: "Timor-Leste", dial: "670" },
  { iso: "CN", name: "Tiongkok", dial: "86" },
  { iso: "HK", name: "Hong Kong", dial: "852" },
  { iso: "TW", name: "Taiwan", dial: "886" },
  { iso: "JP", name: "Jepang", dial: "81" },
  { iso: "KR", name: "Korea Selatan", dial: "82" },
  { iso: "IN", name: "India", dial: "91" },
  { iso: "PK", name: "Pakistan", dial: "92" },
  { iso: "BD", name: "Bangladesh", dial: "880" },
  { iso: "LK", name: "Sri Lanka", dial: "94" },
  { iso: "NP", name: "Nepal", dial: "977" },
  { iso: "AE", name: "Uni Emirat Arab", dial: "971" },
  { iso: "SA", name: "Arab Saudi", dial: "966" },
  { iso: "QA", name: "Qatar", dial: "974" },
  { iso: "KW", name: "Kuwait", dial: "965" },
  { iso: "OM", name: "Oman", dial: "968" },
  { iso: "IL", name: "Israel", dial: "972" },
  { iso: "TR", name: "Turki", dial: "90" },
  { iso: "EG", name: "Mesir", dial: "20" },
  { iso: "ZA", name: "Afrika Selatan", dial: "27" },
  { iso: "NG", name: "Nigeria", dial: "234" },
  { iso: "KE", name: "Kenya", dial: "254" },
  { iso: "GB", name: "Inggris", dial: "44" },
  { iso: "IE", name: "Irlandia", dial: "353" },
  { iso: "NL", name: "Belanda", dial: "31" },
  { iso: "BE", name: "Belgia", dial: "32" },
  { iso: "FR", name: "Prancis", dial: "33" },
  { iso: "DE", name: "Jerman", dial: "49" },
  { iso: "ES", name: "Spanyol", dial: "34" },
  { iso: "IT", name: "Italia", dial: "39" },
  { iso: "PT", name: "Portugal", dial: "351" },
  { iso: "CH", name: "Swiss", dial: "41" },
  { iso: "AT", name: "Austria", dial: "43" },
  { iso: "SE", name: "Swedia", dial: "46" },
  { iso: "NO", name: "Norwegia", dial: "47" },
  { iso: "DK", name: "Denmark", dial: "45" },
  { iso: "PL", name: "Polandia", dial: "48" },
  { iso: "GR", name: "Yunani", dial: "30" },
  { iso: "RU", name: "Rusia", dial: "7" },
  { iso: "US", name: "Amerika Serikat", dial: "1" },
  { iso: "MX", name: "Meksiko", dial: "52" },
  { iso: "BR", name: "Brasil", dial: "55" },
  { iso: "AR", name: "Argentina", dial: "54" },
  { iso: "CL", name: "Chile", dial: "56" },
  { iso: "CO", name: "Kolombia", dial: "57" },
  { iso: "PE", name: "Peru", dial: "51" },
  { iso: "AU", name: "Australia", dial: "61" },
  { iso: "NZ", name: "Selandia Baru", dial: "64" },
]

export const PHONE_DEFAULT_DIAL = "62"
export const PHONE_NATIONAL_MAX = 13

/** Bendera dari kode ISO (regional indicator). */
export const countryFlag = (iso: string) =>
  String.fromCodePoint(...[...iso].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))

// Kode terpanjang dicek dulu, supaya "855" menang atas "85" dan "1" tidak salah cocok.
const DIALS_LONGEST_FIRST = [...PHONE_COUNTRIES].sort((a, b) => b.dial.length - a.dial.length)

/** Memecah nilai API menjadi { dial, national }. Tanpa kode yang cocok, dibaca sebagai Indonesia. */
export function splitCountryPhone(value: string | null | undefined): { dial: string; national: string } {
  const digits = String(value ?? "").replace(/\D/g, "")
  if (!digits) return { dial: PHONE_DEFAULT_DIAL, national: "" }
  // "08…" (format lama) → Indonesia, buang 0 di depan.
  if (digits.startsWith("0")) return { dial: PHONE_DEFAULT_DIAL, national: digits.replace(/^0+/, "") }
  const match = DIALS_LONGEST_FIRST.find((c) => digits.startsWith(c.dial))
  if (match) return { dial: match.dial, national: digits.slice(match.dial.length).replace(/^0+/, "") }
  return { dial: PHONE_DEFAULT_DIAL, national: digits }
}

/** Menggabungkan kode dan digit nasional menjadi nilai API. Kosong jika belum diisi. */
export const joinCountryPhone = (dial: string, national: string) => (national ? `${dial}${national}` : "")

/** Tampilan digit nasional: Indonesia dikelompokkan "811-4411-307", negara lain apa adanya. */
export function formatNational(dial: string, national: string): string {
  if (dial !== PHONE_DEFAULT_DIAL) return national
  return [national.slice(0, 3), national.slice(3, 7), national.slice(7)].filter(Boolean).join("-")
}

// Aturan format telepon untuk form: diperiksa saat mengetik dan saat simpan. Kosong tidak dianggap salah (wajib dicek terpisah).
export const PHONE_MIN_DIGITS = 8

/** Pesan error untuk nilai API; undefined jika kosong atau sudah sesuai. */
export function phoneFieldError(label: string, value: string): string | undefined {
  const n = splitCountryPhone(value).national.length
  if (n === 0) return undefined
  if (n < PHONE_MIN_DIGITS) return `${label} minimal ${PHONE_MIN_DIGITS} digit`
  if (n > PHONE_NATIONAL_MAX) return `${label} maksimal ${PHONE_NATIONAL_MAX} digit`
  return undefined
}

/** Nilai API dari data tersimpan (format lama "08…" ikut dinormalisasi ke kode 62). */
export const toPhoneValue = (raw?: string | null) => { const { dial, national } = splitCountryPhone(raw); return joinCountryPhone(dial, national) }

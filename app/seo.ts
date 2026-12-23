// Shared SEO constants for metadata, robots, sitemap, OG image and JSON-LD.
// Not a route file: Next.js only treats page/layout/route/metadata files in app/ as routes.

// Production domain. NEXT_PUBLIC_SITE_URL overrides it (e.g. for a staging build).
const DEFAULT_SITE_URL = "https://agentra.getmovira.com";

function resolveSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return DEFAULT_SITE_URL;
  try {
    // Normalise to an origin-style URL without a trailing slash.
    return new URL(raw).toString().replace(/\/+$/, "");
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export const SITE_URL = resolveSiteUrl();
export const SITE_NAME = "Agentra";

// Real, deliverable contact details (the old halo@agentra.id mailbox does not exist).
// One source for the WhatsApp number: NEXT_PUBLIC_SUPPORT_WHATSAPP (also used by the in-app help button),
// with the production number as fallback. The email can be switched to a role alias without a code change.
const WA_DIGITS = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? "").replace(/\D/g, "") || "628114411307";
export const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL || "kevin@getmovira.com";
export const SUPPORT_WHATSAPP_E164 = `+${WA_DIGITS}`;
export const SUPPORT_WHATSAPP_DISPLAY = WA_DIGITS.startsWith("62")
  ? `+62 ${WA_DIGITS.slice(2, 5)}-${WA_DIGITS.slice(5, 9)}-${WA_DIGITS.slice(9)}`
  : SUPPORT_WHATSAPP_E164;
export const SUPPORT_WHATSAPP_URL = `https://wa.me/${WA_DIGITS}`;

// Agentra is built by Movira, a software house in Tangerang.
export const PARENT_NAME = "Movira";
export const PARENT_URL = "https://getmovira.com";

// Primary targets for the landing page: "CRM asuransi" as head term, "aplikasi agen asuransi",
// and a qualifier ("agen asuransi umum") so life-insurance agents are not attracted.
// Keep HOME_TITLE <= 60 characters and HOME_DESCRIPTION <= 160 characters.
export const HOME_TITLE = "Aplikasi CRM Asuransi untuk Agen Asuransi Umum | Agentra";
export const HOME_DESCRIPTION =
  "CRM asuransi untuk agen asuransi umum: kelola polis kebakaran, kendaraan, cargo, koasuransi, pengingat renewal via WhatsApp, dan komisi. Coba gratis.";

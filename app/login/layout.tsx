import type { Metadata } from "next";
import { connection } from "next/server";
import type { ReactNode } from "react";

// page.tsx is a Client Component and can't export metadata, so it lives in this layout.
export const metadata: Metadata = {
  title: "Masuk",
  description: "Masuk ke akun Agentra untuk mengelola polis, nasabah, renewal, dan komisi Anda.",
  alternates: {
    canonical: "/login",
  },
  // Utility page: keep it out of search results, but let crawlers follow its links.
  robots: {
    index: false,
    follow: true,
    googleBot: {
      index: false,
      follow: true,
    },
  },
};

// The login page reads stored tokens, so it gets the nonce-based CSP (proxy.ts), which needs
// per-request rendering.
export default async function LoginLayout({ children }: { children: ReactNode }) {
  await connection();
  return <>{children}</>;
}

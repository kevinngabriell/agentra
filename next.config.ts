import type { NextConfig } from "next";

// Content-Security-Policy is not set here: proxy.ts sends it per request so pages that hold
// session tokens can use a nonce (see lib/security/csp.ts). Setting it here too would stack a
// second, weaker policy on top of it.
const nextConfig: NextConfig = {
  // Do not advertise the framework in an X-Powered-By header.
  poweredByHeader: false,
  experimental: {
    optimizePackageImports: ["@chakra-ui/react"],
  },
  async redirects() {
    return [
      // The commissions page used to live at the misspelled /agentra/commisions.
      { source: "/agentra/commisions", destination: "/agentra/commissions", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Keeps window.opener from reaching other origins (payment pages, SSO).
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // No `preload`: that is a long-lived commitment for every subdomain and has to be
          // submitted to hstspreload.org deliberately, not switched on from app config.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;

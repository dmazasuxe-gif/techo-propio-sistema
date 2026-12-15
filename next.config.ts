import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    'puppeteer-core',
    '@sparticuz/chromium',
    'puppeteer',
    'form-data',
    'node-fetch',
    'ws',
    'pdfkit',
    'pdf-parse',
  ],
  // Cabeceras de seguridad para todas las páginas y rutas de la API
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
          { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
        ],
      },
    ];
  },
  outputFileTracingExcludes: {
    '/api/presupuesto/pdf': ['./scripts/**'],
    '/api/obras/cronograma/pdf': ['./scripts/**'],
  },
};

export default nextConfig;

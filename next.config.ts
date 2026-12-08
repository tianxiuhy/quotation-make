import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3', 'pdfkit'],
  experimental: {
    serverActions: { bodySizeLimit: '50mb' },
  },
  webpack: (config) => {
    config.cache = false
    return config
  },
}

export default nextConfig

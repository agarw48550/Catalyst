const path = require('node:path')
const { wgslTurbopackRule } = require('@vgpu/wgsl/next')

/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },
  outputFileTracingRoot: __dirname,
  turbopack: {
    root: path.resolve(__dirname),
    rules: {
      '*.wgsl': wgslTurbopackRule({ minify: true }),
    },
  },
  webpack(config) {
    config.module.rules.push({
      test: /\.wgsl$/,
      loader: '@vgpu/wgsl/loader-webpack',
      options: { minify: true },
    })
    return config
  },
  images: {
    domains: [],
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
    ],
  },
}

module.exports = nextConfig

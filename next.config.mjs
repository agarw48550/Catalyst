/** @type {import('next').NextConfig} */
const nextConfig = {
  // App Router is default in Next.js 15+
  experimental: {
    optimizePackageImports: ['lucide-react', '@clerk/nextjs', '@clerk/clerk-react'],
  },
}

export default nextConfig

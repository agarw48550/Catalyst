import type { MetadataRoute } from 'next'

const site = (process.env.NEXT_PUBLIC_SITE_URL || 'https://catalyst-sooty.vercel.app').replace(/\/$/, '')

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ['/', '/about', '/features', '/jobs', '/interview', '/pitch', '/auth/login', '/auth/signup']
  return paths.map((path) => ({
    url: `${site}${path}`,
    changeFrequency: path === '/' ? 'weekly' : 'monthly',
    priority: path === '/' ? 1 : 0.7,
  }))
}

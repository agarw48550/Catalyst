import type { MetadataRoute } from 'next'

const site = process.env.NEXT_PUBLIC_SITE_URL || 'https://catalyst-sooty.vercel.app'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/dashboard', '/applications', '/settings', '/api/', '/e2e/'],
    },
    sitemap: `${site.replace(/\/$/, '')}/sitemap.xml`,
  }
}

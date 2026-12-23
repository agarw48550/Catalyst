'use client'

import { useEffect } from 'react'
import { useLanguage } from '@/lib/i18n/context'
import type { Language } from '@/lib/i18n/languages'

const LOADED = new Set<string>()

async function ensureFontVariable(lang: Language) {
  const root = document.documentElement
  if (lang === 'hi' || lang === 'mr') {
    if (LOADED.has('devanagari')) return
    const { notoSansDevanagari } = await import('@/app/fonts/noto-devanagari')
    root.classList.add(notoSansDevanagari.variable)
    LOADED.add('devanagari')
    return
  }
  if (lang === 'or') {
    if (LOADED.has('oriya')) return
    const { notoSansOriya } = await import('@/app/fonts/noto-oriya')
    root.classList.add(notoSansOriya.variable)
    LOADED.add('oriya')
    return
  }
  if (lang === 'ta') {
    if (LOADED.has('tamil')) return
    const { notoSansTamil } = await import('@/app/fonts/noto-tamil')
    root.classList.add(notoSansTamil.variable)
    LOADED.add('tamil')
    return
  }
  if (lang === 'zh') {
    if (LOADED.has('sc')) return
    const { notoSansSC } = await import('@/app/fonts/noto-sc')
    root.classList.add(notoSansSC.variable)
    LOADED.add('sc')
    return
  }
  if (lang === 'ar') {
    if (LOADED.has('arabic')) return
    const { notoSansArabic } = await import('@/app/fonts/noto-arabic')
    root.classList.add(notoSansArabic.variable)
    LOADED.add('arabic')
  }
}

/** Loads Noto script fonts only when the active locale needs them. */
export function LocaleFonts() {
  const { lang } = useLanguage()

  useEffect(() => {
    void ensureFontVariable(lang)
  }, [lang])

  return null
}

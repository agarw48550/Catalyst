import type { Language } from '@/lib/i18n/languages'
import type { JobPoll } from './poll'

const FALLBACK_STEPS: Record<Language, string[]> = {
  en: ['Open the listing link.', 'Read the role and requirements.', 'Apply on the employer site.'],
  hi: ['लिस्टिंग लिंक खोलें।', 'भूमिका और ज़रूरतें पढ़ें।', 'नियोक्ता की साइट पर आवेदन करें।'],
  mr: ['सूची दुवा उघडा.', 'भूमिका आणि आवश्यकता वाचा.', 'नियोक्त्याच्या साइटवर अर्ज करा.'],
  or: ['ତାଲିକା ଲିଙ୍କ୍ ଖୋଲନ୍ତୁ।', 'ଭୂମିକା ଏବଂ ଆବଶ୍ୟକତା ପଢନ୍ତୁ।', 'ନିଯୁକ୍ତିଦାତା ସାଇଟରେ ଆବେଦନ କରନ୍ତୁ।'],
  zh: ['打开职位链接。', '阅读岗位和要求。', '在雇主网站上申请。'],
  ta: ['பட்டியல் இணைப்பைத் திறக்கவும்.', 'பதவி மற்றும் தேவைகளைப் படிக்கவும்.', 'முதலாளியின் தளத்தில் விண்ணப்பிக்கவும்.'],
  ms: ['Buka pautan penyenaraian.', 'Baca peranan dan syarat.', 'Mohon di laman majikan.'],
  es: ['Abre el enlace de la oferta.', 'Lee el puesto y los requisitos.', 'Solicita en el sitio del empleador.'],
  fr: ['Ouvrez le lien de l’offre.', 'Lisez le poste et les exigences.', 'Postulez sur le site de l’employeur.'],
  ar: ['افتح رابط الإعلان.', 'اقرأ الدور والمتطلبات.', 'قدّم الطلب على موقع صاحب العمل.'],
  sw: ['Fungua kiungo cha orodha.', 'Soma jukumu na mahitaji.', 'Omba kwenye tovuti ya mwajiri.'],
}

const SEE_LISTING: Record<Language, string> = {
  en: 'See listing',
  hi: 'लिस्टिंग देखें',
  mr: 'सूची पहा',
  or: 'ତାଲିକା ଦେଖନ୍ତୁ',
  zh: '查看职位',
  ta: 'பட்டியலைப் பார்க்க',
  ms: 'Lihat senarai',
  es: 'Ver oferta',
  fr: 'Voir l’offre',
  ar: 'عرض الإعلان',
  sw: 'Angalia orodha',
}

const COMMON_TOOLS = [
  'SQL',
  'Python',
  'Excel',
  'Tableau',
  'Power BI',
  'Figma',
  'JavaScript',
  'TypeScript',
  'React',
  'Java',
  'R',
  'AWS',
  'Salesforce',
  'Photoshop',
  'Illustrator',
]

function langOf(poll: JobPoll): Language {
  return (poll.language in FALLBACK_STEPS ? poll.language : 'en') as Language
}

export interface WhySuggestedOptions {
  verifiedLocation?: string | null
  verifiedRemote?: boolean
  matchedSkill?: string | null
  salary?: string | null
  duration?: string | null
}

/** Pull concrete match facts from a listing for the Why line. */
export function extractWhyFacts(
  poll: JobPoll,
  listing: { title?: string; description?: string; location?: string; verifiedRemote?: boolean; salary?: string | null }
): WhySuggestedOptions {
  const haystack = `${listing.title || ''} ${listing.description || ''}`
  const skillBits = (poll.skills || '')
    .split(/[,;/|]/)
    .map((bit) => bit.trim())
    .filter((bit) => bit.length >= 2)
  const matchedSkill =
    skillBits.find((skill) => new RegExp(`\\b${escapeRegExp(skill)}\\b`, 'i').test(haystack)) ||
    COMMON_TOOLS.find((tool) => new RegExp(`\\b${escapeRegExp(tool)}\\b`, 'i').test(haystack)) ||
    null

  const salaryMatch =
    haystack.match(/(?:\$|₹|£|€)\s?\d[\d,]*(?:\s*[-–]\s*(?:\$|₹|£|€)?\s?\d[\d,]*)?(?:\s*(?:\/|per)\s*(?:hour|hr|month|mo|year|yr))?/i) ||
    haystack.match(/\b\d+\s*(?:k|lakh|lac)\b(?:\s*(?:\/|per)\s*(?:month|year))?/i)
  const durationMatch = haystack.match(/\b(\d+\s*[-–]?\s*\d*\s*(?:month|months|week|weeks))\b/i)

  const location = (listing.location || '').trim()
  return {
    verifiedRemote: Boolean(listing.verifiedRemote),
    verifiedLocation:
      listing.verifiedRemote
        ? 'Remote'
        : location && !/^not remote:/i.test(location) && !/^see listing$/i.test(location)
          ? location
          : null,
    matchedSkill,
    salary: listing.salary || salaryMatch?.[0] || null,
    duration: durationMatch?.[1] || null,
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function joinFacts(facts: string[]): string {
  if (facts.length === 0) return ''
  if (facts.length === 1) return facts[0]
  if (facts.length === 2) return `${facts[0]}, and ${facts[1]}`
  return `${facts.slice(0, -1).join(', ')}, and ${facts[facts.length - 1]}`
}

export function fallbackWhySuggested(
  poll: JobPoll,
  options: WhySuggestedOptions = {}
): string {
  const field = poll.field.trim() || 'this role'
  const wantsRemote =
    poll.workplace === 'remote' || /\bremote\b/i.test(poll.location.trim())
  const rawLocation = (options.verifiedLocation || '').trim()
  const location =
    options.verifiedRemote && wantsRemote
      ? 'Remote'
      : rawLocation &&
          !/^see listing$/i.test(rawLocation) &&
          !/^not remote:/i.test(rawLocation)
        ? rawLocation
        : ''

  const facts: string[] = []
  if (options.verifiedRemote) facts.push('remote work is verified on the listing')
  if (options.matchedSkill) facts.push(`it mentions ${options.matchedSkill}`)
  if (options.salary) facts.push(`pay is listed around ${options.salary}`)
  if (options.duration) facts.push(`the role runs about ${options.duration}`)
  const factClause = joinFacts(facts)

  // English gets the concrete fact clause; other languages keep the short location form.
  if (langOf(poll) === 'en') {
    if (factClause && location) {
      return `This listing fits your search for ${field} in ${location}: ${factClause}.`
    }
    if (factClause) {
      return `This listing fits your search for ${field}: ${factClause}.`
    }
    if (location) {
      return `This listing fits your search for ${field} in ${location}.`
    }
    return `This listing fits your search for ${field}.`
  }

  switch (langOf(poll)) {
    case 'hi':
      return location
        ? `यह लिस्टिंग आपकी “${field}” खोज से ${location} में मेल खाती है।`
        : `यह लिस्टिंग आपकी “${field}” खोज से मेल खाती है।`
    case 'mr':
      return location
        ? `ही यादी तुमच्या “${field}” शोधाशी ${location} मध्ये जुळते.`
        : `ही यादी तुमच्या “${field}” शोधाशी जुळते.`
    case 'or':
      return location
        ? `ଏହି ତାଲିକା ଆପଣଙ୍କ “${field}” ଖୋଜ ସହିତ ${location} ରେ ମେଳ ଖାଏ।`
        : `ଏହି ତାଲିକା ଆପଣଙ୍କ “${field}” ଖୋଜ ସହିତ ମେଳ ଖାଏ।`
    case 'zh':
      return location
        ? `该职位符合你对“${field}”在${location}的搜索。`
        : `该职位符合你对“${field}”的搜索。`
    case 'ta':
      return location
        ? `இந்தப் பட்டியல் உங்கள் “${field}” தேடலுடன் ${location} இல் பொருந்துகிறது.`
        : `இந்தப் பட்டியல் உங்கள் “${field}” தேடலுடன் பொருந்துகிறது.`
    case 'ms':
      return location
        ? `Penyenaraian ini sesuai carian “${field}” anda di ${location}.`
        : `Penyenaraian ini sesuai carian “${field}” anda.`
    case 'es':
      return location
        ? `Esta oferta encaja con tu búsqueda de “${field}” en ${location}.`
        : `Esta oferta encaja con tu búsqueda de “${field}”.`
    case 'fr':
      return location
        ? `Cette offre correspond à votre recherche « ${field} » à ${location}.`
        : `Cette offre correspond à votre recherche « ${field} ».`
    case 'ar':
      return location
        ? `يتوافق هذا الإعلان مع بحثك عن «${field}» في ${location}.`
        : `يتوافق هذا الإعلان مع بحثك عن «${field}».`
    case 'sw':
      return location
        ? `Orodha hii inalingana na utafutaji wako wa “${field}” katika ${location}.`
        : `Orodha hii inalingana na utafutaji wako wa “${field}”.`
    default:
      return location
        ? `This listing fits your search for ${field} in ${location}.`
        : `This listing fits your search for ${field}.`
  }
}

export function fallbackApplySteps(poll: JobPoll): string[] {
  return FALLBACK_STEPS[langOf(poll)]
}

export function seeListingLabel(language: Language | string): string {
  return SEE_LISTING[(language in SEE_LISTING ? language : 'en') as Language]
}

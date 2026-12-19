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
  age?: number | null
  interests?: string | null
  title?: string | null
  company?: string | null
}

/** Pull concrete match facts from a listing for the Why line. */
export function extractWhyFacts(
  poll: JobPoll,
  listing: {
    title?: string
    description?: string
    location?: string
    verifiedRemote?: boolean
    /** Only pass JSON-LD baseSalary (or another trusted structured salary). */
    salary?: string | null
  },
  profile: { age?: number | null; interests?: string | null; title?: string | null; company?: string | null } = {}
): WhySuggestedOptions {
  const haystack = `${listing.title || ''} ${listing.description || ''}`
  const skillBits = (poll.skills || '')
    .split(/[,;/|]/)
    .map((bit) => bit.trim())
    .filter((bit) => bit.length >= 2)
  const interestBits = String(profile.interests || '')
    .split(/[,;/|]/)
    .map((bit) => bit.trim())
    .filter((bit) => bit.length >= 2)
  const matchedSkill =
    skillBits.find((skill) => new RegExp(`\\b${escapeRegExp(skill)}\\b`, 'i').test(haystack)) ||
    interestBits.find((skill) => new RegExp(`\\b${escapeRegExp(skill)}\\b`, 'i').test(haystack)) ||
    COMMON_TOOLS.find((tool) => new RegExp(`\\b${escapeRegExp(tool)}\\b`, 'i').test(haystack)) ||
    null

  const durationMatch = haystack.match(/\b(\d+\s*[-–]?\s*\d*\s*(?:month|months|week|weeks)s?)\b/i)

  const location = (listing.location || '').trim()
  const wantsRemote =
    poll.workplace === 'remote' || /\bremote\b/i.test((poll.location || '').trim())
  // Never invent "Remote" as the place when the user searched a city.
  const verifiedLocation =
    listing.verifiedRemote && wantsRemote
      ? 'Remote'
      : location &&
          !/^remote$/i.test(location) &&
          !/^not remote:/i.test(location) &&
          !/^see listing$/i.test(location)
        ? location
        : null

  return {
    verifiedRemote: Boolean(listing.verifiedRemote) && wantsRemote,
    verifiedLocation,
    matchedSkill,
    // Never scrape $5-style noise from mixed HTML — only structured salary.
    salary: listing.salary || null,
    duration: formatDurationPhrase(durationMatch?.[1] || null),
    age: profile.age ?? null,
    interests: profile.interests || poll.field || null,
    title: profile.title || listing.title || null,
    company: profile.company || null,
  }
}

/** "3-month" / "3 month" → "3 months" for Why copy. */
export function formatDurationPhrase(raw: string | null | undefined): string | null {
  if (!raw) return null
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ')
  const range = text.match(/^(\d+)\s*[-–]\s*(\d+)\s*(month|week)s?$/)
  if (range) {
    const unit = range[3].startsWith('month') ? 'months' : 'weeks'
    return `${range[1]}-${range[2]} ${unit}`
  }
  const single = text.match(/^(\d+)\s*-?\s*(month|week)s?$/)
  if (single) {
    const n = Number(single[1])
    const unit = single[2].startsWith('month') ? (n === 1 ? 'month' : 'months') : n === 1 ? 'week' : 'weeks'
    return `${n} ${unit}`
  }
  return raw.trim()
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

/** Short role label for Why copy — never the raw page title. */
function shortRoleLabel(title: string | null | undefined, field: string): string {
  let role = (title || '').replace(/\s+/g, ' ').trim()
  role = role
    .replace(
      /\s*[|\-–—·]\s*(?:Linked\s*In(?:\s+Jobs?)?|Glassdoor|Indeed|InternSG|JobStreet|MyCareersFuture).*$/i,
      ''
    )
    .replace(/\s*[|–—].*$/, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/\s+at\s+.+$/i, '')
    .trim()
  if (!role || role.length > 48 || /centre for|job listing|careers page|open opportunities/i.test(role)) {
    return field
  }
  return role
}

export function fallbackWhySuggested(
  poll: JobPoll,
  options: WhySuggestedOptions = {}
): string {
  const field = poll.field.trim() || 'this role'
  const wantsRemote =
    poll.workplace === 'remote' || /\bremote\b/i.test(poll.location.trim())
  const rawLocation = (options.verifiedLocation || '').trim()
  // Never write "in Remote" unless the search itself asked for Remote.
  const location =
    options.verifiedRemote && wantsRemote
      ? 'Remote'
      : rawLocation &&
          !/^remote$/i.test(rawLocation) &&
          !/^see listing$/i.test(rawLocation) &&
          !/^not remote:/i.test(rawLocation)
        ? rawLocation
        : ''

  const facts: string[] = []
  if (options.verifiedRemote && wantsRemote) facts.push('remote work is verified on the listing')
  if (options.matchedSkill) facts.push(`it mentions ${options.matchedSkill}`)
  if (options.salary) facts.push(`pay is listed around ${options.salary}`)
  if (options.duration) facts.push(`the role runs about ${options.duration}`)
  if (
    facts.length === 0 &&
    options.age != null &&
    options.age < 18 &&
    poll.kind === 'internship'
  ) {
    facts.push('it is open to students')
  }
  const factClause = joinFacts(facts)
  const profile = (options.interests || field).trim() || field

  // One short sentence: role + this student's search. Never prefix the raw page title.
  if (langOf(poll) === 'en') {
    const role = shortRoleLabel(options.title, field)
    const place = location ? ` in ${location}` : ''
    if (factClause) {
      return `This ${role} listing${place} matches your ${profile} search because ${factClause}.`
    }
    return `This ${role} listing${place} matches your ${profile} search.`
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

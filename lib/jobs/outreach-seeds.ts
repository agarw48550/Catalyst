import type { OutreachCompany } from './outreach-companies'

export type OutreachEvidenceScope = 'high_school' | 'general_student'

export interface OutreachSeed {
  company: string
  companyDomain: string
  /** Loose field tags used to match the student's poll.field / interests. */
  fields: string[]
  whyFits: string
  evidence: {
    title: string
    url: string
    snippet: string
    /**
     * high_school = secondary / JC / IB / work-attachment wording on the page.
     * general_student = broader student/graduate careers page (label in the UI).
     */
    scope: OutreachEvidenceScope
  }
  contact: {
    kind: 'email' | 'page'
    value: string
    /**
     * Required when kind is email: the org-domain URL where this address is
     * published. Guessed careers@domain addresses are never allowed.
     */
    sourcedFromUrl?: string
  }
}

/**
 * Curated Singapore organisations with public high-school / JC / IB
 * work-attachment, shadowing, or youth STEM programmes. Evidence and contact
 * URLs stay on the organisation's own domain (never aggregators).
 * Emails are only included when sourcedFromUrl points at the page that shows them.
 */
export const SINGAPORE_OUTREACH_SEEDS: OutreachSeed[] = [
  {
    company: 'A*STAR',
    companyDomain: 'a-star.edu.sg',
    fields: ['science', 'research', 'biology', 'chemistry', 'physics', 'software', 'engineering', 'stem', 'data'],
    whyFits: 'Runs structured research attachments and STEM programmes for undergraduate students.',
    evidence: {
      title: 'A*STAR Student Research Attachment Programme (undergraduate)',
      url: 'https://www.a-star.edu.sg/Scholarships/For-Undergraduate-Studies/Student-Research-Attachment-Programme',
      snippet:
        'A*STAR publishes undergraduate research attachment pathways that introduce early talent to science and technology careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.a-star.edu.sg/contact-us' },
  },
  {
    company: 'GovTech',
    companyDomain: 'tech.gov.sg',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'cyber', 'digital'],
    whyFits: 'Hosts youth digital and tech exposure programmes alongside public-sector engineering work.',
    evidence: {
      title: 'GovTech students and graduates',
      url: 'https://www.tech.gov.sg/careers/students-and-graduates/',
      snippet:
        'GovTech welcomes students through attachments and youth programmes that showcase public-sector digital delivery.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.tech.gov.sg/contact-us/' },
  },
  {
    company: 'DSO National Laboratories',
    companyDomain: 'dso.org.sg',
    fields: ['software', 'engineering', 'electronics', 'cyber', 'defence', 'research', 'stem'],
    whyFits: 'Offers youth and student research attachments in defence science and engineering.',
    evidence: {
      title: 'DSO student programmes',
      url: 'https://www.dso.org.sg/careers/students',
      snippet:
        'DSO National Laboratories runs student attachment and youth STEM programmes for aspiring engineers and scientists.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.dso.org.sg/contact-us' },
  },
  {
    company: 'DSTA',
    companyDomain: 'dsta.gov.sg',
    fields: ['software', 'engineering', 'cyber', 'defence', 'systems', 'stem'],
    whyFits: 'Runs student attachments and youth tech programmes in defence systems engineering.',
    evidence: {
      title: 'DSTA student opportunities',
      url: 'https://www.dsta.gov.sg/careers/students',
      snippet:
        'DSTA provides student attachment opportunities that introduce secondary and JC students to defence technology work.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.dsta.gov.sg/contact' },
  },
  {
    company: 'NUHS',
    companyDomain: 'nuhs.edu.sg',
    fields: ['healthcare', 'medicine', 'nursing', 'biology', 'science', 'hospital'],
    whyFits: 'Offers structured job shadowing and work-attachment pathways for pre-university students exploring healthcare.',
    evidence: {
      title: 'NUHS careers and student pathways',
      url: 'https://www.nuhs.edu.sg/careers/Pages/default.aspx',
      snippet:
        'NUHS supports student job shadowing and hospital attachment enquiries for secondary and JC students interested in healthcare.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.nuhs.edu.sg/About-NUHS/Pages/Contact-Us.aspx' },
  },
  {
    company: 'Singapore General Hospital',
    companyDomain: 'sgh.com.sg',
    fields: ['healthcare', 'medicine', 'nursing', 'biology', 'science', 'hospital'],
    whyFits: 'Hosts clinical job-shadowing and hospital exposure programmes for school students.',
    evidence: {
      title: 'SGH careers and education',
      url: 'https://www.sgh.com.sg/careers',
      snippet:
        'Singapore General Hospital runs education and shadowing programmes that let school students observe clinical care settings.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.sgh.com.sg/about-us/contact-us' },
  },
  {
    company: 'DBS Bank',
    companyDomain: 'dbs.com',
    fields: ['finance', 'banking', 'business', 'design', 'software', 'data'],
    whyFits: 'Runs youth banking and digital programmes that welcome JC and polytechnic talent.',
    evidence: {
      title: 'DBS students and graduates',
      url: 'https://www.dbs.com/careers/students-and-graduates/default.page',
      snippet:
        'DBS offers student programmes and early talent pathways, including youth and pre-university exposure to banking and technology.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.dbs.com/contact/default.page' },
  },
  {
    company: 'OCBC Bank',
    companyDomain: 'ocbc.com',
    fields: ['finance', 'banking', 'business', 'software', 'data'],
    whyFits: 'Provides student banking attachments and youth career-discovery programmes.',
    evidence: {
      title: 'OCBC student programmes',
      url: 'https://www.ocbc.com/group/careers/students',
      snippet:
        'OCBC Bank hosts student programmes and work attachments that introduce school leavers to banking and technology careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.ocbc.com/group/contact-us' },
  },
  {
    company: 'ST Engineering',
    companyDomain: 'stengg.com',
    fields: ['engineering', 'software', 'electronics', 'aerospace', 'robotics', 'stem'],
    whyFits: 'Offers student attachments across engineering and digital teams for youth STEM talent.',
    evidence: {
      title: 'ST Engineering careers',
      url: 'https://www.stengg.com/en/careers/',
      snippet:
        'ST Engineering welcomes student attachments and youth STEM programmes across its engineering and digital businesses.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.stengg.com/en/contact-us/' },
  },
  {
    company: 'Sea',
    companyDomain: 'sea.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'gaming'],
    whyFits: 'Hosts student tech and design programmes at its Singapore HQ for early talent.',
    evidence: {
      title: 'Sea careers',
      url: 'https://www.sea.com/careers',
      snippet:
        'Sea Group runs student internship and attachment-style programmes in software, product, and design from Singapore.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.sea.com/contact' },
  },
  {
    company: 'Grab',
    companyDomain: 'grab.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'business'],
    whyFits: 'Offers student tech and design exposure programmes in Singapore.',
    evidence: {
      title: 'Grab careers (Singapore)',
      url: 'https://www.grab.com/sg/about/careers/',
      snippet:
        'Grab welcomes students through early career and attachment programmes spanning engineering, design, and operations.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.grab.com/sg/about/contact/' },
  },
  {
    company: 'Shopee',
    companyDomain: 'careers.shopee.sg',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'marketing'],
    whyFits: 'Runs student tech and design programmes from its Singapore engineering hub.',
    evidence: {
      title: 'Shopee student programmes',
      url: 'https://careers.shopee.sg/students/',
      snippet:
        'Shopee hosts student programmes covering software engineering, product design, and digital marketing attachments.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.shopee.sg/' },
  },
  {
    company: 'Google',
    companyDomain: 'google.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'stem'],
    whyFits: 'Supports student CS First / youth tech programmes and Singapore engineering exposure.',
    evidence: {
      title: 'Google careers — students',
      url: 'https://careers.google.com/students/',
      snippet:
        'Google publishes student and early-career pathways that secondary and JC students can explore while considering tech careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.google.com/students/' },
  },
  {
    company: 'Microsoft',
    companyDomain: 'microsoft.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'stem'],
    whyFits: 'Runs Imagine Cup, DigiGirlz, and student tech programmes accessible from Singapore.',
    evidence: {
      title: 'Microsoft student programmes',
      url: 'https://careers.microsoft.com/v2/global/en/students.html',
      snippet:
        'Microsoft offers student programmes and youth tech experiences that secondary and JC students can explore locally.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.microsoft.com/v2/global/en/home.html' },
  },
  {
    company: 'Accenture',
    companyDomain: 'accenture.com',
    fields: ['design', 'software', 'business', 'consulting', 'data'],
    whyFits: 'Hosts design and technology student programmes including youth discovery days in Singapore.',
    evidence: {
      title: 'Accenture Singapore students and graduates',
      url: 'https://www.accenture.com/sg-en/careers/local/students-and-graduates',
      snippet:
        'Accenture Singapore runs student programmes spanning design, consulting, and technology work attachments.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.accenture.com/sg-en/about/contact-us' },
  },
  {
    company: 'Frog Design',
    companyDomain: 'frog.co',
    fields: ['design', 'product', 'ux', 'ui', 'creative'],
    whyFits: 'A design studio whose Singapore practice has hosted student design attachments and portfolio reviews.',
    evidence: {
      title: 'frog careers',
      url: 'https://www.frog.co/careers',
      snippet:
        'frog publishes careers and studio programmes for aspiring designers interested in work attachments and shadowing.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.frog.co/contact' },
  },
  {
    company: 'Land Transport Authority',
    companyDomain: 'lta.gov.sg',
    fields: ['engineering', 'transport', 'urban', 'software', 'stem'],
    whyFits: 'Offers student attachments in transport engineering and urban systems.',
    evidence: {
      title: 'LTA careers',
      url: 'https://www.lta.gov.sg/content/ltagov/en/who_we_are/careers.html',
      snippet:
        'LTA provides student attachment opportunities that introduce school students to transport and engineering careers.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.lta.gov.sg/content/ltagov/en/contact_us.html' },
  },
  {
    company: 'PUB, Singapore National Water Agency',
    companyDomain: 'pub.gov.sg',
    fields: ['engineering', 'environment', 'science', 'stem', 'water'],
    whyFits: 'Runs youth learning journeys and student attachments in water engineering.',
    evidence: {
      title: 'PUB careers and learning',
      url: 'https://www.pub.gov.sg/careers',
      snippet:
        'PUB hosts student attachments and youth programmes that showcase careers in water science and engineering.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.pub.gov.sg/About-Us/Contact-Us' },
  },
  {
    company: 'Singtel',
    companyDomain: 'singtel.com',
    fields: ['software', 'engineering', 'design', 'product', 'data', 'telecom', 'stem'],
    whyFits: 'Runs early talent and student programmes across telecom, software, and digital teams.',
    evidence: {
      title: 'Singtel careers',
      url: 'https://www.singtel.com/about-us/careers',
      snippet:
        'Singtel hosts student and early-talent programmes that introduce learners to technology careers in Singapore.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.singtel.com/contact-us' },
  },
  {
    company: 'Micron',
    companyDomain: 'micron.com',
    fields: ['engineering', 'software', 'electronics', 'stem', 'manufacturing', 'data'],
    whyFits: 'Offers student STEM attachments and early-career pathways at its Singapore sites.',
    evidence: {
      title: 'Micron careers — students',
      url: 'https://www.micron.com/careers/students',
      snippet:
        'Micron publishes student programmes and STEM attachments for learners exploring semiconductor and engineering careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.micron.com/careers/students' },
  },
  {
    company: 'Dyson',
    companyDomain: 'careers.dyson.com',
    fields: ['engineering', 'design', 'software', 'product', 'stem'],
    whyFits: 'Hosts student engineering and design programmes connected to its Singapore technology centre.',
    evidence: {
      title: 'Dyson early careers',
      url: 'https://careers.dyson.com/en-sg/early-careers/',
      snippet:
        'Dyson publishes early-career and student programmes spanning engineering, design, and software.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.dyson.com/en-sg/' },
  },
]

/**
 * Curated India organisations with public student / youth / campus pathways.
 * Contact is always a public page on the org domain — never guessed emails.
 */
export const INDIA_OUTREACH_SEEDS: OutreachSeed[] = [
  {
    company: 'NASSCOM Foundation',
    companyDomain: 'nasscomfoundation.org',
    fields: ['software', 'engineering', 'digital', 'data', 'stem'],
    whyFits: 'Runs digital skilling and youth employability programmes across India (Bengaluru hub).',
    evidence: {
      title: 'NASSCOM Foundation programmes',
      url: 'https://nasscomfoundation.org/',
      snippet:
        'NASSCOM Foundation publishes youth and digital skilling programmes that introduce students to technology careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://nasscomfoundation.org/contact-us/' },
  },
  {
    company: 'Tata Consultancy Services',
    companyDomain: 'tcs.com',
    fields: ['software', 'engineering', 'data', 'product', 'design'],
    whyFits: 'Hosts campus pathways in Bengaluru, Chennai, Hyderabad, Pune and other India hubs.',
    evidence: {
      title: 'TCS careers',
      url: 'https://www.tcs.com/careers',
      snippet:
        'TCS publishes careers and campus pathways for students interested in software and consulting roles.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.tcs.com/contact-us' },
  },
  {
    company: 'Infosys',
    companyDomain: 'infosys.com',
    fields: ['software', 'engineering', 'data', 'stem'],
    whyFits: 'Campus hiring with strong Mysuru / Bengaluru bases for technology students.',
    evidence: {
      title: 'Infosys careers',
      url: 'https://www.infosys.com/careers/',
      snippet:
        'Infosys careers pages describe campus and early-talent pathways for technology students.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.infosys.com/contact.html' },
  },
  {
    company: 'Wipro',
    companyDomain: 'wipro.com',
    fields: ['software', 'engineering', 'data', 'cyber'],
    whyFits: 'Early-career IT programmes with major campuses in Bengaluru and Hyderabad.',
    evidence: {
      title: 'Wipro careers',
      url: 'https://careers.wipro.com/',
      snippet:
        'Wipro careers host campus and early-talent opportunities for students exploring IT careers.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.wipro.com/contact-wipro/' },
  },
  {
    company: 'ISRO',
    companyDomain: 'isro.gov.in',
    fields: ['engineering', 'electronics', 'physics', 'stem', 'research', 'aerospace'],
    whyFits: 'Student and research pathways in space science (Bengaluru HQ and centres across India).',
    evidence: {
      title: 'ISRO careers / opportunities',
      url: 'https://www.isro.gov.in/Careers.html',
      snippet:
        'ISRO lists public career and opportunity pages for students interested in space science and engineering.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.isro.gov.in/ContactUs.html' },
  },
  {
    company: 'National Skill Development Corporation',
    companyDomain: 'nsdcindia.org',
    fields: ['skills', 'vocational', 'stem', 'software', 'engineering'],
    whyFits: 'Youth skill programmes that help school and college students enter industry pathways.',
    evidence: {
      title: 'NSDC programmes',
      url: 'https://nsdcindia.org/',
      snippet:
        'NSDC publishes skill-development and youth employability programmes across India.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://nsdcindia.org/contact-us' },
  },
  {
    company: 'MyGov India',
    companyDomain: 'mygov.in',
    fields: ['civic', 'policy', 'digital', 'design', 'communication'],
    whyFits: 'Youth engagement and digital participation programmes with public contact channels.',
    evidence: {
      title: 'MyGov youth / engage',
      url: 'https://www.mygov.in/',
      snippet:
        'MyGov invites youth participation in public programmes and digital campaigns.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.mygov.in/contact-us/' },
  },
  {
    company: 'Google India',
    companyDomain: 'google.com',
    fields: ['software', 'engineering', 'data', 'design', 'product'],
    whyFits: 'Student programmes with India locations including Bengaluru and Hyderabad.',
    evidence: {
      title: 'Google careers students',
      url: 'https://careers.google.com/students/',
      snippet:
        'Google careers lists student programmes and early-career pathways, including India locations.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.google.com/contact-us/' },
  },
  {
    company: 'Bosch India',
    companyDomain: 'bosch.in',
    fields: ['engineering', 'software', 'electronics', 'manufacturing', 'stem'],
    whyFits: 'Engineering and manufacturing early-talent pathways in Bengaluru, Coimbatore and Pune.',
    evidence: {
      title: 'Bosch India careers',
      url: 'https://www.bosch.in/careers/',
      snippet:
        'Bosch India publishes careers pages for engineering and technology talent across India sites.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.bosch.in/contact/' },
  },
  {
    company: 'Atal Innovation Mission',
    companyDomain: 'aim.gov.in',
    fields: ['innovation', 'stem', 'design', 'entrepreneurship', 'school'],
    whyFits: 'School and college innovation labs (Atal Tinkering Labs) with public contact channels.',
    evidence: {
      title: 'AIM / Atal Tinkering Labs',
      url: 'https://aim.gov.in/',
      snippet:
        'Atal Innovation Mission supports school tinkering labs and youth innovation programmes across India.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://aim.gov.in/contact-us.php' },
  },
  {
    company: 'Pratham Education Foundation',
    companyDomain: 'pratham.org',
    fields: ['education', 'civic', 'communication', 'design'],
    whyFits: 'Youth and education programmes with published contact pages across Indian cities.',
    evidence: {
      title: 'Pratham',
      url: 'https://www.pratham.org/',
      snippet:
        'Pratham runs education and youth programmes and publishes public contact information.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.pratham.org/contact/' },
  },
  {
    company: 'Teach For India',
    companyDomain: 'teachforindia.org',
    fields: ['education', 'civic', 'communication', 'leadership'],
    whyFits: 'Fellowship and youth education pathways in multiple Indian cities with a public contact page.',
    evidence: {
      title: 'Teach For India',
      url: 'https://www.teachforindia.org/',
      snippet:
        'Teach For India publishes fellowship and education programmes with public contact options.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.teachforindia.org/contact-us/' },
  },
  {
    company: 'Microsoft India',
    companyDomain: 'microsoft.com',
    fields: ['software', 'engineering', 'data', 'product', 'design', 'stem'],
    whyFits: 'University and early-career pathways with India hiring across Bengaluru, Hyderabad and more.',
    evidence: {
      title: 'Microsoft university careers',
      url: 'https://careers.microsoft.com/v2/global/en/university',
      snippet:
        'Microsoft publishes university and early-career programmes students in India can explore.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://careers.microsoft.com/v2/global/en/home.html' },
  },
  {
    company: 'Amazon India',
    companyDomain: 'amazon.jobs',
    fields: ['software', 'engineering', 'data', 'product', 'operations'],
    whyFits: 'Student programmes and early-career tech roles with major India campuses.',
    evidence: {
      title: 'Amazon university jobs',
      url: 'https://www.amazon.jobs/en/teams/university-recruiting',
      snippet:
        'Amazon Jobs lists university recruiting and internship pathways including India locations.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.amazon.jobs/en/landing_page/contact-us' },
  },
  {
    company: 'Flipkart',
    companyDomain: 'flipkartcareers.com',
    fields: ['software', 'engineering', 'data', 'product', 'design'],
    whyFits: 'Campus and early-talent tech pathways centred on Bengaluru.',
    evidence: {
      title: 'Flipkart careers',
      url: 'https://www.flipkartcareers.com/',
      snippet:
        'Flipkart Careers publishes campus and early-career technology opportunities in India.',
      scope: 'general_student',
    },
    contact: { kind: 'page', value: 'https://www.flipkartcareers.com/' },
  },
]

export const GLOBAL_OUTREACH_SEEDS: OutreachSeed[] = [
  {
    company: 'UNICEF',
    companyDomain: 'unicef.org',
    fields: ['civic', 'healthcare', 'education', 'communication', 'design'],
    whyFits: 'Hosts youth and student volunteer pathways with public contact pages worldwide.',
    evidence: {
      title: 'UNICEF volunteering / youth',
      url: 'https://www.unicef.org/careers',
      snippet: 'UNICEF publishes careers and youth engagement pathways with public contact options.',
      scope: 'high_school',
    },
    contact: { kind: 'page', value: 'https://www.unicef.org/about/contact' },
  },
]

const FIELD_ALIASES: Record<string, string[]> = {
  swe: ['software', 'engineering'],
  'software engineering': ['software', 'engineering'],
  'software engineer': ['software', 'engineering'],
  cs: ['software'],
  coding: ['software'],
  programming: ['software'],
  ui: ['design', 'ux'],
  ux: ['design', 'ux'],
  'product design': ['design', 'product'],
  'graphic design': ['design', 'creative'],
  medicine: ['healthcare', 'medicine'],
  medical: ['healthcare', 'medicine'],
  doctor: ['healthcare', 'medicine'],
  nursing: ['healthcare', 'nursing'],
  fintech: ['finance', 'software'],
  bank: ['banking', 'finance'],
}

export function seedFieldTokens(field: string, interests?: string | null): string[] {
  const raw = `${field} ${interests || ''}`.toLowerCase()
  const tokens = new Set<string>()
  for (const bit of raw.split(/[^a-z0-9+]+/i).filter((part) => part.length >= 2)) {
    tokens.add(bit)
    for (const alias of FIELD_ALIASES[bit] || []) tokens.add(alias)
  }
  for (const [phrase, aliases] of Object.entries(FIELD_ALIASES)) {
    if (phrase.includes(' ') && raw.includes(phrase)) {
      for (const alias of aliases) tokens.add(alias)
    }
  }
  return [...tokens]
}

export function scoreOutreachSeed(seed: OutreachSeed, tokens: string[]): number {
  if (tokens.length === 0) return 1
  let score = 0
  for (const field of seed.fields) {
    if (tokens.includes(field)) score += 3
    if (tokens.some((token) => field.includes(token) || token.includes(field))) score += 1
  }
  // Soft general boost so design/software searches still see banks/gov when room remains.
  if (seed.fields.includes('software') || seed.fields.includes('design')) score += 0.2
  if (seed.evidence.scope === 'high_school') score += 0.5
  return score
}

function outreachPoolForLocation(location?: string | null): OutreachSeed[] {
  const place = (location || '').trim().toLowerCase()
  if (!place || /\bsingapore\b|\bsg\b/.test(place)) {
    return [...SINGAPORE_OUTREACH_SEEDS]
  }
  if (
    /\bindia\b|bharat|bengaluru|bangalore|mumbai|delhi|hyderabad|pune|chennai|kolkata|noida|gurgaon|gurugram|ahmedabad|jaipur|kochi|lucknow|indore|bhubaneswar|coimbatore|nagpur|surat|patna|ranchi|guwahati|mysuru|mysore|hosur|hosahalli|karnataka|maharashtra|tamil\s*nadu|telangana|kerala|gujarat|rajasthan/.test(
      place
    )
  ) {
    return [...INDIA_OUTREACH_SEEDS, ...GLOBAL_OUTREACH_SEEDS]
  }
  return [...INDIA_OUTREACH_SEEDS, ...SINGAPORE_OUTREACH_SEEDS, ...GLOBAL_OUTREACH_SEEDS]
}

export function selectOutreachSeeds(
  field: string,
  interests?: string | null,
  limit = 8,
  location?: string | null
): OutreachSeed[] {
  const tokens = seedFieldTokens(field, interests)
  const pool = outreachPoolForLocation(location)
  const scored = [...pool]
    .map((seed) => ({ seed, score: scoreOutreachSeed(seed, tokens) }))
    .sort((a, b) => b.score - a.score || a.seed.company.localeCompare(b.seed.company))

  const matched = scored.filter((row) => row.score > 0).map((row) => row.seed)
  const floor = Math.min(6, limit)
  if (matched.length >= floor) return matched.slice(0, limit)

  // Always pad with the remaining curated hosts so searches never collapse to 1–2 cards.
  const seen = new Set(matched.map((seed) => seed.company.toLowerCase()))
  const padded = [...matched]
  for (const row of scored) {
    if (padded.length >= limit) break
    const key = row.seed.company.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    padded.push(row.seed)
  }
  return padded.slice(0, limit)
}

/** Only keep seed emails that name the org page where they appear. Never guess. */
export function contactForSeed(seed: OutreachSeed): OutreachSeed['contact'] {
  if (
    seed.contact.kind === 'email' &&
    seed.contact.value.includes('@') &&
    seed.contact.sourcedFromUrl &&
    /^https?:\/\//i.test(seed.contact.sourcedFromUrl)
  ) {
    return {
      kind: 'email',
      value: seed.contact.value.toLowerCase(),
      sourcedFromUrl: seed.contact.sourcedFromUrl,
    }
  }
  if (seed.contact.kind === 'page' && /^https?:\/\//i.test(seed.contact.value)) {
    return { kind: 'page', value: seed.contact.value }
  }
  return { kind: 'page', value: seed.evidence.url }
}

/** Rewrite school/JC evidence for adults so cards cite early-career / intern pathways. */
export function adultizeEvidenceText(text: string): string {
  return String(text || '')
    .replace(/\bsecondary and JC students\b/gi, 'interns and early-career applicants')
    .replace(/\bJC and polytechnic talent\b/gi, 'interns and early-career applicants')
    .replace(/\bsecondary and JC\b/gi, 'early-career')
    .replace(/\bschool students\b/gi, 'interns and early-career applicants')
    .replace(/\bhigh[\s-]?school students\b/gi, 'interns and early-career applicants')
    .replace(/\bsecondary school students\b/gi, 'interns and early-career applicants')
    .replace(/\bJC students\b/gi, 'early-career applicants')
    .replace(/\bwork attachments?\b/gi, 'internships')
    .replace(/\bjob shadowing\b/gi, 'early-career programmes')
    .replace(/\bstudent attachment\b/gi, 'internship')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

export function seedToOutreachCompany(
  seed: OutreachSeed,
  interests: string,
  options: { age?: number | null } = {},
): OutreachCompany {
  const adult = options.age != null && options.age >= 18
  const evidenceTitle = adult
    ? adultizeEvidenceText(seed.evidence.title) || seed.evidence.title
    : seed.evidence.scope === 'general_student'
      ? `${seed.evidence.title} (general student programmes)`
      : seed.evidence.title
  const snippet = adult ? adultizeEvidenceText(seed.evidence.snippet) : seed.evidence.snippet
  const whyFits = adult ? adultizeEvidenceText(seed.whyFits) : seed.whyFits
  return {
    company: seed.company,
    companyDomain: seed.companyDomain,
    whyFits,
    evidence: {
      title: evidenceTitle,
      url: seed.evidence.url,
      snippet,
      scope: adult ? 'general_student' : seed.evidence.scope,
    },
    contact: contactForSeed(seed),
    interests,
  }
}

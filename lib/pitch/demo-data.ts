/** Canned investor-demo fixtures. Never sent to AI or saved as user data. */

export interface DemoJob {
  id: string
  title: string
  company: string
  location: string
  workplace: string
  kind: 'internship' | 'job'
  fit: number
  why: string
}

export const DEMO_JOBS: DemoJob[] = [
  {
    id: 'demo-job-1',
    title: 'Junior Data Analyst Intern',
    company: 'Nimbus Analytics',
    location: 'Bengaluru, India',
    workplace: 'Hybrid',
    kind: 'internship',
    fit: 82,
    why: 'Asks for Excel, SQL, and a school project — close to the sample resume.',
  },
  {
    id: 'demo-job-2',
    title: 'Campus Outreach Intern',
    company: 'Sahyog Foundation',
    location: 'Pune, India',
    workplace: 'On-site',
    kind: 'internship',
    fit: 74,
    why: 'Wants clear writing and event help. Good first internship for Class 11–12.',
  },
  {
    id: 'demo-job-3',
    title: 'Frontend Intern',
    company: 'Kite Labs',
    location: 'Remote, India',
    workplace: 'Remote',
    kind: 'internship',
    fit: 69,
    why: 'HTML, CSS, and a small React page. Matches the robotics-club project.',
  },
  {
    id: 'demo-job-4',
    title: 'Operations Associate',
    company: 'Harbour Retail',
    location: 'Mumbai, India',
    workplace: 'On-site',
    kind: 'job',
    fit: 61,
    why: 'Entry-level role. Better after a first internship and a tighter resume.',
  },
]

export const DEMO_RESUME_BEFORE = `Riya Sharma
Class 11 · Coimbatore

Projects
School robotics club · Python

Looking for
Work shadow · Holiday attachment`

export const DEMO_RESUME_AFTER = `Riya Sharma
Class 11 · Coimbatore
riya.sharma.demo@example.com

Objective
Seeking a junior data or outreach internship where I can use Python, careful notes, and clear writing.

Projects
School robotics club — wrote a Python script that logged sensor readings and flagged outliers for the team.

Skills
Python · Excel · Written English · Teamwork`

export const DEMO_INTERVIEW = {
  role: 'Junior Data Analyst Intern',
  company: 'Nimbus Analytics',
  questions: [
    'Tell me about a project you finished, and what you learned.',
    'How would you check a spreadsheet if two totals did not match?',
    'Why do you want this internship?',
  ],
  sampleAnswers: [
    'In robotics club I wrote a Python script that logged sensor readings. I learned to test with messy data, not only the happy path.',
    'I would sort both sheets, compare row counts, then check formulas on the rows that differ.',
    'I want practice turning numbers into a short note a teammate can use.',
  ],
  report: {
    discussed: 'A school project, checking mismatched totals, and why the internship fits.',
    strengths: 'Clear example, calm troubleshooting, honest about being early-career.',
    gaps: 'Could name one tool besides Python, and ask a question back.',
    improve: 'Prepare a 30-second project story and one question for the interviewer.',
  },
}

export const DEMO_EMAIL = {
  company: 'Sahyog Foundation',
  to: 'programmes@sahyog.example',
  subject: 'Class 11 student asking about a holiday outreach attachment',
  body: `Hello,

I am Riya Sharma, a Class 11 student in Coimbatore. I help with school events and can write short updates in English.

Could I support your campus outreach work for two weeks this holiday? I can share a one-page resume.

Thank you,
Riya Sharma`,
}

export const DEMO_RESUME_CHANGES = [
  {
    id: 'contact',
    label: 'Contact line',
    before: 'No email on the page',
    after: 'Adds a demo email so a recruiter can reply',
  },
  {
    id: 'objective',
    label: 'Objective',
    before: 'Looking for: Work shadow · Holiday attachment',
    after: 'Names the internship and the skills Riya can actually use',
  },
  {
    id: 'project',
    label: 'Project bullet',
    before: 'School robotics club · Python',
    after: 'Says what she built and what she learned from messy data',
  },
  {
    id: 'skills',
    label: 'Skills',
    before: 'Skills were implied, not listed',
    after: 'Python · Excel · Written English · Teamwork',
  },
] as const

export const DEMO_TRACKER = [
  { id: 't1', title: 'Junior Data Analyst Intern', company: 'Nimbus Analytics', status: 'Saved' },
  { id: 't2', title: 'Campus Outreach Intern', company: 'Sahyog Foundation', status: 'Applied' },
  { id: 't3', title: 'Frontend Intern', company: 'Kite Labs', status: 'Interviewing' },
]

export function filterDemoJobs(query: string, location: string): DemoJob[] {
  const q = query.trim().toLowerCase()
  const loc = location.trim().toLowerCase()
  return DEMO_JOBS.filter((job) => {
    const hay = `${job.title} ${job.company} ${job.why}`.toLowerCase()
    const locHay = `${job.location} ${job.workplace}`.toLowerCase()
    const queryOk = !q || hay.includes(q)
    const locOk = !loc || locHay.includes(loc) || loc === 'india' || loc === 'remote'
    return queryOk && locOk
  })
}

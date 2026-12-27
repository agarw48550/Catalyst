'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Briefcase,
  CheckCircle2,
  FileText,
  Languages,
  Mail,
  Mic2,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import {
  DEMO_EMAIL,
  DEMO_INTERVIEW,
  DEMO_RESUME_AFTER,
  DEMO_RESUME_BEFORE,
  DEMO_RESUME_CHANGES,
  DEMO_TRACKER,
  filterDemoJobs,
  type DemoJob,
} from '@/lib/pitch/demo-data'
import { clampSlide, pitchNavFromKey } from '@/lib/pitch/nav'
import { PITCH_SLIDES } from '@/lib/pitch/slides'
import '@/app/marketing.css'
import '@/app/pitch.css'

function DemoBadge() {
  return (
    <p className="pitch-demo-badge" role="note">
      Demo · sample data · no live AI · nothing saved
    </p>
  )
}

function ProductMock({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`pitch-mock${compact ? ' pitch-mock--compact' : ''}`} aria-hidden="true">
      <div className="pitch-mock__chrome">
        <span />
        <span />
        <span />
        <p>Catalyst · saved role</p>
      </div>
      <div className="pitch-mock__body">
        <p className="pitch-mock__kicker">Junior Data Analyst Intern</p>
        <h3>Nimbus Analytics</h3>
        <div className="pitch-mock__tabs">
          <span className="is-on">Resume</span>
          <span>Review</span>
          <span>Interview</span>
        </div>
        <pre>{`Riya Sharma
Class 11 · Coimbatore
Python · Excel · Written English`}</pre>
      </div>
    </div>
  )
}

function JobsDemo() {
  const [query, setQuery] = useState('')
  const [location, setLocation] = useState('India')
  const [results, setResults] = useState<DemoJob[]>([])
  const [searched, setSearched] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)

  function runSearch(event: React.FormEvent) {
    event.preventDefault()
    const next = filterDemoJobs(query, location)
    setResults(next)
    setSearched(true)
    setSelected(next[0]?.id ?? null)
  }

  const active = results.find((job) => job.id === selected) || null

  return (
    <div className="pitch-demo pitch-demo--split">
      <div>
        <DemoBadge />
        <form className="pitch-demo__form" onSubmit={runSearch}>
          <label>
            Role or keywords
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              autoComplete="off"
              placeholder="intern, data, frontend"
            />
          </label>
          <label>
            Location
            <input
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              autoComplete="off"
            />
          </label>
          <button type="submit" className="hm-btn hm-btn--primary">
            Search sample roles
          </button>
        </form>
      </div>
      <div className="pitch-demo__results" aria-live="polite">
        {!searched ? (
          <p className="pitch-empty" role="status">
            Type a role, then search the sample listings.
          </p>
        ) : results.length === 0 ? (
          <p className="pitch-empty" role="status">
            No sample roles match. Try “intern”, “data”, or “frontend”.
          </p>
        ) : (
          <>
            <ul>
              {results.map((job) => (
                <li key={job.id}>
                  <button
                    type="button"
                    className={`pitch-job${selected === job.id ? ' is-selected' : ''}`}
                    onClick={() => setSelected(job.id)}
                  >
                    <span>
                      {job.kind} · {job.workplace}
                    </span>
                    <strong>{job.title}</strong>
                    <em>
                      {job.company} · {job.location}
                    </em>
                  </button>
                </li>
              ))}
            </ul>
            {active ? (
              <article className="pitch-card">
                <p className="pitch-card__kicker">Sample fit {active.fit}</p>
                <h3>{active.title}</h3>
                <p>{active.why}</p>
              </article>
            ) : null}
          </>
        )}
      </div>
    </div>
  )
}

function ResumeDemo() {
  const [tailored, setTailored] = useState(false)
  const [changeId, setChangeId] = useState<(typeof DEMO_RESUME_CHANGES)[number]['id']>('objective')
  const change = DEMO_RESUME_CHANGES.find((item) => item.id === changeId) || DEMO_RESUME_CHANGES[0]

  return (
    <div className="pitch-demo">
      <DemoBadge />
      <div className="pitch-split">
        <article className="pitch-card pitch-resume">
          <p className="pitch-card__kicker">Before</p>
          <h3>Student draft</h3>
          <pre>{DEMO_RESUME_BEFORE}</pre>
        </article>
        <article className={`pitch-card pitch-resume${tailored ? ' is-after' : ''}`}>
          <p className="pitch-card__kicker">{tailored ? 'After tailor' : 'Waiting'}</p>
          <h3>{tailored ? 'Role-ready draft' : 'Tap tailor to rewrite'}</h3>
          {tailored ? <pre>{DEMO_RESUME_AFTER}</pre> : <p className="pitch-empty">Canned rewrite. No model is called.</p>}
        </article>
      </div>
      <div className="pitch-row">
        <button type="button" className="hm-btn hm-btn--primary" onClick={() => setTailored(true)}>
          Show sample tailor
        </button>
      </div>
      {tailored ? (
        <div className="pitch-diff">
          <div className="pitch-diff__tabs" role="tablist" aria-label="Tailor changes">
            {DEMO_RESUME_CHANGES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={changeId === item.id}
                className={changeId === item.id ? 'is-on' : undefined}
                onClick={() => setChangeId(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <article className="pitch-card">
            <p>
              <strong>Before.</strong> {change.before}
            </p>
            <p>
              <strong>After.</strong> {change.after}
            </p>
          </article>
        </div>
      ) : null}
    </div>
  )
}

function InterviewDemo() {
  const [step, setStep] = useState(0)
  const [answer, setAnswer] = useState('')
  const [showReport, setShowReport] = useState(false)
  const question = DEMO_INTERVIEW.questions[step]

  function submitAnswer(event: React.FormEvent) {
    event.preventDefault()
    if (step < DEMO_INTERVIEW.questions.length - 1) {
      setStep((value) => value + 1)
      setAnswer('')
      return
    }
    setShowReport(true)
  }

  return (
    <div className="pitch-demo pitch-demo--split">
      <div>
        <DemoBadge />
        <p className="pitch-lead">
          {DEMO_INTERVIEW.role} · {DEMO_INTERVIEW.company}
        </p>
        <p className="pitch-progress">
          {showReport ? 'Sample report' : `Question ${step + 1} of ${DEMO_INTERVIEW.questions.length}`}
        </p>
      </div>
      {!showReport ? (
        <form className="pitch-card pitch-demo__form" onSubmit={submitAnswer}>
          <h3>{question}</h3>
          <label>
            Your practice answer
            <textarea
              rows={4}
              value={answer}
              onChange={(event) => setAnswer(event.target.value)}
              placeholder={DEMO_INTERVIEW.sampleAnswers[step]}
            />
          </label>
          <div className="pitch-row">
            <button
              type="button"
              className="hm-btn"
              onClick={() => setAnswer(DEMO_INTERVIEW.sampleAnswers[step])}
            >
              Use sample answer
            </button>
            <button type="submit" className="hm-btn hm-btn--primary">
              {step < DEMO_INTERVIEW.questions.length - 1 ? 'Next question' : 'Show sample report'}
            </button>
          </div>
        </form>
      ) : (
        <article className="pitch-card" role="status">
          <h3>Sample coaching report</h3>
          <p>
            <strong>Discussed.</strong> {DEMO_INTERVIEW.report.discussed}
          </p>
          <p>
            <strong>Strengths.</strong> {DEMO_INTERVIEW.report.strengths}
          </p>
          <p>
            <strong>Gaps.</strong> {DEMO_INTERVIEW.report.gaps}
          </p>
          <p>
            <strong>Improve.</strong> {DEMO_INTERVIEW.report.improve}
          </p>
          <button
            type="button"
            className="hm-btn"
            onClick={() => {
              setShowReport(false)
              setStep(0)
              setAnswer('')
            }}
          >
            Restart sample interview
          </button>
        </article>
      )}
    </div>
  )
}

function EmailDemo() {
  const [subject, setSubject] = useState(DEMO_EMAIL.subject)
  const [body, setBody] = useState(DEMO_EMAIL.body)
  const [copied, setCopied] = useState(false)

  return (
    <div className="pitch-demo pitch-demo--split">
      <div>
        <DemoBadge />
        <p className="pitch-lead">
          Under-18 students default to reach-out mode. Edit the sample draft. Nothing is sent.
        </p>
        <p className="pitch-note">To {DEMO_EMAIL.to}</p>
      </div>
      <article className="pitch-card pitch-demo__form">
        <label>
          Subject
          <input value={subject} onChange={(event) => setSubject(event.target.value)} />
        </label>
        <label>
          Draft
          <textarea rows={8} value={body} onChange={(event) => setBody(event.target.value)} />
        </label>
        <button
          type="button"
          className="hm-btn hm-btn--primary"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`${subject}\n\n${body}`)
              setCopied(true)
            } catch {
              setCopied(false)
            }
          }}
        >
          {copied ? 'Copied sample draft' : 'Copy sample draft'}
        </button>
      </article>
    </div>
  )
}

function TrackerDemo() {
  const [rows, setRows] = useState(DEMO_TRACKER)
  const statuses = ['Saved', 'Applied', 'Interviewing', 'Offer'] as const

  return (
    <div className="pitch-demo">
      <DemoBadge />
      <ul className="pitch-tracker">
        {rows.map((row) => (
          <li key={row.id} className="pitch-card">
            <p className="pitch-card__kicker">{row.status}</p>
            <h3>{row.title}</h3>
            <p>{row.company}</p>
            <div className="pitch-status" role="group" aria-label={`Status for ${row.title}`}>
              {statuses.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={row.status === status ? 'is-on' : undefined}
                  onClick={() =>
                    setRows((current) =>
                      current.map((item) => (item.id === row.id ? { ...item, status } : item))
                    )
                  }
                >
                  {status}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PitchDeck() {
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [presenting, setPresenting] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const total = PITCH_SLIDES.length
  const slide = PITCH_SLIDES[index]
  const progress = ((index + 1) / total) * 100

  const go = useCallback(
    (next: number) => {
      const clamped = clampSlide(next, total)
      setDirection(clamped >= index ? 'forward' : 'back')
      setIndex(clamped)
    },
    [index, total]
  )

  const toggleFullscreen = useCallback(async () => {
    const node = stageRef.current
    if (!node) return
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
        setPresenting(false)
      } else {
        await node.requestFullscreen()
        setPresenting(true)
      }
    } catch {
      setPresenting((value) => !value)
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const action = pitchNavFromKey(event.key, event.target as HTMLElement | null)
      if (!action) return
      if (action === 'next' || action === 'prev' || action === 'first' || action === 'last') {
        event.preventDefault()
      }
      if (action === 'next') go(index + 1)
      if (action === 'prev') go(index - 1)
      if (action === 'first') go(0)
      if (action === 'last') go(total - 1)
      if (action === 'fullscreen') {
        event.preventDefault()
        void toggleFullscreen()
      }
      if (action === 'exit' && document.fullscreenElement) {
        void document.exitFullscreen()
        setPresenting(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, index, toggleFullscreen, total])

  useEffect(() => {
    const onFs = () => setPresenting(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFs)
    return () => document.removeEventListener('fullscreenchange', onFs)
  }, [])

  const body = useMemo(() => {
    switch (slide.id) {
      case 'title':
        return (
          <div className="pitch-hero">
            <div>
              <DemoBadge />
              <h1>Catalyst</h1>
              <p className="pitch-lead">
                Save a job or internship, draft a resume for that role, then practice the interview.
              </p>
              <p className="pitch-note">
                Built for students in India. This walkthrough never signs you in, spends AI quota, or
                writes user records.
              </p>
            </div>
            <ProductMock />
          </div>
        )
      case 'problem':
        return (
          <>
            <h1>A first role is hard to prepare for</h1>
            <div className="pitch-grid pitch-grid--3">
              <article className="pitch-card">
                <Briefcase className="pitch-icon" aria-hidden="true" />
                <h3>Listings are noisy</h3>
                <p>Students bounce between boards, then lose the role they meant to apply for.</p>
              </article>
              <article className="pitch-card">
                <FileText className="pitch-icon" aria-hidden="true" />
                <h3>One resume for every job</h3>
                <p>A school draft rarely matches the internship in front of them.</p>
              </article>
              <article className="pitch-card">
                <Mic2 className="pitch-icon" aria-hidden="true" />
                <h3>Interview practice is rare</h3>
                <p>Most students never rehearse out loud before the real conversation.</p>
              </article>
            </div>
          </>
        )
      case 'solution':
        return (
          <div className="pitch-hero">
            <div>
              <h1>One calm workspace for the whole application</h1>
              <p className="pitch-lead">
                Find or add a role, save it, tailor a resume, practice the interview, and keep the
                tracker in one place.
              </p>
              <ul className="pitch-pills">
                <li>Public job search</li>
                <li>Resume builder and tailor</li>
                <li>Live interview practice</li>
                <li>Application tracker</li>
              </ul>
            </div>
            <ProductMock compact />
          </div>
        )
      case 'how':
        return (
          <>
            <h1>How a student uses Catalyst</h1>
            <ol className="pitch-flow">
              <li>
                <span>01</span>
                <strong>Find or add a role</strong>
                <p>Search public listings, or paste a job they already have.</p>
              </li>
              <li>
                <span>02</span>
                <strong>Save it</strong>
                <p>The signed-in dashboard is the hub for that application.</p>
              </li>
              <li>
                <span>03</span>
                <strong>Tailor a resume</strong>
                <p>Draft or improve the resume for that role, then review it.</p>
              </li>
              <li>
                <span>04</span>
                <strong>Practice and track</strong>
                <p>Rehearse the interview and keep the status on the board.</p>
              </li>
            </ol>
          </>
        )
      case 'jobs':
        return (
          <>
            <h1>Job search demo</h1>
            <JobsDemo />
          </>
        )
      case 'resume':
        return (
          <>
            <h1>Resume tailor demo</h1>
            <ResumeDemo />
          </>
        )
      case 'interview':
        return (
          <>
            <h1>Interview demo</h1>
            <InterviewDemo />
          </>
        )
      case 'email':
        return (
          <>
            <h1>Cold email demo</h1>
            <EmailDemo />
          </>
        )
      case 'tracker':
        return (
          <>
            <h1>Tracker demo</h1>
            <TrackerDemo />
          </>
        )
      case 'safety':
        return (
          <>
            <h1>Safety and age rules</h1>
            <div className="pitch-grid pitch-grid--2">
              <article className="pitch-card">
                <ShieldCheck className="pitch-icon" aria-hidden="true" />
                <h3>Under 12</h3>
                <p>Cannot search jobs or internships.</p>
              </article>
              <article className="pitch-card">
                <Users className="pitch-icon" aria-hidden="true" />
                <h3>Ages 12+</h3>
                <p>Can search both jobs and internships.</p>
              </article>
              <article className="pitch-card">
                <Mail className="pitch-icon" aria-hidden="true" />
                <h3>Under 18</h3>
                <p>Default to reach-out mode for companies that host school students.</p>
              </article>
              <article className="pitch-card">
                <CheckCircle2 className="pitch-icon" aria-hidden="true" />
                <h3>Adults</h3>
                <p>See normal listings. Saved jobs and interviews stay behind sign-in.</p>
              </article>
            </div>
          </>
        )
      case 'live':
        return (
          <>
            <h1>Shipped today, not a mock-up</h1>
            <p className="pitch-lead">
              These are product facts from the live app. There is no public user-count or revenue
              number to show.
            </p>
            <div className="pitch-stats">
              <article>
                <Languages className="pitch-icon" aria-hidden="true" />
                <strong>11</strong>
                <span>languages in the product</span>
              </article>
              <article>
                <Sparkles className="pitch-icon" aria-hidden="true" />
                <strong>4</strong>
                <span>India-first languages: English, Hindi, Marathi, Odia</span>
              </article>
              <article>
                <Briefcase className="pitch-icon" aria-hidden="true" />
                <strong>Public</strong>
                <span>job search without an account</span>
              </article>
              <article>
                <ShieldCheck className="pitch-icon" aria-hidden="true" />
                <strong>30 days</strong>
                <span>idle stored app data is cleared; accounts stay</span>
              </article>
            </div>
          </>
        )
      case 'roadmap':
        return (
          <>
            <h1>What comes next</h1>
            <div className="pitch-grid pitch-grid--2">
              <article className="pitch-card">
                <p className="pitch-card__kicker">Live now</p>
                <h3>Search, resume, interview, tracker</h3>
                <p>Students can already save a role, tailor a resume, practice, and track status.</p>
              </article>
              <article className="pitch-card">
                <p className="pitch-card__kicker">Still ahead</p>
                <h3>Gmail send</h3>
                <p>Cold-email drafts can be copied today. Sending from Gmail is not connected yet.</p>
              </article>
            </div>
          </>
        )
      case 'close':
        return (
          <div className="pitch-hero">
            <div>
              <h1>Try Catalyst</h1>
              <p className="pitch-lead">
                Search public jobs without an account, or sign in to save a role and practice.
              </p>
              <div className="pitch-row">
                <Link href="/jobs" className="hm-btn hm-btn--primary">
                  Open job search
                </Link>
                <Link href="/auth/signup" className="hm-btn">
                  Get started
                </Link>
                <Link href="/" className="hm-btn hm-btn--ghost">
                  Back to home
                </Link>
              </div>
              <p className="pitch-note">
                Live product: catalyst-sooty.vercel.app · Walkthrough: /pitch
              </p>
            </div>
            <ProductMock compact />
          </div>
        )
      default:
        return null
    }
  }, [slide.id])

  return (
    <div ref={stageRef} className={`pitch-stage${presenting ? ' is-presenting' : ''}`}>
      <a href="#pitch-slide" className="sr-only focus:not-sr-only">
        Skip to slide
      </a>
      <div className="pitch-progressbar" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
      <header className="pitch-bar">
        <p className="pitch-bar__brand">
          Catalyst <span>pitch</span>
        </p>
        <p className="pitch-bar__count" aria-live="polite">
          {index + 1} / {total}
        </p>
        <div className="pitch-bar__actions">
          <button type="button" className="hm-btn" onClick={() => void toggleFullscreen()}>
            {presenting ? 'Exit full screen' : 'Full screen'}
          </button>
          <Link href="/" className="hm-btn hm-btn--ghost">
            Close
          </Link>
        </div>
      </header>

      <main id="main-content" className="pitch-main">
        <p className="pitch-kicker">{slide.kicker}</p>
        <section
          id="pitch-slide"
          key={slide.id}
          className={`pitch-slide pitch-slide--${direction}`}
          aria-roledescription="slide"
          aria-label={`Slide ${index + 1} of ${total}: ${slide.title}`}
        >
          {body}
        </section>
      </main>

      <footer className="pitch-controls">
        <button type="button" className="hm-btn" onClick={() => go(index - 1)} disabled={index === 0}>
          Previous slide
        </button>
        <div className="pitch-dots" role="tablist" aria-label="Slides">
          {PITCH_SLIDES.map((item, itemIndex) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={itemIndex === index}
              aria-label={item.title}
              className={itemIndex === index ? 'is-on' : undefined}
              onClick={() => go(itemIndex)}
            />
          ))}
        </div>
        <button
          type="button"
          className="hm-btn hm-btn--primary"
          onClick={() => go(index + 1)}
          disabled={index === total - 1}
          aria-label="Next slide"
        >
          Next slide
        </button>
      </footer>
    </div>
  )
}

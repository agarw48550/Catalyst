'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  DEMO_EMAIL,
  DEMO_INTERVIEW,
  DEMO_RESUME_AFTER,
  DEMO_RESUME_BEFORE,
  DEMO_TRACKER,
  filterDemoJobs,
  type DemoJob,
} from '@/lib/pitch/demo-data'
import { clampSlide, pitchNavFromKey } from '@/lib/pitch/nav'
import '@/app/pitch.css'

const SLIDES = [
  { id: 'title', kicker: 'Investor walkthrough' },
  { id: 'audience', kicker: 'Who it is for' },
  { id: 'flow', kicker: 'Product flow' },
  { id: 'jobs', kicker: 'Live demo' },
  { id: 'resume', kicker: 'Live demo' },
  { id: 'interview', kicker: 'Live demo' },
  { id: 'email', kicker: 'Live demo' },
  { id: 'tracker', kicker: 'Live demo' },
  { id: 'safety', kicker: 'Trust' },
  { id: 'close', kicker: 'Next step' },
] as const

function DemoBadge() {
  return (
    <p className="pitch-demo-badge" role="note">
      Demo · sample data · no live AI · nothing saved
    </p>
  )
}

function JobsDemo() {
  const [query, setQuery] = useState('')
  const [location, setLocation] = useState('India')
  const [results, setResults] = useState<DemoJob[]>([])
  const [searched, setSearched] = useState(false)

  function runSearch(event: React.FormEvent) {
    event.preventDefault()
    setResults(filterDemoJobs(query, location))
    setSearched(true)
  }

  return (
    <div className="pitch-demo">
      <DemoBadge />
      <form className="pitch-demo__form" onSubmit={runSearch}>
        <label>
          Role or keywords
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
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
      <div className="pitch-demo__results" aria-live="polite">
        {!searched ? (
          <p className="pitch-empty" role="status">
            Enter a role, then search the sample listings. Try “intern” or “frontend”.
          </p>
        ) : searched && results.length === 0 ? (
          <p className="pitch-empty" role="status">
            No sample roles match. Try “intern”, “data”, or “frontend”.
          </p>
        ) : (
          <ul>
            {results.map((job) => (
              <li key={job.id} className="pitch-card">
                <p className="pitch-card__kicker">
                  {job.kind} · {job.workplace}
                </p>
                <h3>{job.title}</h3>
                <p>
                  {job.company} · {job.location}
                </p>
                <p className="pitch-card__why">
                  Sample fit {job.fit}: {job.why}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function ResumeDemo() {
  const [tailored, setTailored] = useState(false)
  return (
    <div className="pitch-demo">
      <DemoBadge />
      <p className="pitch-lead">
        On the real product, a student saves a role, then drafts or tailors a resume for that job.
        This slide uses a canned before-and-after. No model is called.
      </p>
      <div className="pitch-split">
        <article className="pitch-card">
          <h3>Before</h3>
          <pre>{DEMO_RESUME_BEFORE}</pre>
        </article>
        <article className="pitch-card">
          <h3>{tailored ? 'After tailor' : 'Waiting'}</h3>
          {tailored ? (
            <pre>{DEMO_RESUME_AFTER}</pre>
          ) : (
            <p className="pitch-empty">Tap tailor to show the sample rewrite.</p>
          )}
        </article>
      </div>
      <button type="button" className="hm-btn hm-btn--primary" onClick={() => setTailored(true)}>
        Show sample tailor
      </button>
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
    <div className="pitch-demo">
      <DemoBadge />
      <p className="pitch-lead">
        {DEMO_INTERVIEW.role} · {DEMO_INTERVIEW.company}. Questions and the report are canned.
      </p>
      {!showReport ? (
        <form className="pitch-demo__form" onSubmit={submitAnswer}>
          <p className="pitch-progress">
            Question {step + 1} of {DEMO_INTERVIEW.questions.length}
          </p>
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
  const [copied, setCopied] = useState(false)
  return (
    <div className="pitch-demo">
      <DemoBadge />
      <p className="pitch-lead">
        Under-18 students default to reach-out mode: a short note to a company that hosts school
        students. This draft is sample text only and is not sent.
      </p>
      <article className="pitch-card">
        <p className="pitch-card__kicker">To {DEMO_EMAIL.to}</p>
        <h3>{DEMO_EMAIL.subject}</h3>
        <pre>{DEMO_EMAIL.body}</pre>
        <button
          type="button"
          className="hm-btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(`${DEMO_EMAIL.subject}\n\n${DEMO_EMAIL.body}`)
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
      <p className="pitch-lead">Move a sample card. Changes stay on this page only.</p>
      <ul className="pitch-tracker">
        {rows.map((row) => (
          <li key={row.id} className="pitch-card">
            <h3>{row.title}</h3>
            <p>{row.company}</p>
            <label>
              Status
              <select
                value={row.status}
                onChange={(event) =>
                  setRows((current) =>
                    current.map((item) =>
                      item.id === row.id ? { ...item, status: event.target.value } : item
                    )
                  )
                }
              >
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function PitchDeck() {
  const [index, setIndex] = useState(0)
  const [presenting, setPresenting] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const total = SLIDES.length
  const slide = SLIDES[index]

  const go = useCallback(
    (next: number) => {
      setIndex(clampSlide(next, total))
    },
    [total]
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
          <>
            <h1>Catalyst</h1>
            <DemoBadge />
            <p className="pitch-lead">
              A calm career workspace for students in India: save a job or internship, draft a
              resume for that role, then practice the interview.
            </p>
            <p className="pitch-note">
              This walkthrough uses sample data. It does not sign you in, spend AI quota, or write
              user records.
            </p>
          </>
        )
      case 'audience':
        return (
          <>
            <h1>Who Catalyst is for</h1>
            <ul className="pitch-list">
              <li>Teens and young adults looking for a first internship or entry-level role.</li>
              <li>Under-12s cannot search jobs or internships.</li>
              <li>Ages 12+ can search both jobs and internships.</li>
              <li>Under-18s default to reach-out mode; adults see normal listings.</li>
              <li>English, Hindi, Marathi, and Odia, plus more languages in the product.</li>
            </ul>
          </>
        )
      case 'flow':
        return (
          <>
            <h1>How a student uses Catalyst</h1>
            <ol className="pitch-steps">
              <li>
                <strong>Find or add a role.</strong> Search public listings, or paste a job they
                already have.
              </li>
              <li>
                <strong>Save it.</strong> The signed-in dashboard is the hub.
              </li>
              <li>
                <strong>Draft or tailor a resume</strong> for that role, then review it.
              </li>
              <li>
                <strong>Practice the interview</strong> and keep the application on a tracker.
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
            <h1>Age, privacy, and honest AI</h1>
            <ul className="pitch-list">
              <li>Sign-in is required before saved jobs, resumes, and interviews.</li>
              <li>If a free AI model is busy, the product says so and can fall back.</li>
              <li>This pitch never calls those models.</li>
              <li>Inactive stored app data is warned, then cleared; accounts stay.</li>
            </ul>
          </>
        )
      case 'close':
        return (
          <>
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
          </>
        )
      default:
        return null
    }
  }, [slide.id])

  return (
    <div
      ref={stageRef}
      className={`pitch-stage${presenting ? ' is-presenting' : ''}`}
    >
      <a href="#pitch-slide" className="sr-only focus:not-sr-only">
        Skip to slide
      </a>
      <header className="pitch-bar">
        <p className="pitch-bar__brand">
          Catalyst <span>pitch</span>
        </p>
        <p className="pitch-bar__count" aria-live="polite">
          Slide {index + 1} of {total}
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
          className="pitch-slide"
          aria-roledescription="slide"
          aria-label={`Slide ${index + 1} of ${total}`}
        >
          {body}
        </section>
      </main>

      <footer className="pitch-controls">
        <button
          type="button"
          className="hm-btn"
          onClick={() => go(index - 1)}
          disabled={index === 0}
        >
          Previous slide
        </button>
        <p className="pitch-hint">Arrow keys, Space, F for full screen</p>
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

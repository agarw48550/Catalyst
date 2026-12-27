'use client'

import { JobResumeStep } from '@/components/job-resume-step'

/** Public fixture so resume PDF upload UI can be checked without Clerk keys. */
export default function ResumeUploadFixturePage() {
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="mb-4 text-xl font-semibold">Resume upload fixture</h1>
      <JobResumeStep
        applicationId="e2e-resume-upload"
        initialResumeText=""
        jobTitle="Campus intern"
        company="Catalyst"
        language="en"
        onResumeSaved={() => undefined}
        resumeOnly
      />
    </main>
  )
}

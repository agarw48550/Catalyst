import { redirect } from 'next/navigation'

/** Legacy marketing URL — application tracker is live on the dashboard. */
export default function ResearchPage() {
  redirect('/dashboard/tracker')
}

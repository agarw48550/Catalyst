import { redirect } from 'next/navigation'
import { SignInTicket } from './sign-in-ticket'

/** Plain /sign-in visits go to the login form. Ticket URLs keep the QA flow. */
export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const params = await searchParams
  const ticket = params.__clerk_ticket
  const hasTicket = Array.isArray(ticket) ? Boolean(ticket[0]) : Boolean(ticket)
  if (!hasTicket) redirect('/auth/login')
  return <SignInTicket />
}

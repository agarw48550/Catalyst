/**
 * Template follow-up email — no invented facts; under-18 tone when age < 18.
 * Used when AI is unavailable or as the editable starter.
 */

export function buildFollowUpTemplate(input: {
  company: string
  firstName: string
  age: number | null
  kind: 'job' | 'outreach'
  jobTitle?: string
}): { subject: string; body: string } {
  const company = input.company.trim() || 'your team'
  const name = input.firstName.trim() || (input.age != null && input.age < 18 ? 'a student' : 'me')
  const youth = input.age != null && input.age < 18

  if (input.kind === 'outreach') {
    const subject = youth
      ? `Following up — short school attachment at ${company}`
      : `Following up — internship enquiry at ${company}`
    const body = youth
      ? [
          `Dear ${company} team,`,
          '',
          `I hope you are well. I wrote earlier about a short school holiday attachment or work shadow.`,
          `I am still interested if you have any guidance on who I should contact, or whether such opportunities are open.`,
          '',
          'Thank you for your time.',
          '',
          `Kind regards,`,
          name,
        ].join('\n')
      : [
          `Dear ${company} hiring team,`,
          '',
          `I hope you are well. I am following up on my earlier note about internship or early-career opportunities.`,
          `I remain interested and would welcome any next step you can share.`,
          '',
          'Thank you for your time.',
          '',
          `Kind regards,`,
          name,
        ].join('\n')
    return { subject, body }
  }

  const role = input.jobTitle?.trim() || 'the role'
  const subject = `Following up — ${role} at ${company}`
  const body = [
    `Dear ${company} hiring team,`,
    '',
    `I hope you are well. I applied for ${role} and wanted to politely follow up.`,
    `I remain very interested and am happy to share anything else that would help.`,
    '',
    'Thank you for considering my application.',
    '',
    `Kind regards,`,
    name,
  ].join('\n')
  return { subject, body }
}

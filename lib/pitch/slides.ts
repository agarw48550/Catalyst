export const PITCH_SLIDES = [
  { id: 'title', kicker: 'Investor walkthrough', title: 'Catalyst' },
  { id: 'problem', kicker: 'The problem', title: 'A first role is hard to prepare for' },
  { id: 'solution', kicker: 'The solution', title: 'One calm workspace for the whole application' },
  { id: 'how', kicker: 'How it works', title: 'How a student uses Catalyst' },
  { id: 'jobs', kicker: 'Live demo', title: 'Job search demo' },
  { id: 'resume', kicker: 'Live demo', title: 'Resume tailor demo' },
  { id: 'interview', kicker: 'Live demo', title: 'Interview demo' },
  { id: 'email', kicker: 'Live demo', title: 'Cold email demo' },
  { id: 'tracker', kicker: 'Live demo', title: 'Tracker demo' },
  { id: 'safety', kicker: 'Trust', title: 'Safety and age rules' },
  { id: 'live', kicker: 'What is live', title: 'Shipped today, not a mock-up' },
  { id: 'roadmap', kicker: 'Roadmap', title: 'What comes next' },
  { id: 'close', kicker: 'Next step', title: 'Try Catalyst' },
] as const

export type PitchSlideId = (typeof PITCH_SLIDES)[number]['id']

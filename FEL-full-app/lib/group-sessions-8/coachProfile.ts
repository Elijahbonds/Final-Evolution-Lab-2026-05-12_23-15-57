// lib/group-sessions-8/coachProfile.ts — Static profile constants for /coach/elijah (no database write required).

export const PUBLIC_BUSINESS_CONTACT = {
  address: '18543 Devonshire St #2012, Northridge, CA 91324',
  phone: '(424) 415-8330',
  email: 'FinalEvolution.us@gmail.com',
  line: '18543 Devonshire St #2012, Northridge, CA 91324 · (424) 415-8330 · FinalEvolution.us@gmail.com',
} as const;

export const COACH_ELIJAH_PROFILE = {
  name: 'Elijah Bonds',
  headline: 'Athletic performance coaching: strength, conditioning, mobility and on-court skill in small groups of up to 8 adults.',
  bio: 'Train in person or in live online small-group sessions built around 30 minutes of strength and conditioning plus 30 minutes of correctives and athletic skill.',
  inPersonHref: '/groups',
  onlineHref: '/groups?mode=online',
  oneOnOneHref: '/groups/one-on-one',
  contact: PUBLIC_BUSINESS_CONTACT,
  adultsNotice: 'Group sessions are for adults 18 and over.',
} as const;

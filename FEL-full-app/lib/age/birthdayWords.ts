/** The words on /account/birthday. DRAFT for the owner to approve; off behind BIRTH_DATE_ENABLED. No imports: the page and its form both read this. */
export const BIRTHDAY_WORDS = {
  title: 'Add your birthday',
  lead: 'You gave us your birth year. Add the month and day so we know the day you turn 18.',
  once: 'You can set this once. To correct a mistake later, contact support.',
  privacy: 'Your birthday is used to work out your age. It is never shown to coaches or other players.',
  month: 'Month',
  day: 'Day',
  save: 'Save birthday',
  savedAdult: 'Saved. You are 18 or over, so adult features are open.',
  savedNotYet: 'Saved. Nothing changes until your 18th birthday.',
  notNeeded: 'There is nothing to add. Your age is already settled from what you gave us.',
  errors: {
    bad_date: 'That is not a real date.',
    already: 'Your birthday is already saved. To correct it, contact support.',
    no_year: 'Tell us your birth year first.',
    under_13: 'This is not available for your account.',
    not_ready: 'We could not save that right now. Try again later.',
  },
} as const;

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

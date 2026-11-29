const ACCOUNT_PAGES = { ai: 'credits', plan: 'billing' } as const

// oxlint-disable-next-line tamery/no-comments
// The API takes billing returns only on the site's /account pages; a Stripe page opened in the system browser must return through /open to hand back to the app.
export const stripeReturnUrl = (section: keyof typeof ACCOUNT_PAGES) =>
  window.electron ||
  new URLSearchParams(location.search).get('type') === 'desktop'
    ? `${import.meta.env.VITE_PUBLIC_MAIN_URL}/account/billing?type=desktop&subscription=done`
    : `${import.meta.env.VITE_PUBLIC_MAIN_URL}/account/${ACCOUNT_PAGES[section]}`

export const openStripe = ({ url }: { url: string }) => {
  if (window.electron) {
    window.open(url)
  } else {
    location.assign(url)
  }
}

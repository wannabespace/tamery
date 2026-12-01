const ACCOUNT_PAGES = { account: 'billing', ai: 'credits' } as const

// WARN(contract): The API takes billing returns only on the site's /account pages; a Stripe page in the system browser returns to the app through /open.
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

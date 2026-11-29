export const parseSSLConfig = (searchParams: URLSearchParams) =>
  searchParams.get('ssl')?.toLowerCase() === 'true'

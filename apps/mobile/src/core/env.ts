export const env = {
  API_URL: process.env.EXPO_PUBLIC_API_URL || 'https://api.tamery.app',
  MAIN_URL: process.env.EXPO_PUBLIC_MAIN_URL || 'https://tamery.app',
  PROXY_URL: process.env.EXPO_PUBLIC_PROXY_URL || 'https://proxy.tamery.app',
  POSTHOG_TOKEN: process.env.EXPO_PUBLIC_POSTHOG_TOKEN || null,
}

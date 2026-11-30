import { z } from 'zod'

// WARN: Runs before every other module: zod reads `jitless` as each object schema is built, and its eval probe is a CSP violation. Keep the rest behind the dynamic import.
z.config({ jitless: true })

await import('./main')

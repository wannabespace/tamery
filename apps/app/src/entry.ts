import { z } from 'zod'

// WARN(race): Must run before any module builds a zod schema, whose eval probe violates CSP, so keep the rest behind the dynamic import.
z.config({ jitless: true })

await import('./main')

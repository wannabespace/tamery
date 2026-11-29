import '@tamery/shared/arktype-config'

// WARN: Keep every other module behind a dynamic import: a static one reaching arktype runs before configure() in production only.
await import('./main')

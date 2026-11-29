import '@tamery/shared/arktype-config'

// oxlint-disable-next-line tamery/no-comments
// Keep every other module behind a dynamic import: a static one reaching arktype runs before configure() in production only.
await import('./main')

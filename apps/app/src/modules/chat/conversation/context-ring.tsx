const RING_RADIUS = 6
const RING_LENGTH = 2 * Math.PI * RING_RADIUS

const getStroke = (share: number, isReached: boolean) => {
  if (isReached) {
    return 'stroke-destructive'
  }
  return share >= 0.9 ? 'stroke-warning' : 'stroke-current'
}

export const ContextRing = ({
  isReached = false,
  share,
}: {
  isReached?: boolean
  share: number
}) => (
  <svg viewBox="0 0 16 16" className="size-4 -rotate-90">
    <circle
      cx="8"
      cy="8"
      r={RING_RADIUS}
      fill="none"
      strokeWidth="2"
      className="stroke-foreground/15"
    />
    <circle
      cx="8"
      cy="8"
      r={RING_RADIUS}
      fill="none"
      strokeWidth="2"
      strokeLinecap="round"
      strokeDasharray={RING_LENGTH}
      strokeDashoffset={RING_LENGTH * (1 - share)}
      className={getStroke(share, isReached)}
    />
  </svg>
)

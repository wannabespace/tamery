import { memoize } from 'memoza'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

const viewportType = z.object({
  x: z.number(),
  y: z.number(),
  zoom: z.number(),
})

const positionsType = z.record(
  z.string(),
  z.object({ x: z.number(), y: z.number() })
)

export type Positions = z.infer<typeof positionsType>

export const visualizerStore = memoize((resourceId: string) =>
  createWebStorageValue({
    defaultValue: { positions: {}, viewports: {} },
    key: `visualizer-${resourceId}`,
    schema: z.object({
      positions: z.record(z.string(), positionsType),
      viewports: z.record(z.string(), viewportType),
    }),
    type: 'localStorage',
  })
)

const setPositions = (
  id: string,
  schema: string,
  change: (positions: Positions) => Positions
) => {
  visualizerStore(id).set(
    (state) =>
      ({
        ...state,
        positions: {
          ...state.positions,
          [schema]: change(state.positions[schema] ?? {}),
        },
      }) satisfies typeof state
  )
}

export const visualizerLayout = {
  moveTable: (id: string, schema: string, from: string, to: string | null) =>
    setPositions(id, schema, ({ [from]: position, ...rest }) =>
      position && to ? { ...rest, [to]: position } : rest
    ),
  setPositions,
  setViewport: (
    id: string,
    schema: string,
    viewport: z.infer<typeof viewportType>
  ) => {
    visualizerStore(id).set(
      (state) =>
        ({
          ...state,
          viewports: { ...state.viewports, [schema]: viewport },
        }) satisfies typeof state
    )
  },
}

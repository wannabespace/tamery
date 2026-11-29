export type IcoSize = 16 | 24 | 32 | 48 | 64 | 128 | 256

export interface Transform {
  corners?: 'round' | 'squircle'
  zoom?: number
}

export interface PngOutput extends Transform {
  size: number
}

export interface IcoOutput extends Transform {
  sizes: readonly [IcoSize, ...IcoSize[]]
}

export interface Files {
  [file: `${string}.ico`]: IcoOutput
  [file: `${string}.png`]: PngOutput
}

export interface ResizeConfig {
  images: Record<string, Record<string, Files>>
  zoom?: number
}

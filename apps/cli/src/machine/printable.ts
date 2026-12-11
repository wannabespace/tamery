const CONTROL_CHARACTERS = /[\p{Cc}\p{Cf}]/gu

export const printable = (text: string) =>
  text.replaceAll(CONTROL_CHARACTERS, '')

export const MAX_LABEL_LENGTH = 100

export const toLabel = (text: string) =>
  printable(text).slice(0, MAX_LABEL_LENGTH)

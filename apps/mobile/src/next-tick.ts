export const nextTick = <A extends unknown[]>(
  task: (...args: A) => void,
  ...args: A
) => queueMicrotask(() => task(...args))

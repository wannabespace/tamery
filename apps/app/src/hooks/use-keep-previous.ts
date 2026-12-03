import { AsyncResult } from 'effect/reactivity'
import { useState } from 'react'

export const useKeepPrevious = <A, E>(
  result: AsyncResult.AsyncResult<A, E>
) => {
  const [previous, setPrevious] = useState(result)
  if (previous !== result && !AsyncResult.isInitial(result)) {
    setPrevious(result)
  }
  return AsyncResult.isInitial(result) && AsyncResult.isSuccess(previous)
    ? AsyncResult.waiting(previous)
    : result
}

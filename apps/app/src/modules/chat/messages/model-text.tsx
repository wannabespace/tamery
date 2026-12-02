import { Response } from '@tamery/ui/components/response'

import { MODEL_DISALLOWED_ELEMENTS } from './model-elements'
import { useResponseSlots } from './response-slots'

export const ModelText = ({ text }: { text: string }) => {
  const slots = useResponseSlots()
  return (
    <Response {...slots} disallowedElements={MODEL_DISALLOWED_ELEMENTS}>
      {text}
    </Response>
  )
}

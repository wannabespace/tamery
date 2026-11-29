import { useConnectionContext } from '~/core/connection/route'

import { getCapabilities } from './capabilities'

export const useObjectNames = () =>
  getCapabilities(useConnectionContext().dialect).names

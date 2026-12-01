import { DeleteAccount } from './delete-account'
import { PlanSettings } from './plan-settings'
import { Sessions } from './sessions'

export const AccountSettings = () => (
  <>
    <PlanSettings />
    <Sessions />
    <DeleteAccount />
  </>
)

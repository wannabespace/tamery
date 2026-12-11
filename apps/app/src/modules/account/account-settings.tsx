import { DeleteAccount } from './delete-account'
import { Profile } from './profile'
import { Sessions } from './sessions'

export const AccountSettings = () => (
  <>
    <Profile />
    <Sessions />
    <DeleteAccount />
  </>
)

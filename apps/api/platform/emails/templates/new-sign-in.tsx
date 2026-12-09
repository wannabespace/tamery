import { Link, Section, Text } from '@react-email/components'
import { ORIGINS } from '@tamery/shared/net/origins'

import { Base } from '../components/base'
import { Button } from '../components/button'

export const NewSignIn = ({
  device,
  ipAddress,
  location,
  signedInWithPasskey,
  twoFactorEnabled,
}: {
  device: string
  ipAddress: string
  location: string | null
  signedInWithPasskey: boolean
  twoFactorEnabled: boolean
}) => {
  let advice =
    "If it wasn't, sign that device out and turn on two-factor authentication."

  if (signedInWithPasskey) {
    advice =
      "If it wasn't, sign that device out and delete any passkey you don't recognize under Authentication: a passkey sign-in skips two-factor authentication."
  } else if (twoFactorEnabled) {
    advice =
      "If it wasn't, sign that device out right away: whoever it was also got past two-factor authentication."
  }

  return (
    <Base
      footnote={
        location && (
          <Link className="text-muted-foreground" href="https://db-ip.com">
            IP Geolocation by DB-IP
          </Link>
        )
      }
      preview={`New sign-in from ${device}`}
      title="New sign-in to your account"
    >
      <Section className="mb-5">
        <Text>Someone just signed in to your Tamery account.</Text>
        <Text>
          <strong>Device:</strong> {device}
          <br />
          <strong>IP address:</strong> {ipAddress || 'Unknown'}
          {location && (
            <>
              <br />
              <strong>Approximate location:</strong> {location}
            </>
          )}
        </Text>
        <Text>If this was you, there&apos;s nothing to do.</Text>
        <Text>{advice}</Text>
      </Section>
      <Button href={`${ORIGINS.web}/settings/account`}>Review sessions</Button>
    </Base>
  )
}

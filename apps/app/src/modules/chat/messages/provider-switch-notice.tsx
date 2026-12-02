import { TranscriptNotice } from './transcript-notice'

export const ProviderSwitchNotice = ({ text }: { text: string | undefined }) =>
  text ? (
    <TranscriptNotice>
      <span data-mask>{text}</span>
    </TranscriptNotice>
  ) : null

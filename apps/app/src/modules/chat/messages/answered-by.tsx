import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'

export const AnsweredBy = ({
  fellBackFrom,
  name,
}: {
  fellBackFrom: string[] | undefined
  name: string
}) => (
  <Tooltip>
    <TooltipTrigger render={<span />}>
      <span data-mask>{name}</span>
      {!!fellBackFrom?.length && ' (fallback)'}
    </TooltipTrigger>
    <TooltipContent side="top">
      {fellBackFrom?.length
        ? `Answered by ${name} because ${fellBackFrom.join(', ')} couldn’t answer`
        : `Answered by ${name}, the first provider in Settings → Providers that could answer`}
    </TooltipContent>
  </Tooltip>
)

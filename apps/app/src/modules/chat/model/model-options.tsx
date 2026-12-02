import { DashboardSpeed01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatEffort } from '@tamery/ai/models'
import { Field, FieldLabel } from '@tamery/ui/components/field'
import { Progress } from '@tamery/ui/components/progress'
import { Separator } from '@tamery/ui/components/separator'
import { Slider } from '@tamery/ui/components/slider'
import { Switch } from '@tamery/ui/components/switch'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@tamery/ui/components/tooltip'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { useQuery } from '@tanstack/react-query'
import { format, isToday } from 'date-fns'
import type { ReactNode, RefObject } from 'react'
import { useId } from 'react'

import { getProviderName } from '~/core/settings/ai-provider-description'
import type { AiProvider } from '~/core/user/ai-providers'
import type { ORPCOutputs } from '~/lib/orpc'

import { agentLimitsQuery } from '../agent/agents'
import type { ChatModelOptions } from '../stores'

export const EFFORT_LABELS: Record<ChatEffort, string> = {
  high: 'High',
  low: 'Low',
  max: 'Max',
  medium: 'Medium',
  xhigh: 'Extra high',
}

export const CONTROLS = 'input[type="range"], [role="switch"]'

const LIMIT_LABELS: Record<string, string> = {
  five_hour: '5-hour limit',
  seven_day: 'Weekly limit',
  seven_day_opus: 'Weekly Opus limit',
  seven_day_sonnet: 'Weekly Sonnet limit',
}

const left = ({ utilization }: { utilization: number }) =>
  Math.min(Math.max(1 - utilization, 0), 1)

const InfoRow = ({
  children,
  label,
}: {
  children: ReactNode
  label: ReactNode
}) => (
  <div className="flex h-5 items-center justify-between gap-3">
    <span className="text-muted-foreground shrink-0">{label}</span>
    {children}
  </div>
)

const formatRate = new Intl.NumberFormat('en-US', {
  currency: 'USD',
  maximumFractionDigits: 3,
  maximumSignificantDigits: 2,
  minimumFractionDigits: 2,
  roundingPriority: 'morePrecision',
  style: 'currency',
  trailingZeroDisplay: 'stripIfInteger',
}).format

export const ModelOptions = ({
  efforts,
  isPinned,
  options,
  price,
  via,
  onChange,
  onLeave,
  onPin,
  ref,
}: {
  isPinned: boolean
  efforts: readonly ChatEffort[]
  options: Required<ChatModelOptions>
  price: ORPCOutputs['ai']['models']['models'][number]['price']
  via: AiProvider | undefined
  onChange: (option: ChatModelOptions) => void
  onLeave: () => void
  onPin: (provider: AiProvider, pinned: boolean) => void
  ref: RefObject<HTMLDivElement | null>
}) => {
  const fastId = useId()
  const effortIndex = efforts.indexOf(options.effort)
  const agent = via?.kind === 'agent' ? via : null
  const { data: limits = {} } = useQuery({
    ...agentLimitsQuery(agent?.agentId ?? ''),
    enabled: !!agent,
  })
  const shownLimits = Object.entries(limits).filter(
    ([key]) => key in LIMIT_LABELS
  )
  const tightest = shownLimits.toSorted(
    ([, a], [, b]) => b.utilization - a.utilization
  )[0]?.[1]
  const nextReset = tightest && new Date(tightest.resetsAt * 1000)

  const move = (step: 1 | -1) => {
    const controls = [
      ...(ref.current?.querySelectorAll<HTMLElement>(CONTROLS) ?? []),
    ]
    const to = controls.indexOf(document.activeElement as HTMLElement) + step
    controls[Math.min(Math.max(to, 0), controls.length - 1)]?.focus()
  }

  useHotkeys(
    [
      { callback: () => move(1), hotkey: 'ArrowDown' },
      { callback: () => move(-1), hotkey: 'ArrowUp' },
      { callback: onLeave, hotkey: 'Escape' },
    ],
    // WARN(engine): Capture with stopPropagation: a slider would take Up and Down as a step, and the window's Escape-to-Navigator would close the picker.
    { capture: true, ignoreInputs: false, stopPropagation: true, target: ref }
  )
  return (
    <div ref={ref} className="flex flex-col gap-4 p-3">
      {efforts.length > 1 && (
        <>
          <Field>
            <Field orientation="horizontal">
              <FieldLabel>Effort</FieldLabel>
              <span className="text-muted-foreground text-sm">
                {EFFORT_LABELS[options.effort]}
              </span>
            </Field>
            <Slider
              variant="steps"
              aria-label="Effort"
              min={0}
              max={efforts.length - 1}
              value={effortIndex}
              onValueChange={(index) => {
                const effort = efforts[index as number]
                if (effort) {
                  onChange({ effort })
                }
              }}
            />
          </Field>
          <Separator />
        </>
      )}
      <Field orientation="horizontal">
        <FieldLabel htmlFor={fastId}>
          <HugeiconsIcon
            icon={DashboardSpeed01Icon}
            strokeWidth={2}
            className="text-muted-foreground size-4"
          />
          Fast mode
        </FieldLabel>
        <Switch
          id={fastId}
          size="sm"
          checked={options.fast}
          onCheckedChange={(fast) => onChange({ fast })}
        />
      </Field>
      {via && (
        <>
          <Separator />
          <div className="flex flex-col gap-2 text-sm">
            <InfoRow label="Provider">
              <span className="truncate" data-mask>
                {getProviderName(via)}
              </span>
            </InfoRow>
            <InfoRow
              label={
                <Tooltip>
                  <TooltipTrigger render={<span />}>
                    Use only this provider
                  </TooltipTrigger>
                  <TooltipContent side="left">
                    In this chat, never fall back to another provider
                  </TooltipContent>
                </Tooltip>
              }
            >
              <Switch
                aria-label="Use only this provider"
                size="sm"
                checked={isPinned}
                onCheckedChange={(pinned) => onPin(via, pinned)}
              />
            </InfoRow>
            {agent &&
              shownLimits.map(([key, limit]) => (
                <InfoRow key={key} label={LIMIT_LABELS[key]}>
                  <span
                    className="flex items-center gap-2 tabular-nums"
                    data-mask
                  >
                    <Progress
                      aria-label={LIMIT_LABELS[key]}
                      value={left(limit) * 100}
                      className="w-10"
                    />
                    {Math.round(left(limit) * 100)}% left
                  </span>
                </InfoRow>
              ))}
            {agent && nextReset && (
              <InfoRow label="Resets">
                <Tooltip>
                  <TooltipTrigger render={<span className="tabular-nums" />}>
                    {format(nextReset, isToday(nextReset) ? 'HH:mm' : 'MMM d')}
                  </TooltipTrigger>
                  <TooltipContent side="left" data-mask>
                    {`${format(nextReset, 'MMM d, HH:mm')}, as of ${agent.name}’s last answer`}
                  </TooltipContent>
                </Tooltip>
              </InfoRow>
            )}
          </div>
        </>
      )}
      {!agent && price && (
        <>
          <Separator />
          <div className="flex flex-col gap-2 text-sm">
            {Object.entries({
              Input: price.input,
              Output: price.output,
              'Cache read': price.cacheRead,
            }).map(
              ([label, rate]) =>
                rate !== null && (
                  <InfoRow key={label} label={`${label} per 1M`}>
                    <span className="tabular-nums">{formatRate(rate)}</span>
                  </InfoRow>
                )
            )}
          </div>
        </>
      )}
    </div>
  )
}

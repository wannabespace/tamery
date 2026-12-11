import { DashboardSpeed01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatEffort } from '@tamery/ai/models'
import type { ListChatModels } from '@tamery/api-contract/chat/list-chat-models'
import { Field, FieldLabel } from '@tamery/ui/components/field'
import { Separator } from '@tamery/ui/components/separator'
import { Slider } from '@tamery/ui/components/slider'
import { Switch } from '@tamery/ui/components/switch'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { useQuery } from '@tanstack/react-query'
import type { Rpc } from 'effect/rpc'
import type { RefObject } from 'react'
import { useId } from 'react'

import { LimitMeter } from '~/core/settings/limit-meter'
import { readAgentLimits } from '~/core/settings/provider-limit'
import type { AiProvider } from '~/core/user/ai-providers'

import { agentLimitsQuery } from '../agent/agents'
import { InfoRow } from '../info-row'
import type { ChatModelOptions } from '../stores'
import { ProviderSelect } from './provider-select'

export const EFFORT_LABELS: Record<ChatEffort, string> = {
  high: 'High',
  low: 'Low',
  max: 'Max',
  medium: 'Medium',
  xhigh: 'Extra high',
}

export const CONTROLS =
  'input[type="range"], [role="switch"], [role="combobox"]'

const formatRate = new Intl.NumberFormat('en-US', {
  currency: 'USD',
  maximumFractionDigits: 4,
  minimumFractionDigits: 2,
  style: 'currency',
  trailingZeroDisplay: 'stripIfInteger',
}).format

export const ModelOptions = ({
  automatic,
  choices,
  efforts,
  options,
  pinned,
  price,
  onChange,
  onLeave,
  onPin,
  ref,
}: {
  automatic: AiProvider | undefined
  choices: AiProvider[]
  efforts: readonly ChatEffort[]
  options: Required<ChatModelOptions>
  pinned: AiProvider | undefined
  price: Rpc.Success<typeof ListChatModels>['models'][number]['price']
  onChange: (option: ChatModelOptions) => void
  onLeave: () => void
  onPin: (provider: AiProvider | null) => void
  ref: RefObject<HTMLDivElement | null>
}) => {
  const fastId = useId()
  const via = pinned ?? automatic
  const effortIndex = efforts.indexOf(options.effort)
  const agent = via?.kind === 'agent' ? via : null
  const { data: limits = [] } = useQuery({
    ...agentLimitsQuery(agent?.agentId ?? null),
    select: readAgentLimits,
  })

  const move = (step: 1 | -1) => {
    const controls = [
      ...(ref.current?.querySelectorAll<HTMLElement>(CONTROLS) ?? []),
    ]
    const to = controls.findIndex((control) => control.matches(':focus')) + step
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
                const effort = typeof index === 'number' && efforts[index]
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
      {(choices.length > 0 || (agent && limits.length > 0)) && (
        <>
          <Separator />
          <div className="flex flex-col gap-3 text-sm">
            {choices.length > 0 && (
              <InfoRow label="Provider">
                <ProviderSelect
                  automatic={automatic}
                  choices={choices}
                  pinned={pinned}
                  onPin={onPin}
                />
              </InfoRow>
            )}
            {agent &&
              limits.map((limit) => (
                <LimitMeter key={limit.label} limit={limit} />
              ))}
          </div>
        </>
      )}
      {!agent && price && (
        <>
          <Separator />
          <div className="flex flex-col gap-1 text-sm">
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

import type { AnyFormApi } from '@tanstack/react-form'
import { useHotkey } from '@tanstack/react-hotkeys'
import type { ComponentProps } from 'react'
import { useRef } from 'react'

const focusInvalidField = (element: HTMLFormElement, form: AnyFormApi) => {
  const invalid = Object.keys(form.state.fieldMeta).find(
    (name) => !form.state.fieldMeta[name]?.isValid
  )

  if (invalid) {
    element.querySelector<HTMLElement>(`#${CSS.escape(invalid)}`)?.focus()
  }
}

export const Form = ({
  form,
  ...props
}: Omit<ComponentProps<'form'>, 'className' | 'onSubmit' | 'ref'> & {
  form: AnyFormApi
}) => {
  const ref = useRef<HTMLFormElement>(null)

  // WARN(sync): The app's `submit` shortcut (apps/app/src/core/keyboard/shortcuts.ts) documents this key.
  useHotkey(
    'Mod+Enter',
    () => ref.current?.querySelector<HTMLElement>('[type=submit]')?.click(),
    { requireReset: true, target: ref }
  )

  return (
    <form
      noValidate
      {...props}
      ref={ref}
      className="contents"
      onSubmit={async (event) => {
        event.preventDefault()
        const element = event.currentTarget

        await form.handleSubmit()
        focusInvalidField(element, form)
      }}
    />
  )
}

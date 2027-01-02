import { useId } from 'react'
import { useWizard } from './template-wizard'
import {
  CLASSES_MAX,
  CSS_MAX_BYTES,
  SCRIPT_MAX_BYTES,
} from '../server/templates/definition'

export const field =
  'text-ink w-full rounded-xl border border-current bg-white px-4 py-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-link'

const encoder = new TextEncoder()

/** UTF-8 size of a value, the same measure the server limit uses. */
export function byteSize(value: string): number {
  return encoder.encode(value).length
}

/** Byte counter such as "1.5 KB / 20 KB", and whether it is over the limit. */
export function byteCounter(
  value: string,
  maxBytes: number,
): { text: string; over: boolean } {
  const bytes = byteSize(value)
  const kb = Math.round((bytes / 1024) * 10) / 10
  return {
    text: `${kb} KB / ${maxBytes / 1024} KB`,
    over: bytes > maxBytes,
  }
}

export function CodeField({
  label,
  value,
  max,
  error,
  readOnly,
  onChange,
}: {
  label: string
  value: string
  max: number
  error: string | undefined
  readOnly: boolean
  onChange: (v: string) => void
}) {
  const id = useId()
  const counter = byteCounter(value, max)
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-input`} className="font-bold">
        {label}
      </label>
      <textarea
        id={`${id}-input`}
        rows={10}
        spellCheck={false}
        className={`${field} font-mono text-sm`}
        value={value}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-count${error ? ` ${id}-error` : ''}`}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-count`} className="text-sm">
        {counter.text}
        {counter.over ? (
          <span role="status" className="ml-2 font-bold">
            Over the {max / 1024} KB limit
          </span>
        ) : null}
      </p>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm font-bold">
          {error}
        </p>
      ) : null}
    </div>
  )
}

/** Wrapper step: classes, CSS and script shared by the whole page. */
export function TemplateWrapperStep() {
  const { state, readOnly, updateDraft } = useWizard()
  const id = useId()
  const { definition } = state.draft
  const { wrapper } = definition
  const set = (patch: Partial<typeof wrapper>) =>
    updateDraft({
      definition: { ...definition, wrapper: { ...wrapper, ...patch } },
    })
  const classesError = state.errors['wrapper.classes']
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-2xl font-bold">Wrapper</h1>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-classes`} className="font-bold">
          Classes
        </label>
        <input
          id={`${id}-classes`}
          type="text"
          className={field}
          value={wrapper.classes}
          readOnly={readOnly}
          aria-invalid={classesError ? true : undefined}
          aria-describedby={`${id}-classes-hint${classesError ? ` ${id}-classes-error` : ''}`}
          onChange={(e) => set({ classes: e.target.value })}
        />
        <p id={`${id}-classes-hint`} className="text-sm">
          Separate classes with a space. Letters, digits and - _ : / [ ] . # %
          only. {wrapper.classes.length} / {CLASSES_MAX}
        </p>
        {classesError ? (
          <p
            id={`${id}-classes-error`}
            role="alert"
            className="text-sm font-bold"
          >
            {classesError}
          </p>
        ) : null}
      </div>
      <CodeField
        label="CSS"
        value={wrapper.css}
        max={CSS_MAX_BYTES}
        error={state.errors['wrapper.css']}
        readOnly={readOnly}
        onChange={(css) => set({ css })}
      />
      <CodeField
        label="Script"
        value={wrapper.script}
        max={SCRIPT_MAX_BYTES}
        error={state.errors['wrapper.script']}
        readOnly={readOnly}
        onChange={(script) => set({ script })}
      />
    </div>
  )
}

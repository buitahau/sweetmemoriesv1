import { useId } from 'react'
import { CLASSES_MAX } from '../server/templates/definition'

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
  describedBy,
  onChange,
}: {
  label: string
  value: string
  max: number
  error: string | undefined
  readOnly: boolean
  /** Id of an extra element that describes the field, such as a hint. */
  describedBy?: string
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
        aria-describedby={`${id}-count${error ? ` ${id}-error` : ''}${describedBy ? ` ${describedBy}` : ''}`}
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

/** Classes input with its hint (live counter) and error, shared by the Wrapper and Block steps. */
export function ClassesField({
  value,
  error,
  readOnly,
  onChange,
}: {
  value: string
  error: string | undefined
  readOnly: boolean
  onChange: (v: string) => void
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-classes`} className="font-bold">
        Classes
      </label>
      <input
        id={`${id}-classes`}
        type="text"
        className={field}
        value={value}
        readOnly={readOnly}
        aria-invalid={error ? true : undefined}
        aria-describedby={`${id}-classes-hint${error ? ` ${id}-classes-error` : ''}`}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-classes-hint`} className="text-sm">
        Separate classes with a space. Letters, digits and - _ : / [ ] . # %
        only. {value.length} / {CLASSES_MAX}
      </p>
      {error ? (
        <p
          id={`${id}-classes-error`}
          role="alert"
          className="text-sm font-bold"
        >
          {error}
        </p>
      ) : null}
    </div>
  )
}

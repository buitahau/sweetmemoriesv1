import { useId } from 'react'
import { useWizard } from './template-wizard'
import { DESCRIPTION_MAX, NAME_MAX } from '../server/templates/definition'

const field =
  'text-ink w-full rounded-xl border border-current bg-white px-4 py-2 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-link'

/** Counter text such as "5 / 80". */
export function counterText(value: string, max: number): string {
  return `${value.length} / ${max}`
}

/** Details step: Template name (required) and description, with live counters. */
export function TemplateDetailsStep() {
  const { state, readOnly, updateDraft } = useWizard()
  const id = useId()
  const { name, description } = state.draft
  const nameError = state.errors.name
  const descError = state.errors.description
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-2xl font-bold">Details</h1>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-name`} className="font-bold">
          Name
        </label>
        <input
          id={`${id}-name`}
          type="text"
          className={field}
          value={name}
          readOnly={readOnly}
          required
          aria-invalid={nameError ? true : undefined}
          aria-describedby={`${id}-name-count${nameError ? ` ${id}-name-error` : ''}`}
          onChange={(e) => updateDraft({ name: e.target.value })}
        />
        <p id={`${id}-name-count`} className="text-sm">
          {counterText(name, NAME_MAX)}
        </p>
        {nameError ? (
          <p id={`${id}-name-error`} role="alert" className="text-sm font-bold">
            {nameError}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-desc`} className="font-bold">
          Description
        </label>
        <textarea
          id={`${id}-desc`}
          rows={4}
          className={field}
          value={description}
          readOnly={readOnly}
          aria-invalid={descError ? true : undefined}
          aria-describedby={`${id}-desc-count${descError ? ` ${id}-desc-error` : ''}`}
          onChange={(e) => updateDraft({ description: e.target.value })}
        />
        <p id={`${id}-desc-count`} className="text-sm">
          {counterText(description, DESCRIPTION_MAX)}
        </p>
        {descError ? (
          <p id={`${id}-desc-error`} role="alert" className="text-sm font-bold">
            {descError}
          </p>
        ) : null}
      </div>
    </div>
  )
}

import { useId } from 'react'
import { useWizard } from './template-wizard'
import { CodeField, field } from './template-fields'
import {
  FIELD_LABEL_MAX,
  FIELD_TYPES,
  MARKUP_MAX_BYTES,
} from '../server/templates/definition'
import type { FieldType, TemplateField } from '../server/templates/definition'
import { markupHints } from '../lib/markup-hint'

const TYPE_LABELS: Record<FieldType, string> = {
  text: 'Text',
  longText: 'Long text',
  photo: 'Photo',
}

/** Fields list and markup editor of a `custom` Block. Not rendered for built-in Blocks. */
export function TemplateCustomBlockEditor({
  index,
  fields,
  markup,
  onChange,
}: {
  index: number
  fields: TemplateField[]
  markup: string
  onChange: (patch: { fields?: TemplateField[]; markup?: string }) => void
}) {
  const { state, readOnly, clearErrors } = useWizard()
  const id = useId()
  const err = (key: string) => state.errors[`blocks.${index}.${key}`]
  const setField = (i: number, patch: Partial<TemplateField>) =>
    onChange({
      fields: fields.map((f, j) => (j === i ? { ...f, ...patch } : f)),
    })
  const hints = markupHints(fields)
  const fieldsError = err('fields')
  return (
    <div className="flex flex-col gap-5" data-custom-block-editor>
      <fieldset className="flex flex-col gap-3">
        <legend className="font-bold">Fields</legend>
        {fields.length === 0 ? <p className="text-sm">No fields yet.</p> : null}
        {fields.map((f, i) => {
          const n = i + 1
          const nameError = err(`fields.${i}.name`)
          const labelError = err(`fields.${i}.label`)
          const typeError = err(`fields.${i}.type`)
          const entryError = err(`fields.${i}`)
          return (
            <div
              key={i}
              role="group"
              aria-label={`Field ${n}`}
              className="flex flex-col gap-2 rounded-xl border border-current p-3"
            >
              <label htmlFor={`${id}-${i}-name`} className="font-bold">
                {`Field ${n} name`}
              </label>
              <input
                id={`${id}-${i}-name`}
                type="text"
                className={`${field} font-mono`}
                value={f.name}
                readOnly={readOnly}
                aria-invalid={nameError ? true : undefined}
                aria-describedby={
                  nameError ? `${id}-${i}-name-error` : undefined
                }
                onChange={(e) => setField(i, { name: e.target.value })}
              />
              {nameError ? (
                <p
                  id={`${id}-${i}-name-error`}
                  role="alert"
                  className="text-sm font-bold"
                >
                  {nameError}
                </p>
              ) : null}
              <label htmlFor={`${id}-${i}-label`} className="font-bold">
                {`Field ${n} label`}
              </label>
              <input
                id={`${id}-${i}-label`}
                type="text"
                className={field}
                value={f.label}
                readOnly={readOnly}
                aria-invalid={labelError ? true : undefined}
                aria-describedby={`${id}-${i}-label-count${labelError ? ` ${id}-${i}-label-error` : ''}`}
                onChange={(e) => setField(i, { label: e.target.value })}
              />
              <p id={`${id}-${i}-label-count`} className="text-sm">
                {f.label.length} / {FIELD_LABEL_MAX}
              </p>
              {labelError ? (
                <p
                  id={`${id}-${i}-label-error`}
                  role="alert"
                  className="text-sm font-bold"
                >
                  {labelError}
                </p>
              ) : null}
              <label htmlFor={`${id}-${i}-type`} className="font-bold">
                {`Field ${n} type`}
              </label>
              <select
                id={`${id}-${i}-type`}
                className={field}
                value={f.type}
                disabled={readOnly}
                aria-invalid={typeError ? true : undefined}
                aria-describedby={
                  typeError ? `${id}-${i}-type-error` : undefined
                }
                onChange={(e) =>
                  setField(i, { type: e.target.value as FieldType })
                }
              >
                {FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
              {typeError ? (
                <p
                  id={`${id}-${i}-type-error`}
                  role="alert"
                  className="text-sm font-bold"
                >
                  {typeError}
                </p>
              ) : null}
              {entryError ? (
                <p role="alert" className="text-sm font-bold">
                  {entryError}
                </p>
              ) : null}
              {readOnly ? null : (
                <button
                  type="button"
                  className="self-start underline"
                  onClick={() => {
                    // Errors are keyed by row number, so they are stale once a row goes.
                    clearErrors(`blocks.${index}.fields`)
                    onChange({ fields: fields.filter((_, j) => j !== i) })
                  }}
                >
                  {`Remove field ${n}`}
                </button>
              )}
            </div>
          )
        })}
        {fieldsError ? (
          <p role="alert" className="text-sm font-bold">
            {fieldsError}
          </p>
        ) : null}
        {readOnly ? null : (
          <button
            type="button"
            className="self-start underline"
            onClick={() =>
              onChange({
                fields: [...fields, { name: '', label: '', type: 'text' }],
              })
            }
          >
            Add field
          </button>
        )}
      </fieldset>
      <CodeField
        label="Markup"
        value={markup}
        max={MARKUP_MAX_BYTES}
        error={err('markup')}
        readOnly={readOnly}
        describedBy={`${id}-markup-hint`}
        onChange={(m) => onChange({ markup: m })}
      />
      <div id={`${id}-markup-hint`} data-markup-hint className="text-sm">
        <p className="font-bold">Placeholders you can use</p>
        {hints.length === 0 ? (
          <p>Add a named field to get its placeholder.</p>
        ) : (
          <ul className="list-disc pl-5">
            {hints.map((h) => (
              <li key={h.placeholder}>
                <code>{h.placeholder}</code>: {h.where}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

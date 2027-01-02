import { useId } from 'react'
import { useWizard } from './template-wizard'
import { ClassesField, CodeField, field } from './template-fields'
import {
  BLOCK_NAME_MAX,
  CSS_MAX_BYTES,
  SCRIPT_MAX_BYTES,
} from '../server/templates/definition'
import { TemplateCustomBlockEditor } from './template-custom-block-editor'
import { BLOCK_TYPE_LABELS } from '../lib/wizard-steps'

/** Block step: name, classes, CSS and script of the one Block named by `blockId`. */
export function TemplateBlockStep({ blockId }: { blockId: string }) {
  const { state, readOnly, updateDraft } = useWizard()
  const id = useId()
  const { definition } = state.draft
  const index = definition.blocks.findIndex((b) => b.id === blockId)
  const block = definition.blocks[index] as
    (typeof definition.blocks)[number] | undefined
  if (!block) return null
  const set = (patch: Partial<typeof block>) =>
    updateDraft({
      definition: {
        ...definition,
        blocks: definition.blocks.map((b) =>
          b.id === blockId ? { ...b, ...patch } : b,
        ),
      },
    })
  const err = (key: string) => state.errors[`blocks.${index}.${key}`]
  const nameError = err('name')
  return (
    <div className="flex flex-col gap-5" data-block-editor={blockId}>
      <h1 className="font-display text-2xl font-bold">
        Block {index + 1} · {BLOCK_TYPE_LABELS[block.type]}
      </h1>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-name`} className="font-bold">
          Name
        </label>
        <input
          id={`${id}-name`}
          type="text"
          className={field}
          value={block.name}
          readOnly={readOnly}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={`${id}-name-hint${nameError ? ` ${id}-name-error` : ''}`}
          onChange={(e) => set({ name: e.target.value })}
        />
        <p id={`${id}-name-hint`} className="text-sm">
          {block.name.length} / {BLOCK_NAME_MAX}
        </p>
        {nameError ? (
          <p id={`${id}-name-error`} role="alert" className="text-sm font-bold">
            {nameError}
          </p>
        ) : null}
      </div>
      <ClassesField
        value={block.classes}
        error={err('classes')}
        readOnly={readOnly}
        onChange={(classes) => set({ classes })}
      />
      <CodeField
        label="CSS"
        value={block.css}
        max={CSS_MAX_BYTES}
        error={err('css')}
        readOnly={readOnly}
        onChange={(css) => set({ css })}
      />
      <CodeField
        label="Script"
        value={block.script}
        max={SCRIPT_MAX_BYTES}
        error={err('script')}
        readOnly={readOnly}
        onChange={(script) => set({ script })}
      />
      {block.type === 'custom' ? (
        <TemplateCustomBlockEditor
          index={index}
          fields={block.fields ?? []}
          markup={block.markup ?? ''}
          onChange={set}
        />
      ) : null}
    </div>
  )
}

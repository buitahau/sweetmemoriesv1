import { useId } from 'react'
import { useWizard } from './template-wizard'
import { CodeField, field } from './template-wrapper-step'
import {
  BLOCK_NAME_MAX,
  CLASSES_MAX,
  CSS_MAX_BYTES,
  SCRIPT_MAX_BYTES,
} from '../server/templates/definition'
import type { BlockType } from '../server/templates/definition'

export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  text: 'Text',
  timeline: 'Timeline',
  gallery: 'Gallery',
  carousel: 'Carousel',
  photoGrid: '3×3 Photo Grid',
  custom: 'Custom',
}

/** Block step: name, classes, CSS and script of the one Block named by `blockId`. */
export function TemplateBlockStep({ blockId }: { blockId: string }) {
  const { state, readOnly, updateDraft } = useWizard()
  const id = useId()
  const { definition } = state.draft
  const index = definition.blocks.findIndex((b) => b.id === blockId)
  const block = definition.blocks[index] as
    | (typeof definition.blocks)[number]
    | undefined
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
  const classesError = err('classes')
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
          maxLength={BLOCK_NAME_MAX}
          readOnly={readOnly}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? `${id}-name-error` : undefined}
          onChange={(e) => set({ name: e.target.value })}
        />
        {nameError ? (
          <p id={`${id}-name-error`} role="alert" className="text-sm font-bold">
            {nameError}
          </p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${id}-classes`} className="font-bold">
          Classes
        </label>
        <input
          id={`${id}-classes`}
          type="text"
          className={field}
          value={block.classes}
          readOnly={readOnly}
          aria-invalid={classesError ? true : undefined}
          aria-describedby={`${id}-classes-hint${classesError ? ` ${id}-classes-error` : ''}`}
          onChange={(e) => set({ classes: e.target.value })}
        />
        <p id={`${id}-classes-hint`} className="text-sm">
          Separate classes with a space. Letters, digits and - _ : / [ ] . # %
          only. {block.classes.length} / {CLASSES_MAX}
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
    </div>
  )
}

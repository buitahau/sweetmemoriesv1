import { useWizard } from './template-wizard'
import { ClassesField, CodeField } from './template-fields'
import { CSS_MAX_BYTES, SCRIPT_MAX_BYTES } from '../server/templates/definition'

/** Wrapper step: classes, CSS and script shared by the whole page. */
export function TemplateWrapperStep() {
  const { state, readOnly, updateDraft } = useWizard()
  const { definition } = state.draft
  const { wrapper } = definition
  const set = (patch: Partial<typeof wrapper>) =>
    updateDraft({
      definition: { ...definition, wrapper: { ...wrapper, ...patch } },
    })
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display text-2xl font-bold">Wrapper</h1>
      <ClassesField
        value={wrapper.classes}
        error={state.errors['wrapper.classes']}
        readOnly={readOnly}
        onChange={(classes) => set({ classes })}
      />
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

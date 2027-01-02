# 05 Add Block picker

**Status:** in progress (manual check deferred until the picker is wired into the wizard, template-wizard task 07)
**Side:** front-end
**Size:** S
**Dependencies:** 02, 03, Q-tb-mockups
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** pending Q-tb-mockups (`docs/ui/default-blocks/`)

## Checklist

- [x] Dialog listing the 5 built-ins, Hero and Custom (blank), each with a description (native `<dialog>`, as `LeaveDialog`; no shadcn/Radix dependency in the repo yet)

## Verification

- [x] Vitest: all 7 options listed; each returns the right preset with a fresh UUID
- [x] Vitest: accessible names are the labels only (`aria-labelledby`), descriptions via `aria-describedby`; Escape calls `onClose`
- [ ] Manual: keyboard and screen-reader pass deferred (needs a real browser and screen reader; not possible in this environment). Do it when task 07 wires the picker into the wizard.

## Follow-ups

- Not wired into the wizard yet: the picker (`AddBlockPicker`) and `createBlockFromOption` exist, but nothing opens it. Wiring belongs to [template-wizard task 07](../template-wizard/07-add-remove-reorder-blocks.md): "Add Block" opens the picker, saves immediately and opens the new step.
- Manual keyboard and screen-reader check (see Verification).

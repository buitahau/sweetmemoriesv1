# 05 Add Block picker

**Status:** todo
**Side:** front-end
**Size:** S
**Dependencies:** 02, 03, Q-tb-mockups
**Feature spec:** [default-blocks](../../features/default-blocks.md)
**Mockup:** pending Q-tb-mockups (`docs/ui/default-blocks/`)

## Checklist

- [x] Dialog listing the 5 built-ins, Hero and Custom (blank), each with a description (native `<dialog>`, as `LeaveDialog`; no shadcn/Radix dependency in the repo yet)

## Verification

- [x] Vitest: all 7 options listed; each returns the right preset with a fresh UUID
- [ ] Manual: keyboard and screen-reader labels

## Follow-ups

- Not wired into the wizard yet: the picker (`AddBlockPicker`) and `createBlockFromOption` exist, but nothing opens it. Wiring needs a decision on saving before navigating to a new Block (the `$blockId` loader 404s on Blocks not yet saved).
- Manual keyboard and screen-reader check still to do.

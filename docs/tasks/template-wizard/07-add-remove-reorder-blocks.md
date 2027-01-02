# 07 Add, remove and reorder Blocks

**Status:** done
**Side:** front-end
**Size:** S
**Dependencies:** 06, [default-blocks 05](../default-blocks/05-add-block-picker.md)
**Feature spec:** [template-wizard](../../features/template-wizard.md)
**Mockup:** pending Q-tb-mockups

## Checklist

- [x] "Add Block" opens the picker, saves immediately and opens the new step
- [x] Remove with confirmation, saved immediately
- [x] Move up and down, saved immediately
- [x] Add disabled at 20 Blocks
- [x] The "Add your first Block" step when there are none
- [x] Conflict handling as in 03

## Verification

- [x] Vitest: each action calls save once with the new order and positions
- [x] Vitest: cancelling a removal makes no call; disabled at 20; the empty-Template step with Next disabled and no Submit; the URL keeps the Block id after a reorder

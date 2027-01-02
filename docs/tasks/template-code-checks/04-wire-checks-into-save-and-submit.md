# 04 Wire checks into save and submit

**Status:** done
**Side:** backend
**Size:** S
**Dependencies:** 01, 02, 03, [template-wizard 02](../template-wizard/02-save-draft-server-function-with-revision-concurrency.md)
**Feature spec:** [template-code-checks](../../features/template-code-checks.md)
**Mockup:** none

## Checklist

- [x] Save runs all checks, writes `compiledCss` and `check_result`, and keeps the draft despite errors per Q-tb-save-with-errors (otherwise it rejects)
- [x] Export `checkDefinition` for submit

## Verification

- [x] Unit tests: a bad script stores the error (or rejects, per the answer); a fix clears it; `compiledCss` persisted; the client value is ignored

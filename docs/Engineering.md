# Engineering notes · 0.1.0-dev

## Decisions

Build a separate application. The original project informs workflows only. Target Tauri with React/TypeScript and local SQLite, macOS first. The host has Python 3.9 and SQLite available. Node, Rust and Cargo were absent on PATH during this checkpoint. core.py is an executable specification for storage and arithmetic. It is not a proposed Python dependency for the shipped desktop app. Port the tested cases to the native command layer before integration.

Keep UI queries separate from write commands. Give every tenant, property, lease, payment and allocation a stable ID independent of machine paths. Use integer fen, local ISO dates for business actions, UTC timestamps for changes. One user action has one durable request ID reused on retry. Wrap all splits in one database transaction. A conversion allocates existing money and does not add a cash event. Receipts and refunds are the only cash events in the current limited model.

## Current schema and boundaries

- tenancy holds a unit and tenant reference and inclusive dates. V1 schema guards overlapping inserts. Unit and tenant tables, effective cancellation, edits and status rules are pending. No direct updates from the UI.
- bill reserves the core receivable fields. Date generation, payment matching and adjustments are pending. Replace the one-due-date constraint with stable installment IDs before allowing edited schedules with coincident dates.
- movement and allocation cover the first lease-linked scenarios. The cash view groups signed amounts by transaction. Opening balances, conversions and deposit deductions stay outside cash flow. The first test uses an already-known lease ID for November money. Add a separate booking entity and support linking it at signing without rewriting the receipt. Handle cancellation, split transfers and reversals before real use.
- Extend with property, owner label, contact, agent, pet counts per tenancy, charge schedule, applied payments, expense categories and attachment metadata. Keep consent-sensitive documents outside Git. Use relative file references and validate a manifest before restore.
- Before syncing between devices add portfolio scoping, persistent revision markers, stable allocation and event ordering, deletion markers and versioned migrations. Do not depend on SQLite rowid for portable same-day ordering. Sync is outside V0.1.

## Interaction guidelines

Use UNIT Desk as a layout study. Dense tables, aligned currency, labeled buttons and persistent navigation. Preserve list state while viewing details. Support keyboard and pointer. Show remaining amounts and last action before irreversible changes. Keep financial motion brief and honor reduced motion. No decorative imagery. The included prototypes contain simulated dates and reset on reload.

## Milestones

1. Current checkpoint. Freeze requirements and verify high-risk calculation examples with isolated SQLite databases.
2. First working Mac workflow. Empty database → property → tenant → booking → lease → schedule → receipt → close and reopen. Replace the sample dataset. Verify T01, T03 and T05 through the UI.
3. Complete operational workflows. Adjustments, concessions, receipts, settlement, expenses, filtering and alerts. Verify T02, T04, T06 and T07.
4. Complete local backup, restore, Excel, settings and migration safeguards. Verify T08 and T09. Test the offline Mac package on a clean profile. Document T10 and remaining Windows validation.
5. Tag v0.1.0 after Mac acceptance. Package and verify Windows separately, including cross-platform backup restore. Do not mark either system tested based on the other.

The 10 unit tests do not count as the 10 end-to-end acceptance scenarios. Keep the latter open until independently exercised.

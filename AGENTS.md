# UNIT contributor instructions

Applies to this entire directory. Read [PROJECT_HANDOFF.md](PROJECT_HANDOFF.md) and [the V1 guide](docs/UNIT-1.3.0-Guide.md) before making changes. The baseline is UNIT 1.3.0, 2026-12-17. Use the user's current instructions to scope work.

## Before editing

- Work from the directory containing this file, desktop/, src/, tests/ and build-mac.sh. Check Git status and repository root if available. This handoff folder was a working copy without .git. Preserve unrelated edits. Do not initialize, overwrite or publish a repository by default.
- Read the live implementation and relevant regression tests. The top of README.md and CHANGELOG.md describe V1. Earlier engineering notes describe experiments. Do not implement the obsolete Tauri/React/SQLite plan.
- Keep changes narrow. A maintenance task should preserve layout, navigation, data relationships and transaction semantics. Discuss significant workflow, security or storage changes with the owner before implementation. Do not add dependencies or migrate frameworks for convenience.
- Use synthetic data in isolated temporary directories. Never open, migrate, rewrite, upload or delete the owner's ledger or credentials during development. Keep private names, IDs, attachments, exports, local paths and screenshots out of fixtures, logs and releases.

## Product guardrails

- Personal, offline, Simplified Chinese rental workstation for one operator and roughly 50 properties. Favor direct actions, fast scanning and predictable behavior over enterprise features. No telemetry, remote assets or implicit sync.
- Respect the C40-inspired design in desktop/visual.css. Preserve visible actions, keyboard access, readable contrast and reduced motion. Avoid duplicate entry points, decorative cards, verbose instructions and unsolicited restyling. See the handoff for the detailed conventions.
- Contracts own terms and lifecycle. 收支管理 owns money actions, amounts due and recorded cash. Shortcuts should open the existing flow with context. Keep one authoritative implementation per operation.
- Do not use Computer Use for routine visual checks unless the owner specifically requests it or the task is a visual overhaul. Automated regression tests remain appropriate. Never test with real tenant information.

## Engineering invariants

- Edit src/*.ts for the Ledger namespace. Regenerate desktop/ledger.js with TypeScript 5.8.3 using `tsc -p tsconfig.json`. Include generated output with its source. Do not hand-patch it or edit build/ artifacts. Preserve classic script order and browser.py packaging.
- Follow desktop/rules.js for replay, allocation, settlement and financial validation. Validate proposed histories before persistence. Keep historical events readable and replay deterministic. Do not directly mutate derived balances to fix the UI. Preserve stable IDs, reference checks, reversals, dated corrections and historical compatibility.
- Use integer fen, local calendar dates and existing rounding helpers. Keep displayed contract numbers separate from internal IDs. A deposit conversion is not another receipt. Preserve cash versus accrued amounts, sign, dates, allocation order and commission milestones across all views and exports.
- Treat imported data, records, filenames and command parameters as untrusted. Escape for the output context, prefer textContent, keep CSP and the command allowlist. No eval, inline event handlers, arbitrary bridge calls or unrestricted file paths. Keep native and browser validation aligned.
- Never log secrets or store passwords in preferences. Preserve authenticated encryption, fresh nonces, scope binding, chain checks, exclusive publication and password fallback. Fail closed on invalid records, forks or failed authentication. Never auto-repair by truncating history. Keep recoverable source copies during upgrades. Do not weaken validation to make a fixture pass.
- Persistent format changes require versioned compatibility, verified restore to a new folder, rollback instructions and old-format fixtures. Test missing or damaged attachments separately from ledger corruption. A snapshot is disposable. Preserve the authoritative log.

## Verification and release

1. Add targeted regression cases for changed behavior. Exercise failure paths as well as success. For accounting changes compare the detail, cash rows, summary and exported tables. For migrations compare balances, references and attachments before and after reopening.
2. Run `bash tests/check.sh` on Apple Silicon with the prerequisites in the handoff. This builds and signs locally and may regenerate tracked JS. Check output for skipped TypeScript and optional DOM coverage. On other platforms run supported subsets and report gaps.
3. Use the additional stress, migration and opt-in Keychain tests from the handoff when relevant. Do not claim a real Mac session test based on mocks. Never treat a build or static CSS test as visual acceptance.
4. Inspect the final diff and generated files. Report what changed, tests run, limitations and any migration steps. For documentation-only tasks avoid rebuilding the app.
5. Release only when requested. Update version references, CHANGELOG.md, README and the guide together. Build in a clean staging tree. Exclude build caches, private files and unrelated artifacts from source packages. Keep internal dev iterations private. Ask before public pushes, tags or releases unless explicitly authorized.

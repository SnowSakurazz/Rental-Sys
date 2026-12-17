# UNIT V1.3.0 · 2026-12-17

Read [the V1.3 guide](docs/UNIT-1.3.0-Guide.md). Package UNIT-1.3.0 using the recipe below. Keep prototypes separate until approved. desktop/utilities.js handles agreements, meter logs, expenses and the optional checkout calculation. Rules and replay live in desktop/rules.js. A utility event stores either contract rules or a reading snapshot. A depart event releases the property while keeping pendingClose. A close event fixes the balance. Only actual payments belong in cash flows. Legacy charges and allocations remain replayable. Preserve the vault format and use a pre-upgrade backup for rollback. Run tests/lifecycle.mjs with the DOM harness in addition to the vault tests. Previous handoffs follow.

# UNIT V1.2.0 · 2026-12-17

Read [the current guide](docs/UNIT-1.2.0-Guide.md). Keep experimental previews small and independent. The finance ledger now lives in desktop/cashflow.js. The default is current month, latest dates first, no grouping. Use cashRows for component identity and totals for integer-fen aggregates. Never treat a component selection as authorization for partial reversal. The comparison and forecast views remain in desktop/features.js with contextual finance links. See desktop/io.js for shared Excel tables and CSV output. Keep V1.0 vault identifiers unchanged. Use UNIT-1.2.0 when following the packaging recipe. Earlier sections are historical.

# UNIT V1.1.0 · 2026-12-17

Use [the current guide](docs/UNIT-1.1.0-Guide.md) and CHANGELOG.md. Preview future interface experiments in small standalone demos before integrating approved changes. Use MiSans VF for headings and figures, WenYuan Rounded SC VF for body text and labels. Keep the two report views in desktop/features.js. Property comparison lives in the grouped detail table. Excel exports contain five or six sheets for cash analysis and two for forecasts. Preserve the V1.0 storage format and backup prefix. For packaging below use UNIT-1.1.0 and the current guide. The following historical notes document the V1.0 baseline.

# UNIT project handoff · V1.0.0

Baseline dated 2026-12-17. Open this folder directly in Codex and read [AGENTS.md](AGENTS.md) first. The working source is the directory containing this document, build-mac.sh, desktop/, src/ and tests/. The 66 files in UNIT-1.0.0-Source.zip matched the local source byte for byte before handoff. These two handoff documents are additional files. The existing ZIP does not include them.

The delivery workspace has no Git metadata at this root. The historical public repository is https://github.com/SnowSakurazz/Rental-Sys . Remote parity was not established. Before moving into a clone, compare branches and files, preserve local work and review a clean diff. Do not assume a remote tag contains these sources. The existing outputs folder is two levels above this root. build/ contains generated and sometimes stale experiments.

## Product and scope

UNIT is a private, local-first rental desk for a single landlord managing up to roughly 50 whole units, including family-owned properties, seasonal apartments, shops and garages. Typical visits are brief. The owner records a payment, checks overall rent, resolves a due item or looks up a contract. Priorities are trustworthy balances, privacy, low friction and a visually distinctive Chinese interface. Keep the footprint small. The working language in the app is Simplified Chinese. The owner is comfortable discussing implementation in English or Chinese.

The supported delivery target is Apple Silicon, macOS 13+. Secure HTML is a browser compatibility test including Windows. Demo HTML resets fictional data on refresh. Other generated HTML files are internal fixtures. There is no hosted account service. The owner handles notifications outside UNIT. Avoid adding push reminders, physical handover checklists, enterprise analytics or staff workflows without a new decision.

## Which sources to trust

Read [the V1 guide](docs/UNIT-1.0.0-Guide.md), [CHANGELOG](CHANGELOG.md), the V1 section of [README](README.md), current code and tests together. The lower README sections, docs/Engineering.md, docs/Handoff.md, earlier guides, lab/ and legacy/spec/ describe earlier work. The Python/SQLite spec and proposed React/Tauri architecture do not run the V1 app. Do not copy old storage assumptions or old Touch ID instructions forward.

| Area | Start here | Responsibility |
|---|---|---|
| Mac shell | desktop/main.swift | AppKit/WebKit host, local content and restricted native bridge |
| Mac persistence | desktop/LocalStore.swift | Keychain session handling, exclusive writes, local version checks |
| Shared typed code | src/keys.ts, src/ledger.ts, src/commands.ts | Key derivation and unwrap, state loading/replay and recent IDs, constrained command parsing |
| Generated script | desktop/ledger.js | Classic Ledger namespace compiled from all three TS files |
| Domain | desktop/rules.js | Dates, bills, allocation, commission, settlement, replay, cash rows and validation |
| UI entry | desktop/index.html, app.js, controls.js | Shell, CSP, base layout, navigation, forms, delegated commands and quick actions |
| Views | desktop/flow.js, features.js, desk.js | Tasks and inline details, lease actions, reports, history, previews and related tools |
| Styling | desktop/visual.css, motion.js | Cascade overrides, gestures and transitions. Check base rules in index.html too |
| Data and output | desktop/io.js | Commit path, health checks, import/export, attachments and Excel generation |
| Vault | desktop/vault.js, security.js | Authenticated blocks, restore, attachments, session lifecycle, verified rewrite and maintenance |
| Distribution | browser.py, build-mac.sh, desktop/Info.plist, tools/ | HTML variants, Swift compilation, app resources, version, icon and signing |
| Historical compatibility | legacy/ | SQLite helpers, browser adapters and historical spec. Check build/test references before removal |

Paths abbreviated in combined rows are relative to the first file's directory. index.html loads classic scripts in order. Many functions share mutable state including db and events. There is no module bundler resolving dependencies. Check both the native resource list and browser.py when adding or renaming scripts. TS strict checking only covers src/. There is no general type guarantee over the hand-built JS views.

### Follow a transaction

1. Trace the triggering form or data command through controls.js and the command registry. The parser accepts a restricted grammar. Imported text must never become executable commands.
2. Follow the action into form validation and the commit path in io.js. Inspect rules.js replay against the full proposed history. Ledger.State.load parses rows and derives db through replay. Historical edits and voids can change later outcomes.
3. For secure storage inspect vAppend in vault.js and the selected I/O adapter. Attachments may be written separately. The chain is checked across publishing. Local persistence and queued backup completion are distinct events.
4. Verify the resulting detail, tasks, cashRows, totals and export. When debugging mismatches start with the same as-of date, scope and original event IDs. Correct the underlying rule once.

## Business rules to preserve

- **Identity and relationships.** Properties and tenants have independent histories. Use stable internal IDs for joins. A lease number such as HT-00001 is a human reference. Preserve links to agents, reservations, payments and files when editing, renewing, archiving or correcting. Check linkedHome, linkedPerson and replay before changing removal rules.
- **Profiles.** Property types include 住宅、商铺、车库. Support owner and city filtering. A tenant can be a person or business. Keep name entry light. Foreign ID and pet details are conditional, remarks remain available. Keep sensitive fields masked where supported.
- **Terms.** Start and end are inclusive. Use termEnd and month for clamped month ends. A one-year lease starting December 15 ends December 14 the next year. plan supports cycles 0, 1, 3, 6 and 12 months with whole-term and monthly pricing rules. Preserve first-period concessions, seasonal terms, due dates and opening amounts. Test leap years and overlapping terms.
- **Money.** Parse RMB into integer fen with fen(). Store date-only business values as YYYY-MM-DD. Keep audit time separate and display local 24-hour time. Distinguish expected, received, due, overdue and earned rent. allocate applies rent to bills in order. totals excludes voided entries and undated opening entries. Keep dated opening rent and security deposit distinguishable. Refunds and expenses reduce cash.
- **定金 versus 押金.** A reservation receipt is money already collected. Converting ¥3,000 to part of the security deposit at signing must not create another ¥3,000 inflow. Track contracted deposit, actual holdings, rent and credits separately. Do not conflate an amount due with payment.
- **Agents.** commission handles fixed fees or monthly rent × basis points. Whole-term total pricing requires a fixed fee. Under quarters, payable uses eligible receipt count capped at four, rounds the cumulative fraction in fen, subtracts paid amounts and floors at zero. A ¥1,500 fee earns ¥375 at the first qualifying receipt. Paying it leaves zero currently due. Check legacy and as-of behavior before changing this.
- **Move-out.** Review earned and settlement in rules.js. Earned rent prorates inclusive days per bill. Reconcile rent, credit, utility balances, damage, meter returns and held deposit. A computed refund and its actual disbursement are separate actions. Check both positive and negative settlements.
- **Reporting.** Keep monthly cash, category breakdown, property net flow and future receivables distinct. Charts drill down to matching data. The filtered Excel output contains five tabular sheets. Reconcile those tables to the same filtered cash and schedule records.

## Interaction and design contract

Preserve the existing C40 Cities influence through typography, spacing and deliberate rules. The owner prefers an editorial, predominantly textual layout with strong alignment. Keep the black horizontal header and vertical navigation rules, square corners, generous but efficient rhythm and restrained separators. Use the actual CSS cascade as authority. Base tokens include ink #101113, green #05bf46, cyan #10bde1, yellow #ffda16 and pale detail background #eff4f1. Use green for interaction, yellow for selected highlights and counts, cyan for purposeful report divisions, and warm colors for exceptions. Avoid full saturated detail panels, decorative shadows and unnecessary blue lines.

- Use upright MiSans and existing Chinese fallbacks, heavy display type and tabular digits. Emphasize identifying first-column names, leave dates at regular scale. Align currency right. Do not reintroduce slanted display fonts or bundle font files without approval.
- 总览 is a personal dashboard. Distinguish monthly rent, occupied homes and overdue rent. Graphs and labels must use the same denominator. Keep tasks and calendar directly visible, with colored date underlines. 记账 is the black primary shortcut. Expenses are reached through it. Avoid a duplicate expense shortcut.
- 房源管理 and 租客档案 hold profiles, linked agreements and documents. 租赁合同 handles terms, renewal, schedule and settlement context. 收支管理 handles collection, commission, refunds and cash history. Keep reminders for payment in the collection flow. Existing contextual shortcuts may preselect a property. Expense selection must scale through type filters, search and pagination.
- Rows expand in place via the row or bold plus/minus. Preserve list state. Avoid a redundant detail title or close control in inline panels. Keep dialog dismissal available. Do not let nested buttons toggle the parent row. Align right-side fields, action groups and related contracts to shared edges. Distinguish the group heading from each contract. Make hover borders stable and align arrow icons.
- Use consistently sized, clearly actionable controls. Keep disclosure signs close to their labels. Separate utilities and attachments. Avoid remote oversized ellipsis buttons. Show timelines as aligned columns. Search results stay single-line and navigate to the record. Preserve keyboard focus and reduced motion.

## Persistence, privacy and recovery

### Files and trust boundaries

The installed app and the user-selected data folder are separate. Copying the app alone does not migrate data. New vaults use encrypted .u4 log blocks and separate encrypted .u4a attachment blobs with digest-based names. Earlier formats may embed files. Keep every file in the ledger folder together. A .unit4 backup is a different format. Local session tickets, last-seen version state and caches are machine-specific. Never package these.

- src/keys.ts uses PBKDF2-HMAC-SHA256 with 600,000 iterations and a 16-byte salt. Current headers carry password and recovery envelopes for a 256-bit content key. Legacy password-only vaults have a separate compatibility path. vSeal/vRead use AES-GCM with fresh 12-byte IVs and authenticated additional data prefixed by UNIT4/. Keep scopes and serialized formats compatible.
- The append-only chain detects inconsistent history. Mac uses a local file lock, exclusive publication and a last-seen version witness. A new device cannot detect history it has never seen. A cloud drive provides no cross-machine lock. Never edit two copies concurrently. Stop on divergence and preserve all versions for investigation.
- An encrypted local snapshot every 16 blocks reduces decryption work. Startup still replays the full business history. Attachments load on demand. Run 检查账本与附件 to verify all content. A readable overview alone does not prove attachment health.
- Mac password login normally persists through app quits. A local non-synchronizing Keychain key protects a session ticket scoped to the ledger and location. Keychain failure, signature changes or a different machine may require the password again. Recovery login does not persist. No Touch ID, idle lock or mandatory current-password recheck for maintenance. Anyone using the unlocked Mac account may access the ledger. Use 设置与备份 → 退出登录 or ⌘L before sharing the machine.
- Recovery codes appear once on creation or rebuild. Store offline separately. Use 密钥与维护 → 验证恢复码. If already signed in and missing the code, use 修改口令 / 重新生成恢复码 and retain old credentials for old backups. No server reset exists. Never request secrets in chat.
- Preserve CSP, native bridge restrictions and contextual escaping. Decrypted data exists in process memory. XLSX, PNG, downloaded documents, original uploads and legacy plaintext files can remain readable outside the vault. Deleting a visible record does not guarantee removal from historical events, old copies or backups. Review anonymization separately from erasure.

### Backup and migration runbook

1. Quit the old app after pending backups finish. Retain the old version, original credentials, a complete independent folder copy and a separate backup. Test with a copy. Do not edit the original during verification.
2. Open the encrypted folder using the original password. V0.4.1 vaults can open directly. If 升级旧账本 appears, use a new password of at least 12 characters and an independent new directory. Keep the original and log out. Save the new recovery code separately.
3. For a directory backup, restore the .unit4 manifest with the corresponding .u4a files available in the same backup directory. A small standalone manual .unit4 can contain everything. Restore into an empty folder. Import plaintext .unit through the legacy import flow. For older SQLite use its matching version to export .unit first. Never rename extensions to convert formats.
4. Reopen, compare property and lease counts, cash, held deposits, commission and representative attachments. Run a full audit. Verify recovery and an independent backup restore before relying on the new ledger. Continue writing to one designated copy only.
5. Set a separate backup destination. Automatic jobs queue after save, update encrypted daily manifests and copy needed attachments. Rotation retains seven recent backup days and representative manifests from five recent weeks. Separate blobs may accumulate. Never prune by age alone. Confirm job status before shutdown or migration.

## Building, testing and packaging

Use a fresh disposable source copy on Apple Silicon with macOS 13+, Xcode Command Line Tools, Python 3, Node 20+ and TypeScript 5.8.3. Run from the root. The Mac script copies all matching desktop JS, HTML and CSS. Keep private files and experiments outside that directory. Old resources can persist in incremental build directories.

```sh
tsc -p tsconfig.json
python3 browser.py
bash build-mac.sh
bash tests/check.sh
```

The regression script repeats generation and Mac compilation. It can silently rely on precompiled JS when no compiler is available, so run the explicit compiler step for release verification. Optional DOM checks require build/tools/dom.mjs from linkedom 0.18.12 worker.js. See tests/check.sh for exact coverage. It includes native, forms, reports, replay, vault, session, portability, static visual and signature checks. The browser generator also creates internal test fixtures. Distribute only the intended variants.

Additional acceptance commands, run individually with synthetic data only:

```sh
node tests/longterm.cjs
node tests/attachments.cjs
node tests/upgrade.cjs /absolute/path/to/dev4-source.zip
python3 tests/native1.py --keychain
```

The attachment test needs about 4 GB free. Upgrade testing requires the archived 0.4.1-dev.4 source ZIP. The Keychain test writes an isolated random test item on a Mac with working Keychain access. Default regression uses a simulated session. Never substitute a real save.

### Recreate the delivery set

Use a fresh release directory. The example assumes a clean source tree containing only reviewed files. Check version fields in desktop/Info.plist, HTML titles, guides and changelog first. Review the contents of every included directory, especially samples and tests. Do not zip the entire development workspace.

```sh
set -eu
release=$(mktemp -d)
name=UNIT-1.0.0
mkdir "$release/$name"
rsync -a --exclude='.DS_Store' --exclude='__pycache__' --exclude='*.pyc' \
  .gitignore AGENTS.md PROJECT_HANDOFF.md README.md CHANGELOG.md browser.py \
  build-mac.sh 构建Mac.command tsconfig.json desktop docs lab legacy src tests tools "$release/$name/"
(cd "$release" && zip -qr "$name-Source.zip" "$name")
codesign --verify --strict --deep build/UNIT.app
ditto -c -k --keepParent build/UNIT.app "$release/$name-macOS-arm64.zip"
cp build/UNIT-Secure.html "$release/$name-Secure.html"
cp build/UNIT-Demo.html "$release/$name-Demo.html"
cp docs/UNIT-1.0.0-Guide.md "$release/$name-Guide.md"
(cd "$release" && shasum -a 256 *.zip *.html *.md > "$name-SHA256.txt" && shasum -a 256 -c "$name-SHA256.txt")
echo "$release"
```

Inspect ZIP listings, extract into separate fresh folders, verify the unpacked app signature and rebuild from extracted sources. Move reviewed artifacts from staging to the intended destination. This recipe includes the new handoff documents and produces new hashes. Keep the historical ZIP unchanged. Local ad-hoc signing does not provide Apple notarization. Gatekeeper may block launch. Do not disable system security. Publishing, Developer ID signing and notarization require separate arrangements.

## Version history

| Milestone | What changed |
|---|---|
| V0.1 | Offline rental workflows, business prototypes and early SQLite specification |
| V0.2.x | C40 styling, simplified profiles and leases, inline details, association and import checks through 0.2.9 |
| V0.3.0 dev.1–10 | Personal dashboard, separation of collection from contracts, consolidated finance entry points, contract numbering, charts and table-based Excel |
| V0.4.0 dev.1–2 | Encrypted folders, backups, search, import preview, remembered directory and 24-hour history |
| V0.4.1 dev.1–4 | Recovery and rewrite, detached attachments, CSP, typed core, navigation polish, searchable expenses and removal of Touch ID |
| V1.0.0 | Persistent Mac login and logout, version checks, safer publication, snapshots, lazy attachments and directory backups. Existing business links and visual layout retained |

## Known limits and proposed roadmap

Prior V1 acceptance used synthetic data covering 50 units, 500 contracts, 50,000 transactions, over 1 GB of attachments and a dev.4 migration. These results are historical. The documentation handoff did not repeat those tests. Real Keychain testing was blocked by OSStatus 100001 in the sandbox. Real account restart, abrupt power loss, concurrent device use and independent security review remain unverified.

Priorities below are recommendations pending owner approval.

1. **Before depending on production saves.** Test signed-app quit/reopen, logout and password fallback on the target Mac. Verify an isolated backup restore and loss-of-credential rehearsal. Check upgrade behavior with the intended distribution signature.
2. **Reliability.** Add interrupted-write, low-disk, stale-folder, damaged attachment and backup recovery cases. Measure startup and memory at realistic sizes. Consider incremental replay only with equivalence checks for corrections and cancellations.
3. **Maintainability and privacy.** Move small tested boundaries from mutable global JS into strict TS. Centralize rendering and escaping. Document event versions and maintain legacy migration fixtures. Review plaintext exports, retention and deleted-record expectations with the owner before changing policy.
4. **Distribution and scale.** Consider Developer ID and notarization, then native Windows if needed. Before adding staff or true sync, design separate identities, permission checks, key revocation, audit attribution and conflict resolution. Reassess persistent login for shared computers. Do not treat a shared folder as a multi-user database.

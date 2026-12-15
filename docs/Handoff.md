# UNIT handoff · 2026-12-15
Read this first. Keep replies and tool output short. Update at milestones.
- Internal v0.2.9 checks ledger links and keeps the v0.2.8 UI. See CHANGELOG.md. No v0.3 scope agreed. No GitHub push or public release.
- Source is this UNIT directory. Rebuild from source. Use isolated fixtures only. Keep legacy adjustments and rent increases on amendments.
- One landlord, 2 to 20+ homes, seasonal and commercial. Simplified Chinese, CNY integer fen. Keep dashboard simple, direct editing, full-page forms, no extra analytics. Lease PDFs, optional agents and installment commissions, separate rent and deposits, booking transfers never add cash.
- v0.2.0 includes v0.1.1 fixes and shortcuts. See README. Test Cmd/Ctrl K recent records and actions, collection filters, opening date correction, repeat expense. No schema bump. Mac SQLite in ~/Library/Application Support/UNIT-Dev/unit-review.sqlite shares v0.1.1 data. Export .unit before upgrading. Standalone HTML uses browser storage. Separate demo resets. Manual transfer only. Local data unencrypted.
- desktop/ contains Swift shell, JS rules and UI. Build python3 browser.py and bash build-mac.sh. bash tests/check.sh with Node 20+, Python and Swift on Mac. Repeat isolated Mac UI walkthrough for v0.2.9. Local UI launch unavailable during packaging. Verify real cross-device restore and Windows manually before public release. Apple Silicon Mac 13+, ad hoc signed. Never run tests on user data.

- v0.2.6 uses local upright MiSans VF and fallbacks. No embedded font in dev builds. Deliver Demo only for UI reviews. Inline detail rows reuse the inspector. Test with fixture data only.

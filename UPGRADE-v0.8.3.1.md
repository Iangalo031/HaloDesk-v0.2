# HaloDesk v0.8.3.1 — copy-over upgrade fix

The v0.8.3 archive omitted retired files. Copying it over an older repository leaves those files behind, where TypeScript still checks their removed imports. This release includes empty replacement modules at the old paths, and a replacement regression test at the retired test path. It does not restore the old chatbot logic or add missing legacy exports.

Copy ALL contents of the HaloDesk-v0.8.3.1 folder into the existing project root (the folder containing package.json), choosing Replace for existing files. Commit and push the changed files. Include the three lib/preview-*.ts replacement modules and tests/integration/preview-shopping.test.ts. Do not place the entire version folder inside the repository.

No environment-variable change, database migration or AI model change is needed. No deployment was performed by the assistant. This fixes the build upgrade, not the pending real-model quality evaluation described in RELIABILITY-v0.8.3.md.

Validation reproduces extracting v0.8.2, then copying v0.8.3 on top without deletion, then applying these replacements. Build and tests run against that overlaid tree.

Result: production build passed; 40 Node checks and 130 integration/unit checks passed on the overlaid tree.

# Verification — HaloDesk 0.9.19

## Automated validation

- `npm test`: 40 Node/security tests and 398 integration tests across 25 Vitest files passed, 438 total and zero failures.
- The 15 showcase tests cover scroll-driven progression, reversal of reviewed knowledge states, single-panel mounting, deterministic dolly/scan state, native seek controls, keyboard chapters, local-only sample cadence, reduced-motion and short-screen fallbacks, completion/restart, requestAnimationFrame coalescing/cleanup, instant position scrubbing, hidden-tab suspension, safe progress geometry, portable entry links and approved hero/story fixtures.
- `npm run build`: Next.js 16.4.3 production compilation, TypeScript and all 18 prerendered pages passed. The final build includes the corrected short-screen manual layout.
- The self-contained export has one embedded brain image and inline application CSS/JS. Its compiled script passes `node --check`.

## Browser validation

Checked the real full landing, the focused component and the exported HTML in the cloud browser. The full landing's stage pins correctly with native scroll; the original hero and story remain present. Source sync, staff conversation and reviewed improvement have distinct visuals and only one feature panel at a time. The same scroll position determines the brain pose, source scan and knowledge state in either direction; there is no timed autoplay.

The normal mobile stage was inspected in a 390 × 844 viewport. It retains a compact brain header, visible chapter controls, narration and step buttons without horizontal document overflow. A 320 × 640 viewport uses the non-pinned step view; Begin and Next were exercised in the browser. An observed overlap between the manual introduction action and its slider was corrected and rechecked.

The original 1659 × 948 brain decodes in the standalone export. The final HTML is 598,831 bytes and embeds that image once; its initial markup and client render share the same data URL. There are no external script or stylesheet dependencies, and no new application image fetch is triggered by scroll movement. The regular HTML preview uses illustrative local examples and does not call the business or AI APIs.

## Scope and delivery

All existing `app/`, `lib/`, `db/`, `public/` and `components/owner/` files were compared byte-for-byte with the saved 0.9.18 project and remain unchanged (180 files in those paths). The main landing component, original hero stylesheet and original hero motion script are also byte-identical. The approved high-definition brain is reused unchanged. The old timed marketing sequence helper is removed and replaced with native-scroll geometry and a reversible timeline.

There is no new dependency, migration, environment setting, backend route or model change. No live deployment was performed. The source ZIP and standalone HTML are the deliverables; browser screenshots are internal QA only.

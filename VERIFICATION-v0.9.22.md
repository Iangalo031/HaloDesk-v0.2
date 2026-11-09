# Verification — HaloDesk 0.9.22

## Automated

- `npm test`: 40 Node/security tests and 409 integration tests across 26 Vitest files passed: 449 total, zero failures.
- Six new controller tests exercise smooth wheel/anchor configuration, native touch and nested controls, synchronized direct chapter jumps, reduced-motion changes, dialog/visibility suspension, reverse section entrances and cleanup/fallback behavior.
- Existing showcase tests retain autonomous five-second scenes, skip/replay, chapter boundaries, hidden-stage suspension, keyboard navigation and stable knowledge-area highlights. Approved hero, story and hero stylesheet fixtures pass unchanged.
- `npm run build`: Next.js 16.4.3 production compile, TypeScript and prerendering passed.
- Portable HTML compiled JavaScript passes `node --check`. Images, CSS and both interaction scripts are embedded; no external script or stylesheet is required to render it.

## Browser

The full landing source and exact exported HTML were opened in the cloud browser. The smooth controller was active. Brain navigation moved to the correct chapter; reverse scrolling selected the preceding chapter; scene buttons synchronized the scroll destination while keeping autonomous playback. The selected scene had its corresponding timed camera animation and brain light.

Story entry after skipping the brain had the perspective entrance active. The portable preview decoded its embedded brain at 1659 × 948 and its original story artwork at 1448 pixels wide. Its local scripted chat opened and closed successfully. Background scroll stopped while the dialog was open and resumed after closing.

At the 390 × 844 mobile layout, Data Sync showed the compact brain, selected source-knowledge light, readable diagram, narration and scene buttons. Document width and scroll width matched (373 CSS pixels inside the framed viewport), with no horizontal overflow. This was a responsive browser check, not a physical mobile-device performance measurement. Native-touch and reduced-motion behavior are configured and covered by controller tests; a real touch device was not used.

## Integrity and scope

Compared with the saved 0.9.21 source ZIP, all 180 existing files in app/, lib/, db/, public/ and components/owner/ are byte-identical. Original hero/story inner markup and hero styling remain unchanged. The approved brain raster and original marketing motion scripts are unchanged. The main landing React component now mounts smooth scrolling and section wrappers.

The source ZIP contains no dependencies, build output or local environment secrets. Its archive CRC and extracted-file byte comparison are verified before delivery. The single HTML is approximately 1.07 MB and now shows the entire landing, replacing the earlier brain-only preview.

This is source and preview delivery. No production deployment, real OAuth sign-in, paid AI call, migration or live business-data change was made. No frame-rate or backend performance benchmark is claimed.

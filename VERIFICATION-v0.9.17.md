# HaloDesk 0.9.17 verification

Prepared 9 November 2026 from the saved 0.9.16 source. This is a landing-design update. No production deployment, database mutation, live AI call or provider sign-in was performed.

## Automated checks

| Check | Result |
| --- | --- |
| Node/security tests | 40 passed |
| Vitest integration/component tests | 393 passed across 25 files |
| Total | **433 passed, 0 failed** |
| Production build | Passed compilation, TypeScript, page generation and route generation |
| Standalone review export | Built successfully; image, CSS, JS and brain-only initial markup embedded |

The ten showcase tests cover:

- Initial brain-only markup, followed by the first feature after the introduction.
- A complete finite tour with all three features, three exit handoffs and never more than one mounted panel. Completion and replay are checked.
- Progressive staff reply, owner review and adopted-answer states; verified information precedes the improved reply.
- Local-only sample cadence selection and pause behavior, including selection persistence between chapters.
- Keyboard feature selection, automatic playback cancellation, offscreen/hidden pause and observer/timer cleanup.
- Pausing during a handoff, which settles on a readable next scene rather than leaving a hidden panel.
- Reduced-motion behavior, manual exploration and portable links.
- The accepted hero HTML, hero stylesheet digest and original story fixtures, with one website input and closed initial overlays.

The final full test run and production build were run after the sequence, controls placement and handoff-pause fix were complete. No additional dependency was installed.

## Preservation boundary

The complete file comparison against the saved 0.9.16 archive limits modified source to the Business Brain showcase/style, its local sequence helper, the focused preview wrapper, tests, package-version metadata and release notes. No source file was removed.

All **182 existing files** under `app/`, `lib/`, `db/`, `public/` and the owner-component paths are byte-identical to 0.9.16. `HaloDeskLanding.tsx`, `halodesk-landing.css`, `brain-paths.ts`, `brain-circuit.ts` and `marketing-motion.ts` also remain unchanged. This retains the accepted hero and story, API behavior, owner workspace, model configuration, OAuth flows, catalog/photo behavior and sync worker.

## Cloud browser observations

The temporary local preview used actual components, styles, original artwork and existing landing scripts. Its preview API responses are local sample errors; no website analysis was submitted.

Observed:

- Brain-only introduction in the focused preview and exact standalone export.
- A large original neural brain beside one feature panel on desktop, with a chapter rail, source-reading graphic and changing review/result content.
- A finite tour reaching the completed brain view with all detail panels removed.
- Manual feature selection, Next step and Next feature in the exact downloadable HTML. Staff reply, owner review and adopted-answer states appeared in order. The improvement example progressed through a verified detail, review/publication and a future reply.
- Actual landing navigation to Business Brain, with the original hero and story still present.
- A 390px mobile landing frame using the compact active-scene brain header and one readable example; the feature selectors stay above the changing content.
- A 320px focused preview frame, including the Continuous improvement panel. No horizontal overflow: the 390px and 320px frames measured equal client/scroll widths of 373px and 303px respectively after scrollbar space. The 1348px desktop export also measured equal client/scroll widths.
- The 430,785-byte standalone HTML uses its embedded original WebP, initial markup, CSS and JS. No external script or stylesheet is required. The page can be downloaded and opened in a browser; its HaloDesk links point to the existing website.

No application error was observed in the standalone preview console. Normal viewport screenshots and DOM/state observations were used for visual checks; no browser screenshot is included as a deliverable.

## Limits

The visuals demonstrate the current workflow with illustrative data. They do not add automatic chat-history training, autonomous unanswered-question discovery, live inventory or a new AI model. Real customer accuracy, hosted sync, OAuth and production performance require their own operational checks and were not exercised by this design QA.

No new variable, migration or dependency is required for this update. Earlier database prerequisites remain as documented in README.

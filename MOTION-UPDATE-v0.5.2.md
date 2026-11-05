# HaloDesk v0.5.2 — approved animation restored

The v0.5.1 outline-copy effect did not match your approved HTML, and its neuron routes were guessed incorrectly. This update replaces both. Use this full project rather than mixing files from the old patch.

## What changed

- The tech-grid intro uses the uploaded **HaloDesk-v12.6-APPROVED-Complete-Design(1).html** pixel assembly, scan, seeded particles, keyframes, counts, stagger, easing, mobile timing, replay, and below-fold reveal. The original eight hero targets animate in their original order. No outline clones or invented wire boxes remain.
- The Next.js motion controller starts through React, waits for a visible tab and fonts (bounded to 450 ms), and cleans up on unmount. It works independently of API keys and website import requests.
- Five brain routes were traced from bright pathways in the original 997 × 463 backdrop. A single light follows each sampled curve toward the upper nodes, with a short trail and local node glow. Routes alternate over a 12-second loop. No replacement brain image or permanent extra mesh is added.
- The SVG and the source background share the same element, contain sizing, center alignment, mask, float, and responsive transforms. Reduced-motion mode leaves the original static artwork.
- All backend routes, libraries, SQL/database files, and original artwork are unchanged from v0.5.1. No database migration is needed for this visual correction.

## See the motion immediately

Double-click **MOTION-PREVIEW-v0.5.2.html** in this folder. It is self-contained and uses the approved HTML animation plus the corrected neuron layer. Use **Replay intro** at the bottom left. It is a visual preview: real URL extraction is disabled here with a clear explanation; the labeled example demo remains available. Run the Next.js app for real website/file analysis and reviewed chatbot knowledge.

## Run the complete Next.js project on Windows

1. Stop the previous HaloDesk terminal using **Ctrl+C**.
2. Extract this ZIP into a new folder. Keep your existing `.env.local` private and copy it into the extracted project if you want the configured backend. Do not overwrite your database or run a production migration for this patch.
3. Double-click **START-HALODESK.cmd**. It installs locked dependencies if they are missing, then starts this folder on port 3000. Node.js 22.16 or newer is required.
4. After the terminal shows **Ready**, open `http://localhost:3000` and press **Ctrl+F5**. The terminal should say **halodesk-ai@0.5.2**.
5. Click **Replay intro**. The title should assemble from pixels with a scan, followed by the rest of the staggered interface. The brain light should travel along an existing white line rather than drawing a separate mesh.

The launcher uses a fixed port. If port 3000 is occupied, it reports the conflict rather than silently starting a second version on 3001. Close the old server and run it again. It does not stop other processes for you.

Command-line alternative:

```powershell
npm ci
npm run dev -- --port 3000
```

## Manual frontend merge

Copy all five runtime files together, then restart the development server:

- `components/marketing/HaloDeskLanding.tsx`
- `components/marketing/halodesk-landing.css`
- `components/marketing/marketing-motion.ts`
- `components/marketing/brain-circuit.ts`
- `components/marketing/brain-paths.ts`

The old `public/halodesk-marketing/motion.js` is legacy standalone code and is not loaded by the Next.js homepage. Do not add it as a second animation controller.

## Validation

- **79 tests pass**: 40 existing security/source checks and 39 integration/behavior checks.
- Pixel positions, counts, stagger, and target order are compared against the original approved script running in a separate DOM. Motion CSS is compared against the approved keyframes and rules.
- Interpolated neuron positions are checked against an independent grayscale crop of the source image, including pathway contrast. The calibration is bound to the source artwork SHA-256.
- Hidden-tab startup, unmount/remount cleanup, replay, below-fold reveal, reduced motion, and unique real input IDs are covered.
- TypeScript and the Next.js production build pass.
- The actual production-generated homepage, its emitted CSS, and its real hydration bundles were served in a local static QA host. Desktop replay showed eight pixel fields, 35 headline particles, the 0.48-second headline delay, and the approved 0.94-second animation. A 390-pixel iframe exercises the actual mobile media queries; its content width is 375 pixels after the scrollbar, without horizontal overflow. API endpoints are not provided by that static QA host, so this browser pass validates the frontend, not live external AI providers or production services.

No deployment, production-data change, or billing activation occurred.

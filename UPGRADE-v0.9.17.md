# HaloDesk 0.9.17 — Business Brain, one scene at a time

The Business Brain keeps the original hero's neural artwork, but now presents its capabilities as a paced walkthrough. Three full panels no longer appear together.

## The sequence

1. **Brain introduction.** Only the large original neural brain and its caption appear. The feature controls are hidden during the opening.
2. **Business Data Sync.** One panel enters. A website color detail changes, the updated source is read, a review appears, and the refreshed fact becomes useful context for a future answer.
3. **Adopt answers from chats.** The sync panel exits first. A customer question appears, followed by a human staff reply, owner review and an adopted answer. Later steps are not displayed before their turn.
4. **Continuous improvement.** The staff-answer panel exits first. A missing size-guide detail is noticed, a verified correction is added and reviewed, and the example shows a better future answer.
5. **Return to the brain.** The final detail panel exits. The brain returns to the center with a short completion message and feature selectors.

The guided tour takes about 37 seconds when uninterrupted. It plays once on first view, stops offscreen or when the page is hidden, and does not restart automatically on return. Visitors can pause/resume, replay, select a feature or use **Next step**, **Next feature** and **Finish walkthrough**. Changing the illustrative sync schedule also pauses the tour.

There is never more than one mounted feature panel, including during exits. A brief handoff separates the scenes. Pausing during a handoff settles on the next readable scene. Feature selectors sit above the changing content, so selecting a chapter does not require scrolling back up to find it.

## Graphics and accessibility

- The approved original neural artwork and calibrated light paths are reused. The hero is untouched.
- Scene entrances/exits, small UI reveals and progress indicators build the explanation in stages. Source-reading motion is separate from the final signal carrying the reviewed result toward the brain.
- Desktop uses a large brain beside one floating demonstration panel. Mobile opens with the large brain, then uses a compact brain header above the selected example to leave room for the content.
- Reduced-motion visitors receive a static introduction with manual controls available; automatic playback is suppressed until requested. Decorative loops follow playback and pause when the tour pauses.
- Feature selectors support arrow keys, Home and End. Manual narration changes are announced politely; the automatic tour does not continuously announce every visual beat.

## What this does not change

All demonstration content is labeled illustrative and runs locally. It never scans a business, changes an owner's schedule, sends a chat message or calls the AI.

Staff-answer learning remains opt-in and applies to new human replies after activation, with owner review by default. This does not import old chat history or treat customer/AI claims as verified facts. Website refreshes remain snapshots. Continuous improvement still uses reviewed source details and saved answers; this release adds no autonomous knowledge-gap detector or model training.

The accepted hero, original story, pricing and the existing chatbot/OAuth/dashboard/catalog behavior are unchanged from 0.9.16. The retired `/design/story` URL still redirects to the landing's Business Brain section.

## Preview and install

Download **HaloDesk-v0.9.17-Sequential-Brain-Preview.html** and open it in a browser. The review file includes its initial content, artwork, styles and scripts, so no server or npm setup is needed. Watch the sequence, then try pause, feature selection and Next step. Its HaloDesk links open the existing site.

For the full project, extract into a clean folder, preserve your own `.env.local` and Netlify settings, and run:

```powershell
npm.cmd ci
npm.cmd test
npm.cmd run build
```

**No new migration, environment variable or dependency is required.** Older installations still need their existing prerequisites through 0.9.14. Deploy to your existing Netlify site when ready; no production deployment or database change was performed while preparing this package.

See [VERIFICATION-v0.9.17.md](VERIFICATION-v0.9.17.md) and [ASSETS-v0.9.17.md](ASSETS-v0.9.17.md).

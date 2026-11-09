# HaloDesk 0.9.20 — Scroll selects scenes, animation plays itself

This corrects the 0.9.19 interaction. Scroll no longer controls every movement or review beat.

## The intended flow

1. The brain is already animated when its artwork is ready and the stage is visible.
2. Scrolling into Business Data Sync immediately skips the brain introduction and starts the complete source → scan → review → knowledge sequence.
3. Without more scrolling, that feature continues playing at its own pace and holds its reviewed result. It does not automatically select another feature.
4. Another scroll can skip an unfinished feature and start the next scene immediately. Returning to an earlier chapter starts that scene again from its beginning.

The same behavior applies to Adopt answers from chats and Continuous improvement. Small scroll changes inside one chapter do not scrub, slow or restart the clip. Native wheel/touch scrolling is retained; there is no wheel interception or locked animation wait. Modest boundary hysteresis avoids repeated resets from trackpad jitter. The finite scroll runway is shorter than 0.9.19.

## Controls and accessibility

The frame slider and per-beat Next controls are removed. Previous scene, Next scene, chapter shortcuts and the four-scene navigation choose whole scenes. Pause/Resume controls autonomous motion; Replay restarts the current animation. Skip/Continue leave the section normally. Hidden or offscreen stages suspend playback. Image readiness gates autoplay so an unloaded brain does not miss its sequence.

Reduced-motion visitors receive static reviewed feature overviews and chapter navigation. Short viewports use a non-pinned layout while retaining normal autoplay for visitors without reduced-motion preferences.

## Upgrade

Use this source in the existing project and run the usual locked install/build. No new environment setting, dependency or database migration is required; no new catalog sync is necessary for this visual release. The standalone HTML preview embeds its artwork, CSS and JS and can be downloaded and opened separately.

The approved brain artwork, original hero/story, owner dashboard, OAuth, scanning, galleries, selected AI model and business-data behavior are unchanged. The feature illustrations use local sample data. They do not publish real knowledge, schedule an actual sync or adopt real answers. Staff-answer adoption remains opt-in with owner review by default; source refreshes are snapshots.

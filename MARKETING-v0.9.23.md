# Marketing decisions — HaloDesk 0.9.23

## Visitor progression

1. Understand the value and enter a website.
2. See a clearly labeled conversation example.
3. Scan the three practical benefits.
4. Explore the Business Brain; open the longer tours if useful.
5. Understand the private preview and review requirement.
6. Read an FAQ answer only when needed, then try the same website-preview action.

The product’s premium lavender/brain identity is retained. The main page no longer requires a pinned four-scene journey before the visitor can reach the offer. Existing website extraction, review, model configuration, owner workspaces, sync, stock alerts and human takeover are unchanged.

The price cards were illustrative and had no checkout. This update does not hide that limitation behind real-looking prices: it states that plans are being finalized and offers the available private preview. No invented customer logos, testimonials, conversion statistics or sales guarantees were added.

## Measurement hooks

The existing marketing interaction script now emits a local document CustomEvent named halodesk:marketing. Its detail contains only a stage string:

- preview_started — a website/file analysis is requested.
- preview_reviewed — the visitor approves the reviewed facts.
- preview_answer_received — a real preview chat reply is returned; can occur more than once per preview.
- preview_save_opened — the visitor opens the save/sign-in choices.

These hooks do not send analytics requests, collect question text or URLs, or store durable counts. Connect an approved analytics collector before treating them as funnel metrics. Authentication completion and publication require separate server-side instrumentation; this release does not claim to measure them.

Keep successful first answers, saved workspaces and published businesses as the meaningful outcomes. A longer animation watch time is not proof of a better sales page.

## Validate with business owners

Ask a few owners who have not seen HaloDesk to describe what it does, find where to try it, test their own website and explain what will happen when they publish. Observe hesitation and incomplete tasks. Treat this as qualitative feedback; conversion uplift needs an actual baseline and enough comparable traffic.

## Assets and performance scope

No new raster image, video, SDK or dependency is added. The four original WebP assets are reused. The optional tour image is lazy loaded, and the full brain walkthrough component is loaded and mounted only when requested. Native touch and reduced-motion support remain. The portable HTML embeds each image once. No frame-rate, loading-speed or conversion improvement percentage is claimed.

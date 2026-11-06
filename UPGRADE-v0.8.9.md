# HaloDesk v0.8.9 · Gallery links and service replies

The preview and live chat keep the readable answer when a model includes a web address or link markup. HaloDesk builds clickable links from the reviewed sources cited by the reply. For service samples, those can include the business's approved gallery or portfolio pages. Product photo cards continue to use their reviewed catalog records.

Service overviews use a short introduction and one offering per line. Simple answers and follow-ups can use a short paragraph. The receptionist can use a relevant emoji or a brief checklist when the tone fits.

## Try it on a Deploy Preview

1. Put this release on a test branch and create a Netlify Deploy Preview.
2. Scan the makeup website and approve the services and gallery pages you want the preview to use.
3. Ask “Hi, anong mga services na inooffer nyo?” and check that the offerings are easy to scan.
4. Follow with “May samples ba kayo? Gusto ko kasi makita.” Open each gallery link and check that it points to the reviewed page.
5. Repeat the gallery question in the customer widget after publishing the reviewed website details through Business Brain.

The regression tests use simulated model replies, including replies that echo the gallery URL or include an unreviewed destination. Verify the exact wording and gallery choices with the configured model on a hosted preview.

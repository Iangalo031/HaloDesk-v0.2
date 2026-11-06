# HaloDesk v0.8.6 — Readable conversations

The chat now renders short paragraphs and actual lists. A cited, reviewed product's name becomes the clickable link inside the answer. The same destination is removed from the separate source list. The preview, live business chat, owner inbox and transcript share the presentation logic.

The AI instructions favor a short paragraph for simple questions and one item per line when comparing products, sizes or prices. They preserve natural language, answer compound questions, group missing details briefly and give useful product pages when the preview cannot show photos. These are general conversation rules, not hardcoded answers to particular customer questions.

## Install

1. Copy the contents of this folder into the HaloDesk repository root that contains `package.json`, preserving your local environment settings.
2. Run `npm ci`, `npm test` and `npm run build`.
3. Push a preview branch and open its Netlify Deploy Preview. See `UPGRADE-v0.8.5.md` for preview environment setup. This release uses the existing v0.8.4 schema and configured AI model. There is no new database migration.

The new formatting applies to new answers. Existing linked transcripts stay readable after polling or reloading. Older source footers remain supported. A fresh scan is required if the current knowledge was imported before v0.8.5 captured product options.

## What linking does and does not mean

Product URLs come from the reviewed catalog, not from guessing a slug. The renderer links an exact product name only when that product's evidence was cited in the same answer part. If the catalog has the same name at two different URLs, it leaves the name as text. It does not prove that an AI statement is factually correct merely because a link is present.

The renderer handles plain paragraphs, flat bullet/numbered lists and server-created HTTP(S) links. It does not execute HTML or turn customer/staff messages into clickable markup. Source links not used inline remain as compact references. Presentation is stored in the existing message content; model history and owner snippets use the readable text.

## Acceptance test on the deployed preview

Scan and review a current business website, then test with the same model and source data as the baseline.

| Customer message | What to verify |
| --- | --- |
| Pahingi ng samples ng Girlie at Eloisa. | Relevant, natural answer. The exact product names link to their reviewed pages. No duplicate list of the same links below. |
| Anong sizes nung dalawa? May pictures ba? | Both references are resolved. Listed sizes are organized per item. Product pages help with photos; no claim of an attached image. |
| May stock ba ng Girlie na M na light yellow ngayon? | No inference of exact variant stock from separate size and color choices. |
| Salamat! AI ka ba? | Brief conversational reply and direct AI disclosure. No forced list or unrelated disclaimers. |
| What payments do you accept? | Only source-supported payment details; no guesses. |

Repeat a product question in a test business's live chat after publishing reviewed knowledge. Reload the page, then open the owner inbox and transcript. The inline name should remain clickable in all three views.

## Validation and limits

Automated tests cover source-to-name mapping, duplicate and ambiguous names, preserved wording, lists, escaping, unsafe link rejection, real preview UI rendering with replayed responses, persisted live chat rendering and database round trips. Production build results are recorded in `evaluation/STATUS.json`.

These tests do not measure actual model quality. The real-model suite now has 20 synthetic scenarios, including readability and natural follow-ups. Run on a configured test machine only when API spending is intended:

```sh
node --env-file=.env.local --import tsx scripts/evaluate-conversations.ts --live --compare --limit=20
```

This can make 40 API calls. Review the actual replies against each rubric and record correctness, completeness, naturalness and helpfulness. Do not infer an improvement percentage from passing transport/UI tests. This release does not add image previews, live stock, or missing website facts. The updated candidate still needs its HTTPS preview URL for cloud-browser and actual-model acceptance testing.

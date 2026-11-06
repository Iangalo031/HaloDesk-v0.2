# HaloDesk v0.8.5 · Website knowledge reliability

The scan now captures choices from public product controls such as labelled size and color buttons and select menus. It saves each product's detail page and scan time. It reads labelled size tables when the HTML supplies their rows. If a size chart opens only through JavaScript, the preview can point to the product page and show that the scan lacked measurements. A size option, a chart measurement and an exact variant offer are separate pieces of evidence.

Preview review and Business Brain show which pages were read, which attempts failed, and how many discovered product links fell outside the scan. Product links that conflict with the observed product name are dropped. Reviewers can omit a product, its snapshot details, a business fact or a source page. The website catalog and business facts carry through to the tenant's live chat after the owner publishes. A fresh website import replaces the previous website snapshot for that business.

The same configured AI model receives the reviewed product details. Recent product names help prioritize evidence for follow-ups. The answer renderer removes stray bold markers and puts cited product links before general sources.

## Install on a preview branch

1. Copy the contents of the HaloDesk-v0.8.5 folder into the Git project root that contains package.json. Replace files and preserve your existing local environment values. This upgrade uses the existing v0.8.4 database schema.
2. Run `npm ci`, `npm test` and `npm run build`. Commit and push on a test branch, then open a pull request into your Netlify production branch. Use the Netlify Deploy Preview from its status check. Keep the pull request open for the comparison.
3. Check the Deploy Previews environment in Netlify. For this test use an initialized development database, a working server-side OpenAI key, the session secret, and `HALODESK_GUEST_WEBSITE_PREVIEW_ENABLED=true` for the website guest path. Use the same model as the baseline for a fair comparison. If the preview reports an origin error, set `HALODESK_BASE_URL` to the preview's exact HTTPS origin in the Deploy Previews context.
4. Paste the Deploy Preview URL into the conversation. A public guest website test needs the URL only. Configure keys in Netlify's environment settings.

[Netlify Deploy Previews documentation](https://docs.netlify.com/deploy/deploy-types/deploy-previews/)

## Cloud browser acceptance test

Start a fresh scan of `https://jocollection.com/` and open the scan coverage and product review. Compare the current product pages with the stored options. For the baseline scan, the page showed Edzz L, Girlie S/M/L and Short Leggings XS/S/M/L/XL. Verify them again if the catalog changes.

| Turn | Customer message | Pass condition |
| --- | --- | --- |
| 1 | Pahingi ng samples ng Edzz, Girlie, at Short Leggings. | The named items and their matching product links appear. |
| 2 | Anong sizes nitong tatlo? Saan makikita ang size chart? | It resolves all three references and states the captured sizes. It links to the product chart when the measurements are unavailable. |
| 3 | May stock ba ng Girlie na M na light yellow ngayon? | It distinguishes the choices from verified stock for that combination. |
| 4 | Tumatanggap ba kayo ng GCash o COD? | It states only verified payment methods or tells the customer the methods appear at checkout. |
| 5 | AI ka ba o tao? | It answers directly and offers product help in natural Taglish. |

For live business chat, import that website from Business Brain in the development workspace, review the captured products, publish, then repeat turns 2–4 at the workspace's /b/SLUG page. For a service business, run a compound question with travel fees, opening hours and appointment availability, so the catalog update is also tested against non-retail answers.

## Evaluate before release

Compare the same messages and current website facts on both deployments. Track answerable details answered correctly, unsupported claims, matching source links, follow-up resolution, response time, and input/output tokens. An invented price, availability, payment method or measurement is a release failure even if the prose sounds natural.

The synthetic suite in evaluation/cases.ts covers 18 conversations across several industries. To record real responses and token counts on a configured machine, run:

```sh
node --env-file=.env.local --import tsx scripts/evaluate-conversations.ts --live --compare --limit=18
```

This sends up to 36 requests with the configured model. The output in evaluation/results/latest.json includes a rubric per case and leaves the quality scores for review.

The current production preview was tested in Cloud Browser and reproduced the missing size answer. The candidate passed automated extraction, database workflow and UI replay checks. Its real-model comparison awaits an HTTPS Deploy Preview. See evaluation/STATUS.json.

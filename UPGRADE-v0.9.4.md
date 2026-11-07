# HaloDesk v0.9.4 · Sync Business Data

## Enable on a development database

1. Apply [db/migrate-v0.9.4.sql](db/migrate-v0.9.4.sql) after the existing HaloDesk migrations. Use a development Neon project or branch first.
2. Set `HALODESK_BUSINESS_SYNC_ENABLED=true` in `.env.local` and start `npm run dev`.
3. Sign in as a business owner. Open **Business Brain → Sync Business Data**.
4. Enter the public website homepage, select a schedule, and save. Click **Sync now**. Local development processes batches while the Business Brain is open and resumes from the saved progress on return.
5. Review the captured pages, product links, photos, and listed options, then confirm **Publish sync**. The live chat can now look up those products. Try asking for a product that appeared on a later collection page and follow up with “Asan? Patingin?”

## Enable on Netlify

Apply the migration to the deployment's Neon database. Set these server-side variables for the target deployment and redeploy.

| Variable | Value |
| --- | --- |
| `HALODESK_BUSINESS_SYNC_ENABLED` | `true` |
| `HALODESK_BASE_URL` | The exact HTTPS origin of this HaloDesk deployment |
| `REMINDER_CRON_SECRET` | The existing internal secret of at least 32 characters |

The **business-sync-schedule** function checks for due work hourly on a published deploy. **business-sync** is the authenticated background worker. **Sync now** queues the same worker immediately. In a Deploy Preview, use **Sync now** to test a manual run. Use a staging database and a staging base URL together when testing another deployment.

## Sources and publication

- **Manual** is the default. The owner can select **Daily**, **Every other day**, **Weekly**, or **Monthly**. The first website publication activates the selected cadence. The dashboard shows the next run in the business timezone.
- Website discovery uses public sitemaps, linked catalog pages and pagination. The worker processes up to **2,200 URLs and 2,000 products per run**. The review reports unavailable pages and scan limits. A partial refresh requires owner approval. Chat uses the last published data until a replacement is published.
- The **Upload a catalog CSV** panel provides a template. Required columns are `name` and `product_url`. Optional columns are `description`, `category`, `sku`, `size`, `color`, `price`, `currency`, `stock`, and `image_url`. Use one row per variant, with the same product page URL for variants of one item. CSV imports support up to 2 MB, 5,000 rows, and 2,000 products. The owner publishes the CSV catalog from review.
- Neon stores the catalog by workspace, with verified image URLs and source timestamps. The worker removes staging pages after review is prepared and retires superseded catalog rows after publication. Chat retrieves a small set of matching product records. Prices and stock describe the last captured snapshot.

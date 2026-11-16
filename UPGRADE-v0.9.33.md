# HaloDesk v0.9.33

1. In the workspace database on Neon, apply [db/migrate-v0.9.33.sql](db/migrate-v0.9.33.sql) after the earlier migrations through v0.9.28. Deploy the v0.9.33 source to Netlify.
2. Open **Business Brain → Website → Sync now**. The same scan prepares the website, photos, and named service drafts. For a new source, review the draft and publish it. A complete refresh of a previously approved source can publish automatically.
3. Open **Booking drafts** under the published website and select **Set up booking** beside a service. The booking form opens with the published details. Confirm the duration, price, and currency where needed, then select **Save bookable service**. Business hours and staff schedules supply available times.

The worker reuses drafts when the relevant service text is unchanged. A changed service page can generate fresh drafts on a scheduled refresh. When service analysis is unavailable, the worker still completes the normal review for the captured website data and photos.

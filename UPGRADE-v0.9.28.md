# HaloDesk v0.9.28

## Deploy on Netlify

1. Open the Neon database and branch used by the Netlify production deploy. Apply `db/migrate-v0.9.27.sql` first if that release's migration is pending.
2. Run `db/migrate-v0.9.28.sql` in the same database before deploying this release.
3. Deploy the v0.9.28 source. Use the existing Meta webhook, Page connection, and Netlify channel functions. The existing signed `messages` webhook receives the booking confirmation buttons. Verify channel schema locally with `npm run diagnose:channels -- --check-db` when needed.

## Test on the connected Page

1. In **Channels**, confirm AI replies are on. Under **Appointment calendar**, follow any setup links. Booking requires a configured bookable service with a duration, verified opening hours and time zone, and active staff whose schedule covers the time requested. Existing range-priced and variable-duration listings may need separate bookable entries configured by the owner.
2. From a customer account, send **boss** for a short greeting, then **do you have samples?**. The reply can show up to three photos from published gallery evidence. It uses captured thumbnails when available. The text includes the reviewed gallery or product link. If no photos were captured, review the source in **Business Brain** and publish a refreshed import with the desired photos.
3. Send **can I schedule for tomorrow?** and choose an active service. HaloDesk checks the calendar using the business time zone. Choose a time and enter the name and phone for the booking. Review the appointment and tap **Confirm booking** within ten minutes, or use its displayed confirmation code. Verify the new record in **Bookings**. If the slot has filled, ask for another time.
4. For a slow reply, open the Netlify logs for **channel-messages** and filter for **HaloDesk Messenger timing**. Entries with the same reference report `queueMs` from webhook receipt, `replyMs` for preparation, `modelMs` and model calls when AI is used, and `sendMs` for Meta delivery. The inbox displays the text and photo delivery statuses separately.

Multiple worker invocations can process different conversations concurrently. Each conversation keeps its message order. Simple greetings and reviewed generic sample requests skip the model. Booking confirmation reserves the selected time atomically after the customer confirms.

# HaloDesk v0.9.27

## Deploy

1. In the Neon SQL Editor, select the database and branch used by the Netlify production deploy. Apply `db/migrate-v0.9.27.sql` after the v0.9.25 migration. The new migration can run again safely and leaves existing knowledge and usage in place until an owner chooses an action.
2. Build and deploy the v0.9.27 source. It uses the existing database, AI, owner session, and Meta channel settings. Existing Messenger deployments use the channel worker fixed in v0.9.26.

## Edit an existing business

From **My businesses**, open **Settings → Business profile** to edit its name, category, or public description. Hours, AI instructions, bookable services, and owner notifications each open in their own dialog. **Account settings** contains sign-in and account actions.

In **Business Brain**, edit or delete individual informational service listings in **Products & services**, or update FAQs in **Saved answers**. Use **Add sources → Remove imported sources** to clear imported pages, catalogs, drafts, and the sync schedule before uploading replacement material. Profile details and saved service and FAQ records are managed from their own sections.

## Use the workspace for a different business

Use **Settings → Workspace → Replace business** and review the confirmation. Enter a new name, category, and optional description. This clears the old AI knowledge, pauses its stock alerts, disables old bookable services and staff, and detaches messaging channels and Live Chat agents. Add current details and reconnect the channels you want to use.

The same workspace ID keeps its plan, trial end date, AI usage counts, and owner access. Existing bookings and chats stay in owner records. Customer website chat and AI context start at the replacement date.

## Send a stock alert

1. Open **Stock alerts → Alert settings** in the workspace and enable chat alerts.
2. In a customer website chat, ask for an alert for an item in the published knowledge, then choose **Notify me in this chat**. In Messenger, reply **Notify me** or **Abisuhan ako** to the offer on the same thread.
3. Once stock is available, confirm the exact variant in **Stock alerts → Send in chat**. HaloDesk posts one alert to the originating website conversation or queues it for its Messenger thread. The owner confirms stock manually.
4. For Messenger, send while the customer’s 24-hour reply window is open. Refresh to see Meta’s acceptance or an error. For website chat, the alert appears when the customer has the chat open or returns on the same device within the saved period. Alerts do not create browser push notifications. Older email requests are historical and need a new opt-in in chat.

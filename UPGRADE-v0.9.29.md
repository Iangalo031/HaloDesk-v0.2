# HaloDesk v0.9.29

1. Deploy the v0.9.29 source on Netlify using the existing v0.9.28 database schema. If the v0.9.28 migration is pending, follow [the v0.9.28 upgrade steps](UPGRADE-v0.9.28.md) first.
2. In your business workspace, open **Business Brain → Website → Sync now**. If the scan opens a draft, review the work samples and publish it. Complete refreshes of a previously approved source can publish automatically.
3. Open **View published work samples** to preview the photos linked to each gallery. To test the chat, ask **Do you have samples?** on the connected Messenger Page from a customer test account. Check for photo cards that link back to the corresponding galleries.

Website sync keeps up to three public photo links per gallery across six gallery pages. The original image files are served by the source website or its CDN. The scanner reads the page HTML to find them. The Business Brain shows work sample coverage and catalog product coverage separately.

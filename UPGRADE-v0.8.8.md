# HaloDesk v0.8.8 · Product photos

HaloDesk can show a photo card for a product discussed in a natural reply. The scan saves a product photo and its source when public product markup identifies the image. The app uses the reviewed product record for both the image and the product link. Preview approval and owner publication include a separate checkbox for each photo.

## Try the update

1. Copy this release into the HaloDesk project root on a test branch. Use your existing environment configuration and database schema. Run `npm ci`, `npm test`, and `npm run build`.
2. Open a Netlify Deploy Preview for that branch. In **Paste your business website**, scan the store again to capture photos. Under **Review products**, open each linked page as needed and verify the photo. Clear **Use this product photo in chat** to keep a product without its image.
3. Approve the reviewed details and try a single product, a comparison, and a follow-up. For live chat, publish the reviewed scan through Business Brain and try the customer widget.

| Try asking | Look for |
| --- | --- |
| “Patingin ng picture ng Girlie.” | One larger catalog photo if the scan found one. The name and card open that product page. |
| “Ano ang bagay sa workout at pang-araw-araw? Patingin ng options.” | A conversational answer with compact product rows when relevant. The first three appear immediately. Longer card lists can expand with **Show more**. |
| “Patingin nung pangalawa.” | The second item from the recent card list, with its own photo or product link. |
| Ask for a product with its photo excluded | A link to the reviewed product page. |

This release supports one general catalog photo per product. Compact rows use a smaller image file when the source provides one. Photo coverage depends on what the scan can read and what the image host lets the browser load. The product link stays usable if its image fails. To refresh the source, rescan and review it again.

The production build and 215 automated checks passed with simulated model responses and controlled website fixtures. A hosted Deploy Preview is needed to verify the actual store's image coverage and evaluate natural replies from the configured model.

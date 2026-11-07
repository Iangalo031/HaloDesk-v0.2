# HaloDesk v0.9.3 · Catalog links and product photos

HaloDesk can pair a product name, destination and photo from the same public catalog card. This works for listings beyond the six detail pages scanned per website and for links whose URL slug differs from the visible name. Reviewed detail pages take precedence when they identify a different item.

On a short viewing follow-up, the chat can show the photo for a single item that the reply names and cites. When the scan contains only the product link, the name opens that page. If the requested photo is unavailable, the reply explains the gap and keeps any verified link.

## Test on Netlify

1. Deploy this release to your test environment using the existing database and configuration.
2. Open [Test mode](UPGRADE-v0.9.2.md) and start a fresh scan of the store. The previous preview contains the older catalog snapshot.
3. Review the extracted product names, photos and links. Ask about a one-piece item, then follow up with “Asan? Patingin?” The photo should open the exact product page when the scanned listing includes both.
4. Try a reviewed product without an image. Its verified name link should still work, and the reply should describe the missing photo.

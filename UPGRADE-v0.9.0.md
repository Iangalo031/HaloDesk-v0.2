# HaloDesk v0.9.0 · Work samples in chat

HaloDesk can answer a service overview and a request for samples in the same turn. It recognizes ordered list markers as formatting. If an amount or other numeric detail lacks support, HaloDesk withholds that statement and keeps the other parts of the answer. It can recover matching service names from the approved catalog.

When a website scan captures gallery images, HaloDesk can show up to three approved samples in a reply. The gallery card opens the source page. Pages with only readable gallery text can still provide a clickable gallery link.

## Try it on a Deploy Preview

1. Deploy the release from a test branch using your existing HaloDesk configuration.
2. Scan the makeup website again. In **Review website pages**, look for images and **Show these gallery photos in chat**. Review the displayed images before approving. Clear the photo checkbox to keep only the reviewed page and link.
3. Ask “Hi anong mga services nyo dito? At pwede bang makita ang mga sample photos?” Check the service list, photo previews, and gallery destination.
4. Ask “Pwede bang ipakita yung photos dito?” to check how the assistant uses the previous turn. For live customers, publish the reviewed import in Business Brain and repeat the test in the customer chat.

Photo capture depends on the images present in the public page markup the scanner receives. The automated checks use public-page fixtures and simulated model responses. Verify the actual site's image capture and model wording on the hosted preview.

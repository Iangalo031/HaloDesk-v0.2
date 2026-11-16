# HaloDesk v0.9.35

1. Run [db/migrate-v0.9.35.sql](db/migrate-v0.9.35.sql) in the HaloDesk Neon SQL Editor after v0.9.34. Deploy the v0.9.35 app and functions to Netlify.
2. In **Business Brain → Website → Set up bookings**, review the group of services with suggested slot lengths. Confirm the business calendar once and enable the group. Review any service with a missing slot length individually. Published services and portfolio photos feed customer replies.
3. In **Live Chat**, the owner or an agent can select **Go available**. An explicit request for a person is offered to an available agent. After accepting, reply from Live Chat. Messenger staff replies go to the originating conversation, and the desk shows delivery status. An owner can open a missed request from the queue.

## Verify the connected Messenger Page

- Ask what services can be booked tomorrow. Choose a service and a time, then verify the calendar result. A free time prompts for contact details. Review and confirm from the same thread, then check the appointment in HaloDesk.
- Ask for a sample photo. Check that a reviewed photo appears in the Messenger conversation. If the provider rejects the image, the text can include its gallery or product page.
- Ask to talk to a real person while a teammate is available. Accept the offer and send a staff reply. Repeat with the team away and check the message explaining that the AI can still help.

Messenger timing logs include queue, reply generation and delivery measurements. Check them on the live deployment if replies are slow. The local integration suite uses signed webhook fixtures, a disposable PostgreSQL database and simulated Meta acknowledgements.

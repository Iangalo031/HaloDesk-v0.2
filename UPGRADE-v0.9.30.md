# HaloDesk v0.9.30

1. Deploy this source using the database schema from v0.9.28. Refer to [the v0.9.28 upgrade steps](UPGRADE-v0.9.28.md) if that migration is pending.
2. In the workspace connected to the Facebook Page, open **Channels → Facebook Messenger → Appointment calendar**. Confirm the opening days and hours with the correct business time zone. Add an active bookable service with a confirmed duration and a staff schedule that overlaps the opening hours. Check the schedule on the day you plan to test.
3. From a customer test account, send **Hi, may samples ba kayo ng services nyo?**. A workspace with published work samples should return a short reply and photo cards. Check **Business Brain → Website → View published work samples** for the gallery photos.
4. Send **Hi, pwede ba akong magpa-book bukas?**. Choose a bookable service, then choose a real calendar time and provide the requested booking details. Review and confirm the booking, then check **Bookings** for the appointment. An incomplete calendar sends the customer to the business's verified inquiry method.

The landing preview uses its reviewed preview draft and its selected receptionist preset. Messenger uses the connected workspace's published Business Brain, business category, and calendar. Both use HaloDesk's grounded reply format. The **channel-messages** function log includes calendar readiness for Messenger model replies as well as timing.

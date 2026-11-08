import type {Metadata} from 'next';
import Link from 'next/link';
import PublicLegalPage from '@/components/PublicLegalPage';
import {PUBLIC_PRIVACY_EMAIL} from '@/lib/public-legal';

export const metadata: Metadata = {
  title: 'Data Deletion | HaloDesk',
  description: 'Request deletion of your HaloDesk account, Facebook/Google connection data, or personal information from a business conversation.',
};

export default function DataDeletion() {
  const requestLink = `mailto:${PUBLIC_PRIVACY_EMAIL}?subject=HaloDesk%20data%20deletion%20request`;
  return <PublicLegalPage page="data-deletion" title="Request data deletion" intro="You can request deletion of your HaloDesk account or personal information by email. You do not need to sign in to read these instructions or send a request.">
    <h2>Send a request</h2>
    <ol>
      <li>Email <a href={requestLink}>{PUBLIC_PRIVACY_EMAIL}</a> with the subject <strong>HaloDesk data deletion request</strong>.</li>
      <li>Tell us what you want deleted: your HaloDesk account, Google/Facebook connection information, a conversation or appointment, an availability alert, or other personal information.</li>
      <li>Include the account email if you have one, the business/workspace name, and enough context to locate the records, such as the sign-in provider, approximate conversation date, or alert item. If Facebook did not supply an email address, you can still contact us from an address where we can reply.</li>
    </ol>
    <p><strong>Do not send passwords, access tokens, one-time codes, or unnecessary identity documents.</strong> We will reply with a suitable way to verify that you are entitled to request deletion of the identified information.</p>

    <h2>What happens next</h2>
    <p>Requests are handled manually. After verification, we will confirm the records involved and the expected completion time, then let you know the outcome. Sending an email does not instantly delete data.</p>
    <p>Depending on your request, this can include account/profile and provider-connection information, saved business access tokens, personal details in conversations or appointments, and availability-alert records. A request about a shared business workspace must be scoped to the information you are entitled to manage; we may need to coordinate with its authorized owner so that unrelated users’ records are not removed.</p>
    <p>If any information must be retained, we will explain what is retained and why. We can also help with an access or correction request through the same address.</p>

    <h2>Disconnecting Facebook or another business channel</h2>
    <p>To stop future business-channel access, disconnect the channel in the HaloDesk owner dashboard. You can also remove HaloDesk from the relevant Apps and websites or Business integrations settings in Facebook. If you no longer have access to the dashboard, include that in your email request.</p>
    <p>Disconnecting removes the affected saved channel token and routing/delivery records. Facebook deauthorization also invalidates affected HaloDesk sessions and removes associated Facebook connections. <strong>These actions do not automatically delete your HaloDesk account, published business knowledge, or retained conversation transcripts.</strong> Request deletion of those records by email.</p>
    <p>For an availability alert, the form or email cancellation link can cancel future notification for that request. Cancellation does not itself delete the stored request.</p>

    <h2>Information held by a business or provider</h2>
    <p>If your request concerns a business you contacted, include its name; you can also contact that business directly about copies of your information it holds outside HaloDesk. Deleting information from HaloDesk does not delete your Facebook or Google account or messages held in those providers’ own services.</p>
    <p>Read our <Link href="/privacy">privacy policy</Link> for the data HaloDesk processes and how it is used.</p>
  </PublicLegalPage>;
}

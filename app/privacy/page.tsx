import type {Metadata} from 'next';
import Link from 'next/link';
import PublicLegalPage from '@/components/PublicLegalPage';
import {PUBLIC_PRIVACY_EMAIL} from '@/lib/public-legal';

export const metadata: Metadata = {
  title: 'Privacy Policy | HaloDesk',
  description: 'How HaloDesk uses account, business, conversation, and connected-channel data, and how to request deletion.',
};

export default function Privacy() {
  return <PublicLegalPage page="privacy" title="Privacy policy" intro="This notice explains how HaloDesk processes information when you use our website, sign in, import business information, or chat with a business using HaloDesk.">
    <h2>Contact and scope</h2>
    <p>For HaloDesk support or privacy requests, email <a href={`mailto:${PUBLIC_PRIVACY_EMAIL}`}>{PUBLIC_PRIVACY_EMAIL}</a>. You can request access to, correction of, or deletion of your information through this address.</p>
    <p>When you contact a business through HaloDesk, that business’s authorized team can access its customer conversations and related booking or availability requests. Include the business or workspace name so we can identify the relevant records and coordinate your request with the appropriate team.</p>

    <h2>Information we process</h2>
    <ul>
      <li><strong>Accounts and sign-in:</strong> account details, provider account identifiers, display names, email addresses when supplied, and sign-in/session records. Passwords created directly in HaloDesk are stored as salted hashes. Google or Facebook sign-in does not give HaloDesk your Google or Facebook password.</li>
      <li><strong>Business information:</strong> business profiles, services, products, prices, policies, contacts, staff details, source links, reviewed knowledge, and synchronization settings supplied or approved by authorized owners.</li>
      <li><strong>Conversations and appointments:</strong> messages, AI or staff replies, session identifiers, timestamps, summaries, and appointment details you provide, such as your name, phone number, and optional email address.</li>
      <li><strong>Website and file imports:</strong> submitted public website content, selected documents or images, extracted information, source excerpts, and draft review decisions.</li>
      <li><strong>Availability alerts.</strong> We save the original chat identifier, requested item or variant, consent time, and delivery status when you request an alert. Older alerts may include the email address originally supplied.</li>
      <li><strong>Quote and support requests:</strong> the description and email or phone number you choose to share, the related conversation, and the status recorded by the business. Its authorized team can use those details to reply to your request.</li>
      <li><strong>Security and operation:</strong> authentication cookies, request metadata, hashed request-source identifiers used for rate limits, and diagnostic or delivery records used to operate and troubleshoot the service.</li>
    </ul>

    <h2>Why we use information</h2>
    <p>We use this information to authenticate users, separate access between business workspaces, import and synchronize authorized business information, answer customer questions, support staff handoff, manage confirmed appointments, and deliver requested availability alerts. We also use operational records to prevent abuse, enforce usage limits, and investigate failures.</p>
    <p>AI replies can contain mistakes. Please avoid entering passwords, payment-card details, or sensitive medical information into chat or business imports.</p>

    <h2>Google, Facebook, and connected business channels</h2>
    <p>Google sign-in requests basic identity information. Facebook sign-in uses your provider identifier and the profile or email information made available by your authorization; an email address may not be supplied. Owners can separately authorize access to business assets and choose which available accounts or Pages to connect.</p>
    <p>Authorized Facebook imports can process Page details and posts to create business-knowledge drafts for owner review. Connected Messenger, Instagram, or WhatsApp channels can process account/Page identifiers, customer-scoped identifiers, message text, timestamps, and delivery status. Channel access tokens are encrypted in the database. Incoming channel attachments are marked for staff review; this channel flow does not fetch their contents or send them to the AI.</p>
    <p>Disconnecting a channel removes its saved access token and routing/delivery records. Revoking the Facebook app’s authorization also invalidates affected HaloDesk sessions and removes associated Facebook connection records. <strong>Disconnecting does not automatically erase the HaloDesk account, published business knowledge, or retained business conversation transcripts.</strong> Follow our <Link href="/data-deletion">data-deletion instructions</Link> to request removal of retained information.</p>

    <h2>AI processing, imports, and previews</h2>
    <p>HaloDesk uses OpenAI to extract business information, generate replies, and summarize conversations. Relevant business knowledge and conversation content are sent with these requests; documents or images you choose to import can also be sent for extraction. AI API requests are configured with <code>store: false</code>. This setting does not promise zero retention by the provider, which may retain data under its own service and abuse-monitoring policies.</p>
    <p>Uploaded binaries are not retained as files by HaloDesk. Extracted text, source links, structured drafts, and preview messages are stored in the database. Preview access expires after one hour. Expired preview records are removed during later imports or when the configured maintenance task runs; expiry is not a guarantee of deletion at that exact minute.</p>
    <p>Business information approved for a workspace, including synchronized website information, is retained separately from temporary previews. A public preview does not publish a chatbot for the scanned business or subscribe customers to that business’s alerts.</p>
    <p>During website synchronization, selected public product photos with unclear color labels may be sent to OpenAI to estimate their visible colors. HaloDesk saves the derived color estimate, source/photo link, and image fingerprint, rather than the downloaded photo file. These estimates do not establish exact shades, selectable variants, or stock. Cached analysis records unused for 90 days are removed when the configured maintenance task runs.</p>

    <h2>Availability alerts</h2>
    <p>You opt in for one alert in the same chat. The business can send it after confirming stock. Website chat can remember the conversation on your device until the request expires, for up to 30 days. Messenger delivery is subject to Meta’s reply window. Use the chat’s cancellation control or the cancellation link from an older alert email. Expiry and cancellation close the request. Contact the business or HaloDesk to request deletion.</p>

    <h2>Who can receive information</h2>
    <p>Authorized business owners and staff can access their workspace information and customer conversations. HaloDesk uses service providers for hosting (Netlify), database storage (Neon/PostgreSQL), AI processing (OpenAI), and configured email delivery. Google and Meta process information when you use their sign-in or connected-channel services. Relevant information is shared with these providers to perform those functions and may be processed in countries other than your own.</p>

    <h2>Cookies and browser storage</h2>
    <p>HaloDesk uses cookies and browser storage to maintain sign-in, protect authorization flows, remember chat or preview sessions, and keep interface preferences. Blocking or clearing this storage can sign you out or make an existing preview unavailable. Google and Meta services used during authorization are subject to their own privacy and cookie policies.</p>

    <h2>Retention and your choices</h2>
    <p>Temporary previews and alerts have the access/expiry periods described above. Account, workspace, published knowledge, appointment, and conversation records remain stored for workspace operation until removed. There is currently no universal automatic purge period for business conversation history.</p>
    <p>You can disconnect business channels, revoke a provider connection, cancel an alert, or request access, correction, or deletion by email. Deletion requests are handled manually after verification; removing provider authorization alone does not delete all retained HaloDesk records. We will explain the scope and expected completion time when handling a request, including how shared workspace records or any required retained records are treated. See <Link href="/data-deletion">how to request deletion</Link>.</p>

    <h2>Changes to this notice</h2>
    <p>We will update this page when our data practices change and revise the date above. For questions about this notice or a data request, contact <a href={`mailto:${PUBLIC_PRIVACY_EMAIL}`}>{PUBLIC_PRIVACY_EMAIL}</a>.</p>
  </PublicLegalPage>;
}

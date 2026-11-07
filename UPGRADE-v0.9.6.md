# HaloDesk v0.9.6 · Landing-page social sign-in

The landing page now shows **Sign in** in the main navigation, plus recognizable **Continue with Google** and **Continue with Facebook** buttons below the website preview. **Start free** and the Free plan button open the owner account flow. The existing website-paste demo, native file import, purple cinematic layout, and pricing remain available.

Google/Facebook buttons submit directly to their existing OAuth start routes. They work independently of the website-preview scripts, including before those scripts finish loading. The dedicated owner login page uses the same provider icons. If an owner is already signed in, the Google button opens their workspace without starting another OAuth exchange.

## No separate registration form

With `HALODESK_PUBLIC_SIGNUP_ENABLED=true`, an eligible first Google/Facebook sign-in creates the HaloDesk owner account through the existing provider flow. The owner then supplies their business details and can connect business channels. Existing accounts still use explicit provider linking when needed; matching email text alone never merges accounts.

Google (including Gmail) and Facebook are the account sign-in options here. Messenger, Instagram and WhatsApp Business are connected from **workspace → Channels** after sign-in.

## Activate

1. Install this source update in the project folder containing `package.json`.
2. If v0.9.5 was not installed yet, follow **UPGRADE-v0.9.5.md** first, including its database migration. **There is no additional v0.9.6 database migration.**
3. Set `HALODESK_PUBLIC_SIGNUP_ENABLED=true` to open enrollment. Enable and configure each desired provider with `HALODESK_GOOGLE_ENABLED`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and/or the existing Facebook variables described in the v0.9.5 guide. Keep `HALODESK_BASE_URL` equal to the deployment's actual origin. Configure each provider's matching callback URI.
4. Redeploy. The static landing page receives only provider-availability booleans; no secret or provider token is passed to the browser. Provider configuration changes require a rebuild/redeploy. A provider without complete configuration stays visible with its logo but is disabled, while Sign in and the existing email-login link remain available.
5. Open the homepage while signed out. Confirm **Sign in**, Google and Facebook icons are visible, and Start free opens the account flow. Click a configured provider, authorize, and confirm the new owner reaches business setup. Test the existing-owner path too. Continue with the live acceptance test in UPGRADE-v0.9.5.md for messaging channels.

Automated checks cover the landing buttons, native OAuth form submission before preview initialization, disabled-provider states, and reuse of an already signed-in Google owner session. Actual provider approval, credentials, and live OAuth/channel delivery still require the deployment acceptance test.

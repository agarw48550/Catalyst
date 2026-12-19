# Gmail send setup (for Ayaan)

Cold-email **Copy** and **Open in Gmail** ship without any Google Cloud work.
**Send via Gmail** is behind `NEXT_PUBLIC_GMAIL_SEND_ENABLED` and stays disabled until OAuth is ready.

`gmail.send` is a **sensitive** Google scope. In testing mode the OAuth client works for up to **100 test users**. Public launch needs Google verification.

## Recommendation

**Prefer extending the existing Clerk Google social connection** with `https://www.googleapis.com/auth/gmail.send` (additional scope on the same Google OAuth client Clerk already uses), instead of a second OAuth app.

| Approach | Pros | Cons |
| --- | --- | --- |
| Clerk Google + `gmail.send` | One consent path students already know; fewer secrets in Vercel | Must confirm Clerk supports additional Google scopes for your plan; still needs Google verification for production |
| Separate Google OAuth app | Full control of consent screen and redirect URIs | Second client to maintain; students connect twice; more env vars |

Do **not** request broader Gmail scopes (`gmail.modify`, `gmail.readonly`, full mail). **Only** `gmail.send`.

## What Ayaan must set up

### 1. Google Cloud project

1. Open [Google Cloud Console](https://console.cloud.google.com/) → select or create the project used for Catalyst sign-in (or Clerk’s linked Google client).
2. Enable **Gmail API**.
3. **OAuth consent screen**
   - User type: External
   - App name / support email / developer contact
   - Scopes: add `https://www.googleapis.com/auth/gmail.send` only
   - Test users: add Ayaan’s Gmail + any Preview testers (≤100 while in Testing)
4. **Credentials → OAuth 2.0 Client** (Web application), or edit the client Clerk already uses.

### 2. Redirect URIs

Add authorized redirect URIs for:

- Clerk’s Google callback (if extending Clerk) — copy exactly from the Clerk Dashboard → **User & Authentication → Social Connections → Google**
- Preview: `https://<preview-host>/api/jobs/gmail/callback` *(only if using a dedicated OAuth app; path can match whatever we wire later)*
- Production: `https://<production-domain>/api/jobs/gmail/callback` *(dedicated app only)*

Also keep Clerk’s existing production + development redirect URIs unchanged.

### 3. Environment variables (do not invent secrets in the repo)

When ready, set on Vercel (Preview + Production):

| Name | Purpose |
| --- | --- |
| `NEXT_PUBLIC_GMAIL_SEND_ENABLED` | `true` only after OAuth works for test users |
| `GOOGLE_GMAIL_CLIENT_ID` | OAuth client ID *(dedicated app path)* |
| `GOOGLE_GMAIL_CLIENT_SECRET` | OAuth client secret *(dedicated app path)* |
| `GOOGLE_GMAIL_REDIRECT_URI` | Exact redirect URI registered above *(dedicated app path)* |

If extending **Clerk** instead:

| Name | Purpose |
| --- | --- |
| `NEXT_PUBLIC_GMAIL_SEND_ENABLED` | `true` when Clerk Google has `gmail.send` and reconnect flow is live |
| *(Clerk Dashboard)* | Add additional Google scope `gmail.send` on the Google social connection; no new client secret in Vercel if Clerk holds it |

Optional later (token storage):

| Name | Purpose |
| --- | --- |
| `GMAIL_TOKEN_ENCRYPTION_KEY` | Encrypt refresh tokens at rest if we store them in Supabase |

### 4. Product behaviour once enabled

1. Student clicks **Connect Gmail** → Google consent for `gmail.send` only.
2. **Send** shows a confirm dialog with the recipient, then sends from the student’s own mailbox.
3. Until connected (or while the flag is off), UI keeps **Copy** and **Open in Gmail**.

### 5. Out of scope for this PR

- Creating Google Cloud credentials
- Adding env vars to Vercel
- Submitting the app for Google verification

Hand this doc to Ayaan; engineering will wire token exchange after the client + consent screen exist.

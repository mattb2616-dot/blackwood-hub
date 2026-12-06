# Staying signed in (about 15 minutes, one time)

Without this, Google sign-in lasts an hour and then needs a **Reconnect** tap. This sets up a small free service on Cloudflare that keeps each device signed in. The code is in `worker/`. It stores nothing: each device keeps its own locked key, which only the service can open.

To cut every device off at any time, sign in as the shared Gmail and remove **Blackwood Hub** at <https://myaccount.google.com/permissions>.

## 1. Google Cloud (your own account, project "matt test")

1. Open <https://console.cloud.google.com/auth/clients> and click the **Blackwood Hub** client.
2. Under **Authorized redirect URIs**, click **Add URI** and enter `https://mattb2616-dot.github.io/blackwood-hub/` (with the slash at the end). Click **Save**.
3. On the same page, find **Client secrets**. Click **Add secret** and copy the new secret (it starts `GOCSPX-`). You'll paste it into GitHub in step 3. **Don't send it in chat.**
4. Open <https://console.cloud.google.com/auth/audience> and click **Publish app**, then **Confirm**. (In Testing mode Google signs devices out every 7 days.) Sign-in will still show "Google hasn't verified this app": tap **Advanced** and **Go to Blackwood Hub**.

## 2. Cloudflare

1. Sign up free at <https://dash.cloudflare.com/sign-up>. No card needed.
2. Turn on two-step verification: profile icon > **Profile** > **Authentication**.
3. In the left menu open **Compute (Workers)** (or **Workers & Pages**) once, so Cloudflare sets up your `workers.dev` address.
4. Copy your **Account ID**: it's on the Workers overview page on the right, or under the ⋯ next to your account name. It isn't secret.
5. Make an API token: profile icon > **Profile** > **API Tokens** > **Create Token** > **Edit Cloudflare Workers** > **Use template**. Under Account Resources pick your account, under Zone Resources pick **All zones**. **Continue to summary** > **Create Token**, and copy it.

## 3. GitHub

Open <https://github.com/mattb2616-dot/blackwood-hub/settings/secrets/actions> and click **New repository secret** three times:

| Name | Value |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | the token from Cloudflare step 5 |
| `CLOUDFLARE_ACCOUNT_ID` | the Account ID from Cloudflare step 4 |
| `GOOGLE_CLIENT_SECRET` | the secret from Google step 3 |

Then open <https://github.com/mattb2616-dot/blackwood-hub/actions/workflows/deploy.yml> and click **Run workflow**. When it's green (about 2 minutes), close and reopen the app on each phone, tap **Reconnect Google** (or Settings > Disconnect, then Connect), and sign in as the shared Gmail. That's the last time.

# Alexa: add to the app's lists by voice (about 20 minutes, one time)

Once this is done, any of your Echos understands:

- "Alexa, ask **Blackwood Hub** to add milk to the shopping list"
- "Alexa, ask Blackwood Hub to add fix the gate to the to do list"
- "Alexa, ask Blackwood Hub what's on the shopping list"

The skill is private to your Amazon account, so Amazon doesn't need to review it. Plain "Alexa, add milk to my shopping list" still goes to Alexa's own list, because Amazon doesn't let other apps use that.

Have two tabs open: the Alexa developer console and Google Cloud.

## 1. Create the skill

1. Go to <https://developer.amazon.com/alexa/console/ask> and sign in with **the same Amazon account as your Echos**. Accept the developer terms if asked (free).
2. Click **Create Skill**. Name: `Blackwood Hub`. Primary locale: **English (UK)** (UK Echos ignore an English (US)-only skill; to add UK later use **Tools > Language Settings**, then build the UK model and set its endpoint). Click **Next**.
3. Experience: **Other**. Model: **Custom**. Hosting: **Provision your own**. Click **Next**.
4. Template: **Start from scratch**. Click **Next**, then **Create skill**.

## 2. Teach it the words

1. In the left menu open **Interaction Model > JSON Editor**.
2. Delete everything there, and paste in the whole of `alexa/interaction-model.json` from the repo: <https://github.com/mattb2616-dot/blackwood-hub/blob/main/alexa/interaction-model.json> (use the copy button at the top right of the file).
3. Click **Save**, then **Build skill**. Building takes a minute.

## 3. Point it at the sign-in service

1. Left menu: **Endpoint**. Choose **HTTPS**.
2. Default Region: `https://blackwood-hub-auth.mattb2616.workers.dev/alexa`
3. In the certificate dropdown choose **My development endpoint is a sub-domain of a domain that has a wildcard certificate from a certificate authority**.
4. Click **Save**.
5. At the top of the Endpoint page, copy the **Skill ID** (it starts `amzn1.ask.skill.`) and **send it to Claude**. It isn't secret. Claude adds it to the service, which refuses every other skill.

## 4. Link it to the shared Gmail

1. In Google Cloud, open <https://console.cloud.google.com/auth/clients>, click **Blackwood Hub**, and under Client secrets click **Add secret**. Copy it (it's only for Alexa; the GitHub one stays as it is).
2. Back in the Alexa console, left menu: **Tools > Account Linking**. Turn on **Do you allow users to link their account to your skill?** Leave the other switches off.
3. Fill in:
   - Security provider information: **Auth Code Grant**
   - Your Web Authorization URI: `https://accounts.google.com/o/oauth2/v2/auth?access_type=offline&prompt=select_account%20consent&login_hint=` followed by the shared Gmail address (the Alexa app's sign-in browser only knows your personal account otherwise)
   - Access Token URI: `https://oauth2.googleapis.com/token`
   - Your Client ID: `776539920099-qgou9gfiommo3f5dteavegfikgucbi3g.apps.googleusercontent.com`
   - Your Secret: the secret from step 1
   - Your Authentication Scheme: **Credentials in request body**
   - Scope: click **+ Add scope** and enter `https://www.googleapis.com/auth/tasks`
4. Click **Save**. Lower down the page are three **Alexa Redirect URLs**. Copy each one.
5. In Google Cloud, on the Blackwood Hub client page, add all three under **Authorized redirect URIs** (keep the github.io one). Click **Save**. If linking later shows `redirect_uri_mismatch`, tap **error details** and add the exact `redirect_uri` it shows.

## 5. Switch it on

1. In the Alexa console, open the **Test** tab at the top and change "Skill testing is enabled in" from Off to **Development**.
2. On your phone, open the **Alexa app** > **More** > **Skills & Games** > scroll to **Your Skills** > **Dev** tab > **Blackwood Hub** > **Enable to use**.
3. Google sign-in opens: choose the **shared Gmail**, tap **Advanced > Go to Blackwood Hub**, and allow access.
4. Try it: "Alexa, ask Blackwood Hub to add milk to the shopping list". It should appear in the app straight away (or at the next refresh).

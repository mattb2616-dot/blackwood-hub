# Setting up Google (about 15 minutes, one time)

The app needs permission from Google to read the calendar and use Google Tasks. You create that permission in a free Google Cloud project. No card details are needed.

You can create the project on your own Google account. Just add the household account as a test user in step 3, because that's the account the app signs in with.

## 1. Create a project

Google Cloud only opens for accounts with two-step verification. If you see "Google Cloud access blocked", turn it on at <https://myaccount.google.com/signinoptions/twosv>, wait a few minutes and refresh.

1. Go to <https://console.cloud.google.com/> and accept the terms if asked.
2. Click the project picker at the top, then **New project**. Name it `Blackwood Hub` and click **Create**.

## 2. Turn on the APIs

1. Open <https://console.cloud.google.com/apis/library/calendar-json.googleapis.com> and click **Enable**.
2. Open <https://console.cloud.google.com/apis/library/tasks.googleapis.com> and click **Enable**.
3. For photos: open <https://console.cloud.google.com/apis/library/photospicker.googleapis.com> and click **Enable**.

## 3. Register the app with Google sign-in

1. Open <https://console.cloud.google.com/auth/overview> and click **Get started**.
2. App name: `Blackwood Hub`. Support email: the household account. Click **Next**.
3. Audience: choose **External**. Click **Next**.
4. Contact email: the household account. Finish and click **Create**.
5. Go to **Audience** in the left menu. Under **Test users**, click **Add users** and add the household account's email address. Leave the app in **Testing**: that's fine for family use.

## 4. Create the client ID

1. Go to **Clients** in the left menu and click **Create client**.
2. Application type: **Web application**. Name: `Blackwood Hub`.
3. Under **Authorized JavaScript origins**, add:
   - `https://mattb2616-dot.github.io` (the app's web address, with nothing after .io)
   - `http://localhost:5173` (for testing on a computer)
4. Click **Create**. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`) and send it to Claude. It isn't secret, so it's fine to paste in chat. You don't need the client secret.

## 5. First sign-in

Open the app, tap **Connect Google**, and sign in with the household account. Google will warn that the app isn't verified: tap **Continue**. That warning is normal for a private family app in Testing mode.

## 6. Photos (optional)

In the app, open Settings and tap **Connect Google Photos**. Choose the Google account that has your photos. It can be your own account, but it must be listed as a test user (step 3). Then tap **Open Google Photos**, pick photos, and tap **Done**. The app saves a copy of each photo on that device for the slideshow, so do this once on each device that should show photos.

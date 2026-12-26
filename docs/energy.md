# Electricity and gas

The Energy tile shows the newest full day's cost (usually yesterday), a bar for each of the last seven days, and how those seven days compare with the seven before. Tap a bar for that day's figures. Readings come from Octopus Energy about once a day, so nothing here is live.

## Turn it on (once, on one device)

1. On a device signed in to the family Google account, sign in to Octopus's website and find the **API key** and the **account number** (starts `A-`).
2. In the app: **Settings > Electricity and gas (Octopus)**. Paste both and tap **Connect Octopus**.
3. Settings then says whether readings are arriving for electricity and for gas. Other screens pick it up within a few minutes, or when reopened.

Never put the key in this repository: it is public. To cut the app off, tap **Turn off**, or make a new key on Octopus's website.

## How it works

- The sign-in service (`worker/src/energy.ts`) checks the key and locks it with `ENC_KEY`. The locked copy is one task in a Google Tasks list called "Energy", which is how every screen shares it. Only the service can open it.
- Costs are worked out here from half-hourly readings and Octopus's published prices, with VAT and the standing charge. They're estimates; the bill is right.
- Gas is assumed to come from a newer (SMETS2) meter, which reports cubic metres. An older (SMETS1) one reports kWh, and would show about eleven times too much.
- Economy 7 tariffs use the usual cheap hours, 00:30 to 07:30 GMT.
- A day only gets a bar when all its half hours are in. The comparison counts only fuels with all 14 days.
- Some tariffs have no public prices, so no cost can be shown.

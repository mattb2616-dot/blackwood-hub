# Weather

The top bar shows this hour and the next six (icon, temperature and chance of rain), then tomorrow as a whole: an icon, the high and low, the chance of rain and the strongest wind. If the hourly forecast can't be fetched, today shows as a whole too.

## Turn it on

On each device: **Settings > Weather**, type your postcode (or just the first half, like `SW1A`) and tap **Show weather**. The postcode is saved on that device only and looked up with postcodes.io.

## Where the forecast comes from

1. **The Met Office's own forecast** (Met Office DataHub, "Site Specific" daily and hourly forecasts). Used once the sign-in service has a Met Office API key (below). The key stays in the service, never in the app.
2. **Until then:** the Met Office's weather model (UKMO) via Open-Meteo, which needs no key. Same model, but without the Met Office's own finishing touches for each spot.

Settings > Weather says which one a device is using.

## Add the Met Office key (free, about 5 minutes)

1. Sign up at https://datahub.metoffice.gov.uk.
2. Under **Subscriptions**, subscribe to **Site Specific** (the free plan: 360 calls a day, plenty, as the service keeps each answer for 30 minutes).
3. Copy the subscription's **API key**.
4. In GitHub: the repository's **Settings > Secrets and variables > Actions > New repository secret**. Name: `MET_OFFICE_API_KEY`, value: the key.
5. Re-run the **Deploy to GitHub Pages** workflow (Actions tab), or push anything to `main`.

This needs the sign-in service to be set up already ([stay-signed-in.md](stay-signed-in.md)).

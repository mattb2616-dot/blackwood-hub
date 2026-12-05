# Roadmap

1. **Phones (now):** calendar, Shopping and Jobs lists, voice adding, layouts. Hosted online, installed from Chrome.
2. **Wall screen:** Raspberry Pi 5 + Waveshare 21.5" touchscreen running the app full screen (Chromium kiosk). Pi signs in once and stays signed in (needs a small server part on the Pi to keep a long-lived Google token).
3. **Home Assistant on the Pi:** brings real Hive heating and hot water, Sonos now-playing and controls, and "add milk" voice through Home Assistant Assist. The app gets a `HomeAssistantSource` that talks to Home Assistant's API.
4. **Photos:** slideshow from a shared album or a folder on the Pi.
5. **Nice to have:** chores and stars for the kids, bin-day reminders, weather.

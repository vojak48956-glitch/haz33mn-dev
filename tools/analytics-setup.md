# Visit and download counting — setup

Nothing is counted until you finish step 5. Until then `analytics.js` returns
immediately and the site behaves exactly as before.

## What gets recorded

One row per event, in a Google Sheet you own:

| column | example |
| --- | --- |
| when | 2026-12-20 13:04 |
| type | `visit` or `download` |
| project | SoundCloud Mini Player |
| os | windows |
| page | / |
| came from | google.com, `(direct)` |
| country | Slovakia |
| time zone | Europe/Bratislava |
| language | sk-SK |
| browser | Chrome |
| system | Windows |
| device | desktop / phone / tablet |

## What does not get recorded, and why

No IP address, no cookie, no stored id, no fingerprint — nothing that links
one visit to the next or tells two visitors apart.

That is not only a choice. Apps Script does not expose the caller's IP to
`doGet` or `doPost` at all; requests reach it through Google's proxies. So
there is no IP available to log even by mistake.

**Country** comes from the browser's own time zone, which the browser reports
without anyone being looked up. It is approximate: a VPN or someone
travelling reads wrong, and a zone shared by several countries resolves to
whichever is in the table in `analytics.gs`. Add zones to `TZ_COUNTRY` as you
see new ones appear in the sheet.

**City is not collected.** A browser cannot tell you a visitor's city. The
time zone will not do it either — everyone in Slovakia reports
`Europe/Bratislava`, whether they are in Košice or not. The only way to get a
city is to look the visitor's IP address up against a geolocation database,
which means their IP being sent to whoever runs it. See the bottom of this
file for what that would involve.

## Setup

1. Make a new Google Sheet and name it something like `haz33mn-stats`.
2. In that sheet: **Extensions → Apps Script**.
3. Delete the placeholder `myFunction`, paste in all of `tools/analytics.gs`,
   and save.
4. **Deploy → New deployment → Web app.**
   - Description: `site counter`
   - Execute as: **Me**
   - Who has access: **Anyone**
   - Click Deploy and authorise it when asked.
5. Copy the `/exec` URL it gives you, open **`analytics-config.js`**, and paste it
   between the quotes on the `window.HZ_STATS_URL = '';` line. Commit and push.
   That one line is the only setting, and both the site and the admin panel
   read it from there.

Then open the site, reload it in a fresh tab, download something, and check the
sheet — two rows should appear. The `events` sheet is created automatically on
the first event.

### Reading the numbers

**The admin panel is the place to look.** Open `admin.html`, connect as usual,
and the Stats block sits at the top: visits and downloads with a 30-day figure,
then countries, downloads per project, and where visitors came from, each as a
bar chart. There is a Refresh button. It reads the totals straight from the web
app and needs no GitHub token of its own.

If you ever want the raw rows:

- Open the sheet. One row per event, newest at the bottom.
- Run `refreshTotals` from the Apps Script editor to build a `totals` tab. Give
  it a daily time trigger (clock icon in the editor) to keep it current.
- The `/exec` URL answers a plain GET with the same totals as JSON.

### If you change `analytics.gs` later

Deploy → Manage deployments → edit the existing one → Version: New version.
If you create a *new* deployment instead you get a different `/exec` URL and
have to update `analytics.js` again.

## Limits worth knowing

- Apps Script allows a few thousand script runs a day on a free account. Each
  visit is one run. Fine at this size; it would not survive going viral.
- A row is appended per event, so the sheet grows. At a few thousand rows a
  month that is nothing, but archive the tab once a year.
- Events are fire-and-forget. If the script is down, the beacon is dropped and
  the visitor notices nothing. Counts are a good signal, never an exact ledger.

## If you later want real country, or city

Two honest options. Both are a change of approach, not a tweak.

1. **Look the IP up at request time.** The visitor's browser (or a server you
   control) asks a geolocation service, which by definition sees their IP.
   Accurate to country, usually to city. It means a third party receives your
   visitors' addresses, and the privacy section on the site would have to say
   so plainly. Free tiers exist and are rate-limited.

2. **Use a privacy-first analytics service.** GoatCounter and Plausible do the
   IP lookup on their own servers and discard the address without storing it,
   so you get real country and city without ever handling an IP yourself. Two
   lines in `index.html`, a proper dashboard, and no consent banner needed.
   The trade is that the data lives with them rather than in your sheet.

What is not available in any version: which *person* visited or downloaded.
A public download has no identity attached to it. The only honest way to know
who someone is, is to ask them — an optional "tell me who you are" field on the
download, which some people will fill in and most will not.

/**
 * Haz33mn_Dev — visit and download counter (server side).
 *
 * Paste this into a Google Apps Script project bound to a Google Sheet,
 * deploy it as a web app, and put the /exec URL into analytics.js.
 * Step-by-step: tools/analytics-setup.md
 *
 * This script never sees a visitor's IP address. Apps Script does not make
 * the caller's IP available to doGet or doPost — requests arrive through
 * Google's proxies — so there is no IP to log even by accident.
 *
 * Sheets it writes:
 *   events   one row per visit or download
 *   totals   rebuilt on demand by refreshTotals(), and served by doGet
 */

var EVENTS = 'events';
var TOTALS = 'totals';

var HEADERS = ['when', 'type', 'project', 'os', 'page', 'came from',
               'country', 'time zone', 'language', 'browser', 'system', 'device'];

/* Time zone -> country. The browser reports its own zone, so nobody has to
   be looked up by address. Approximate by nature: a VPN or a visitor who is
   travelling will read wrong. Add rows as you see new zones in the sheet. */
var TZ_COUNTRY = {
  'Europe/Bratislava': 'Slovakia', 'Europe/Prague': 'Czechia',
  'Europe/Vienna': 'Austria', 'Europe/Budapest': 'Hungary',
  'Europe/Warsaw': 'Poland', 'Europe/Berlin': 'Germany',
  'Europe/Zurich': 'Switzerland', 'Europe/Paris': 'France',
  'Europe/Madrid': 'Spain', 'Europe/Lisbon': 'Portugal',
  'Europe/Rome': 'Italy', 'Europe/Amsterdam': 'Netherlands',
  'Europe/Brussels': 'Belgium', 'Europe/Luxembourg': 'Luxembourg',
  'Europe/Dublin': 'Ireland', 'Europe/London': 'United Kingdom',
  'Europe/Copenhagen': 'Denmark', 'Europe/Oslo': 'Norway',
  'Europe/Stockholm': 'Sweden', 'Europe/Helsinki': 'Finland',
  'Europe/Tallinn': 'Estonia', 'Europe/Riga': 'Latvia',
  'Europe/Vilnius': 'Lithuania', 'Europe/Kyiv': 'Ukraine',
  'Europe/Kiev': 'Ukraine', 'Europe/Bucharest': 'Romania',
  'Europe/Sofia': 'Bulgaria', 'Europe/Athens': 'Greece',
  'Europe/Istanbul': 'Turkey', 'Europe/Belgrade': 'Serbia',
  'Europe/Zagreb': 'Croatia', 'Europe/Ljubljana': 'Slovenia',
  'Europe/Sarajevo': 'Bosnia and Herzegovina', 'Europe/Skopje': 'North Macedonia',
  'Europe/Chisinau': 'Moldova', 'Europe/Minsk': 'Belarus',
  'Europe/Moscow': 'Russia', 'Europe/Malta': 'Malta',
  'Atlantic/Reykjavik': 'Iceland',
  'America/New_York': 'United States', 'America/Chicago': 'United States',
  'America/Denver': 'United States', 'America/Phoenix': 'United States',
  'America/Los_Angeles': 'United States', 'America/Anchorage': 'United States',
  'Pacific/Honolulu': 'United States',
  'America/Toronto': 'Canada', 'America/Vancouver': 'Canada',
  'America/Edmonton': 'Canada', 'America/Winnipeg': 'Canada',
  'America/Halifax': 'Canada',
  'America/Mexico_City': 'Mexico', 'America/Sao_Paulo': 'Brazil',
  'America/Argentina/Buenos_Aires': 'Argentina', 'America/Bogota': 'Colombia',
  'America/Santiago': 'Chile', 'America/Lima': 'Peru',
  'Asia/Tokyo': 'Japan', 'Asia/Seoul': 'South Korea',
  'Asia/Shanghai': 'China', 'Asia/Hong_Kong': 'Hong Kong',
  'Asia/Taipei': 'Taiwan', 'Asia/Singapore': 'Singapore',
  'Asia/Bangkok': 'Thailand', 'Asia/Jakarta': 'Indonesia',
  'Asia/Manila': 'Philippines', 'Asia/Kolkata': 'India',
  'Asia/Calcutta': 'India', 'Asia/Karachi': 'Pakistan',
  'Asia/Dubai': 'United Arab Emirates', 'Asia/Jerusalem': 'Israel',
  'Asia/Riyadh': 'Saudi Arabia',
  'Australia/Sydney': 'Australia', 'Australia/Melbourne': 'Australia',
  'Australia/Brisbane': 'Australia', 'Australia/Perth': 'Australia',
  'Pacific/Auckland': 'New Zealand',
  'Africa/Johannesburg': 'South Africa', 'Africa/Cairo': 'Egypt',
  'Africa/Lagos': 'Nigeria', 'Africa/Nairobi': 'Kenya',
  'Africa/Casablanca': 'Morocco'
};

function countryOf_(tz) {
  if (!tz) return '(unknown)';
  if (TZ_COUNTRY[tz]) return TZ_COUNTRY[tz];
  /* Not in the table yet — fall back to the region so the row is still
     useful, and so you can see which zone to add. */
  var region = String(tz).split('/')[0];
  return region ? '(' + region + ')' : '(unknown)';
}

function sheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    if (headers) {
      sh.appendRow(headers);
      sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  }
  return sh;
}

function clean_(v, max) {
  return String(v == null ? '' : v).replace(/[\r\n\t]/g, ' ').slice(0, max || 80);
}

function doPost(e) {
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var type = clean_(d.type, 20);
    if (type !== 'visit' && type !== 'download') return ok_();
    var tz = clean_(d.tz, 60);
    sheet_(EVENTS, HEADERS).appendRow([
      new Date(),
      type,
      clean_(d.project, 80),
      clean_(d.os, 20),
      clean_(d.path, 120),
      clean_(d.ref, 120),
      countryOf_(tz),
      tz,
      clean_(d.lang, 10),
      clean_(d.browser, 30),
      clean_(d.platform, 30),
      clean_(d.device, 20)
    ]);
  } catch (err) {
    /* A counter must never be the reason a page misbehaves. Swallow it. */
  }
  return ok_();
}

function ok_() {
  return ContentService.createTextOutput('ok').setMimeType(ContentService.MimeType.TEXT);
}

/** Totals as JSON, so the numbers can be read without opening the sheet. */
function doGet() {
  var t = totals_();
  return ContentService.createTextOutput(JSON.stringify(t))
    .setMimeType(ContentService.MimeType.JSON);
}

function totals_() {
  var sh = sheet_(EVENTS, HEADERS);
  var last = sh.getLastRow();
  var out = { visits: 0, downloads: 0, byProject: {}, byCountry: {}, byReferrer: {},
              last30: { visits: 0, downloads: 0 }, since: '', updated: new Date().toISOString() };
  if (last < 2) return out;
  var rows = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  var cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i], when = r[0], type = r[1], project = r[2], country = r[6], ref = r[5];
    var recent = when instanceof Date && when.getTime() >= cutoff;
    if (type === 'visit') {
      out.visits++;
      if (recent) out.last30.visits++;
      if (ref) out.byReferrer[ref] = (out.byReferrer[ref] || 0) + 1;
    } else if (type === 'download') {
      out.downloads++;
      if (recent) out.last30.downloads++;
      if (project) out.byProject[project] = (out.byProject[project] || 0) + 1;
    }
    if (country) out.byCountry[country] = (out.byCountry[country] || 0) + 1;
  }
  var first = rows[0] && rows[0][0];
  if (first instanceof Date) out.since = first.toISOString();
  return out;
}

/** Run this from the editor, or on a time trigger, to refresh the totals tab. */
function refreshTotals() {
  var t = totals_();
  var sh = sheet_(TOTALS);
  sh.clear();
  var rows = [['updated', new Date()], [], ['visits', t.visits], ['downloads', t.downloads], []];
  rows.push(['downloads by project', '']);
  Object.keys(t.byProject).sort(function (a, b) { return t.byProject[b] - t.byProject[a]; })
    .forEach(function (k) { rows.push([k, t.byProject[k]]); });
  rows.push([], ['events by country', '']);
  Object.keys(t.byCountry).sort(function (a, b) { return t.byCountry[b] - t.byCountry[a]; })
    .forEach(function (k) { rows.push([k, t.byCountry[k]]); });
  rows.push([], ['visits by referrer', '']);
  Object.keys(t.byReferrer).sort(function (a, b) { return t.byReferrer[b] - t.byReferrer[a]; })
    .forEach(function (k) { rows.push([k, t.byReferrer[k]]); });
  sh.getRange(1, 1, rows.length, 2).setValues(rows.map(function (r) {
    return [r[0] === undefined ? '' : r[0], r[1] === undefined ? '' : r[1]];
  }));
  sh.getRange(1, 1, rows.length, 1).setFontWeight('bold');
}

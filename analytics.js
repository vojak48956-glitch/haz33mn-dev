/*
 * Haz33mn_Dev — visit and download counter.
 *
 * Sends two kinds of event to a Google Apps Script web app, which writes
 * them to a Google Sheet you own:
 *
 *   visit     once per browser session, when a page loads
 *   download  when a build actually starts downloading
 *
 * What is deliberately NOT collected: no IP address, no cookie, no stored
 * id, no fingerprint, nothing that follows a visitor between sessions.
 * Apps Script cannot read a caller's IP at all, so visitors stay anonymous
 * because of how this is built, not because of a promise in a policy.
 *
 * Country comes from the browser's own time zone, which the browser hands
 * over without anyone looking the visitor up. It is approximate: a VPN or
 * someone travelling will read wrong. City is not collected — see
 * tools/analytics-setup.md for why, and what it would cost.
 *
 * Everything here fails silently. A counter must never break the page.
 */
(function () {
  'use strict';

  /* The URL lives in analytics-config.js, which admin.html also reads so the
     panel can show the totals. Empty means nothing is sent or stored. */
  var ENDPOINT = window.HZ_STATS_URL || '';

  if (!ENDPOINT) return;

  /* Honour the two "don't track me" signals browsers send. */
  try {
    if (navigator.globalPrivacyControl === true) return;
    var dnt = navigator.doNotTrack || window.doNotTrack;
    if (dnt === '1' || dnt === 'yes') return;
  } catch (e) {}

  function browser() {
    var u = navigator.userAgent;
    if (/Edg\//.test(u)) return 'Edge';
    if (/OPR\//.test(u)) return 'Opera';
    if (/Firefox\//.test(u)) return 'Firefox';
    if (/Chrome\//.test(u)) return 'Chrome';
    if (/Safari\//.test(u)) return 'Safari';
    return 'Other';
  }

  function platform() {
    var u = navigator.userAgent;
    if (/Windows/.test(u)) return 'Windows';
    if (/Android/.test(u)) return 'Android';
    if (/iPhone|iPad|iPod/.test(u)) return 'iOS';
    if (/Mac OS X/.test(u)) return 'macOS';
    if (/Linux|X11/.test(u)) return 'Linux';
    return 'Other';
  }

  /* A rough size class rather than the exact screen size, which is one of
     the strongest fingerprinting signals there is. */
  function device() {
    var w = Math.max(screen.width || 0, screen.height || 0);
    if (/iPhone|Android.*Mobile/.test(navigator.userAgent) || w < 820) return 'phone';
    if (/iPad|Tablet|Android/.test(navigator.userAgent) || w < 1200) return 'tablet';
    return 'desktop';
  }

  /* Only the host a visitor arrived from. Full URLs can carry search terms
     and tokens, so they are dropped. */
  function referrer() {
    try {
      if (!document.referrer) return '(direct)';
      var h = new URL(document.referrer).hostname;
      return h === location.hostname ? '' : h;
    } catch (e) { return ''; }
  }

  function timezone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; }
    catch (e) { return ''; }
  }

  function send(payload) {
    payload.tz = timezone();
    payload.lang = (navigator.language || '').slice(0, 5);
    payload.browser = browser();
    payload.platform = platform();
    payload.device = device();
    var body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'text/plain;charset=UTF-8' }));
        return;
      }
    } catch (e) {}
    try {
      fetch(ENDPOINT, { method: 'POST', body: body, mode: 'no-cors', keepalive: true });
    } catch (e) {}
  }

  /* Exposed so store.js can report a download without depending on this
     file being present. */
  window.hzTrack = function (type, data) {
    var p = data || {};
    p.type = type;
    p.path = location.pathname;
    send(p);
  };

  function countVisit() {
    /* One visit per browser session. sessionStorage is cleared when the tab
       closes, so nothing survives to link one visit to the next. */
    try {
      if (sessionStorage.getItem('hz-counted')) return;
      sessionStorage.setItem('hz-counted', '1');
    } catch (e) { /* private mode: count it, no harm done */ }
    window.hzTrack('visit', { ref: referrer() });
  }

  if (document.visibilityState === 'prerender') {
    document.addEventListener('visibilitychange', function once() {
      if (document.visibilityState !== 'prerender') {
        document.removeEventListener('visibilitychange', once);
        countVisit();
      }
    });
  } else {
    countVisit();
  }
})();

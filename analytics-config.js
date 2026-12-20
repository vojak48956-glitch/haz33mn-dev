/*
 * The one setting for visit and download counting.
 *
 * Paste the Apps Script /exec URL between the quotes to switch counting on.
 * While it is empty nothing is sent, nothing is stored, and the panel says
 * so instead of showing numbers.
 *
 * How to get that URL: tools/analytics-setup.md
 *
 * Loaded by index.html (so the site can count) and by admin.html (so the
 * panel can read the totals back). Both read it from here, so there is only
 * ever one place to change.
 */
window.HZ_STATS_URL = 'https://script.google.com/macros/s/AKfycbx3-0wUHej7jkZezo-XQiIAvhof-qup21plv9X33B6mhuDq6dNdBIb8123yTXNnmNg2/exec';

/**
 * Haz33mn_Dev — buy / download widget
 *
 * Add to your page, just before </body>:
 *     <script src="store.js"></script>
 *
 * Then mark up your buttons:
 *     <button class="hz-buy" data-game="last-stop">Buy — €3</button>
 *     <a class="hz-free" data-name="Game name" href="downloads/game.zip" download>Download</a>
 *         ^ free download: shows the support panel first, then goes through to the file.
 *           Visitors can tick "don't ask again" (stored in localStorage as hz-skip-support).
 *     <a class="hz-support" href="#">Support me</a>
 *
 * data-game must match a key in store.gs. Name and price come from the button's
 * data-name / data-price when present (index.html sets them from content.json),
 * otherwise from CONFIG.games below.
 */
(function () {
  'use strict';

  var CONFIG = {
    // Paste your Apps Script /exec URL here after deploying store.gs
    webAppUrl:  'https://script.google.com/macros/s/AKfycbxJ8f77TmSTq6YBF9VQFnhaJvManHJtUBTQops_ppm6-KxQOXm1qjJZ-mtpTQRiMCmXcQ/exec',
    revolutUrl: 'https://revolut.me/viktor_c4_cpb4',

    // Must match the games in store.gs
    games: {
      'last-stop':      { name: 'Last Stop 24/7', price: '3.00', currency: 'EUR' },
      'pacenote-rally': { name: 'Pacenote Rally', price: '5.00', currency: 'EUR' }
    }
  };

  /* ---------------- styles (inherit the page's fonts + colours) ------- */

  var css = `
  .hz-overlay{position:fixed;inset:0;background:rgba(0,0,0,.65);backdrop-filter:blur(3px);
    display:flex;align-items:center;justify-content:center;padding:20px;z-index:9999;
    opacity:0;transition:opacity .18s ease}
  .hz-overlay.hz-on{opacity:1}
  .hz-modal{background:var(--hz-bg,#15161a);color:var(--hz-fg,#f2f2f4);font:inherit;
    border:1px solid rgba(255,255,255,.12);border-radius:16px;width:100%;max-width:400px;
    padding:26px;max-height:90vh;overflow-y:auto;transform:translateY(10px);
    transition:transform .18s ease}
  .hz-overlay.hz-on .hz-modal{transform:none}
  .hz-modal h3{margin:0 0 2px;font-size:19px}
  .hz-sub{margin:0 0 20px;opacity:.6;font-size:14px}
  .hz-step{display:flex;gap:12px;margin-bottom:18px}
  .hz-num{flex:0 0 24px;height:24px;border-radius:50%;background:rgba(255,255,255,.1);
    display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700}
  .hz-step-body{flex:1;min-width:0}
  .hz-step-body p{margin:0 0 8px;font-size:14px;line-height:1.45;opacity:.85}
  .hz-ref{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.07);
    border:1px dashed rgba(255,255,255,.25);border-radius:8px;padding:10px 12px}
  .hz-ref code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:16px;
    font-weight:700;letter-spacing:.5px;flex:1}
  .hz-copy{background:none;border:0;color:inherit;opacity:.6;cursor:pointer;font-size:12px;
    padding:4px 6px;border-radius:5px}
  .hz-copy:hover{opacity:1;background:rgba(255,255,255,.1)}
  .hz-btn{display:block;width:100%;box-sizing:border-box;text-align:center;font:inherit;
    font-weight:600;font-size:15px;padding:13px;border-radius:10px;border:0;cursor:pointer;
    text-decoration:none;transition:filter .15s}
  .hz-btn:hover{filter:brightness(1.1)}
  .hz-btn[disabled]{opacity:.5;cursor:default;filter:none}
  .hz-pay{background:#0075eb;color:#fff;margin-bottom:4px}
  .hz-go{background:var(--hz-accent,#16a34a);color:#fff}
  .hz-input{width:100%;box-sizing:border-box;font:inherit;font-size:15px;padding:11px 12px;
    border-radius:8px;border:1px solid rgba(255,255,255,.2);background:rgba(0,0,0,.25);
    color:inherit;margin-bottom:8px}
  .hz-input:focus{outline:2px solid var(--hz-accent,#16a34a);outline-offset:-1px}
  .hz-x{position:absolute;top:14px;right:16px;background:none;border:0;color:inherit;
    opacity:.5;font-size:24px;line-height:1;cursor:pointer}
  .hz-x:hover{opacity:1}
  .hz-wrap{position:relative}
  .hz-err{color:#f87171;font-size:13px;margin:6px 0 0}
  .hz-done{text-align:center;padding:14px 0}
  .hz-done .hz-tick{font-size:42px;line-height:1;margin-bottom:12px}
  .hz-light .hz-modal{--hz-bg:#fff;--hz-fg:#15161a;border-color:rgba(0,0,0,.12)}
  .hz-light .hz-num,.hz-light .hz-ref{background:rgba(0,0,0,.05)}
  .hz-light .hz-ref{border-color:rgba(0,0,0,.2)}
  .hz-light .hz-input{border-color:rgba(0,0,0,.2);background:rgba(0,0,0,.03)}
  .hz-support-note{font-size:14px;line-height:1.5;opacity:.85;margin:0 0 18px}
  .hz-btn.hz-dl{background:var(--hz-accent,#16a34a);color:#fff;margin-bottom:10px}
  .hz-btn.hz-tip{background:#0075eb;color:#fff;margin-bottom:10px}
  .hz-skip{display:block;width:100%;text-align:center;background:none;border:0;font:inherit;
    font-size:13px;opacity:.55;cursor:pointer;padding:6px;color:inherit}
  .hz-skip:hover{opacity:.9;text-decoration:underline}
  .hz-remember{display:flex;align-items:center;gap:8px;font-size:12.5px;opacity:.6;
    margin:14px 0 0;cursor:pointer}
  .hz-remember input{margin:0;accent-color:var(--hz-accent,#16a34a)}
  .hz-file{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;
    text-align:left;font:inherit;padding:12px 14px;margin-bottom:8px;border-radius:10px;
    border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.04);
    color:inherit;cursor:pointer;text-decoration:none;transition:border-color .15s,background .15s}
  .hz-file:hover{border-color:var(--hz-accent,#16a34a);background:rgba(255,255,255,.08)}
  .hz-file.hz-rec{border-color:var(--hz-accent,#16a34a);background:rgba(22,163,74,.12)}
  .hz-file-ico{flex:0 0 auto;font-size:18px;width:22px;text-align:center}
  .hz-file-txt{flex:1;min-width:0}
  .hz-file-txt b{display:block;font-size:14.5px;font-weight:600}
  .hz-file-txt span{display:block;font-size:12px;opacity:.6;margin-top:1px}
  .hz-light .hz-file{border-color:rgba(0,0,0,.16);background:rgba(0,0,0,.03)}
  .hz-light .hz-file:hover{background:rgba(0,0,0,.06)}
  .hz-steps{margin:0 0 16px;padding:0;list-style:none;counter-reset:hzs}
  .hz-steps li{counter-increment:hzs;position:relative;padding-left:28px;margin-bottom:10px;
    font-size:13.5px;line-height:1.5;opacity:.88}
  .hz-steps li::before{content:counter(hzs);position:absolute;left:0;top:0;width:20px;height:20px;
    border-radius:50%;background:rgba(255,255,255,.1);font-size:11px;font-weight:700;
    display:flex;align-items:center;justify-content:center;opacity:.9}
  .hz-light .hz-steps li::before{background:rgba(0,0,0,.07)}
  .hz-steps code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12.5px;
    background:rgba(255,255,255,.1);padding:1px 5px;border-radius:4px}
  .hz-light .hz-steps code{background:rgba(0,0,0,.07)}
  .hz-warn{font-size:12.5px;line-height:1.5;opacity:.7;margin:0 0 16px;
    border-left:2px solid rgba(255,255,255,.2);padding-left:10px}
  .hz-light .hz-warn{border-left-color:rgba(0,0,0,.2)}
  .hz-bar{height:8px;border-radius:99px;background:rgba(255,255,255,.12);overflow:hidden;margin:4px 0 10px}
  .hz-light .hz-bar{background:rgba(0,0,0,.1)}
  .hz-bar i{display:block;height:100%;width:0;border-radius:99px;
    background:var(--hz-accent,#16a34a);transition:width .25s ease}
  .hz-prog{display:flex;justify-content:space-between;font-size:12.5px;opacity:.7;margin-bottom:14px}`;

  var style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  /* ---------------- helpers ------------------------------------------ */

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  // Match the modal to the page itself, not the visitor's OS setting.
  function pageIsLight() {
    var node = document.body;
    while (node) {
      var bg = getComputedStyle(node).backgroundColor;
      var m = bg && bg.match(/\d+/g);
      if (m && (m.length < 4 || Number(m[3]) > 0)) {
        var lum = (0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]) / 255;
        return lum > 0.5;
      }
      node = node.parentElement;
    }
    return true;
  }

  // A Google Drive "share" link is an HTML page, not the file. Rewrite it so the
  // browser gets the bytes. Anything else is passed through untouched.
  function directUrl(url) {
    var m = String(url || '').match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?[^#]*id=)([\w-]{20,})/);
    return m ? 'https://drive.usercontent.google.com/download?id=' + m[1] + '&export=download&confirm=t' : url;
  }

  function fmtMB(n) {
    return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';
  }

  /* A build too large for one file is stored as parts and put back together
     here. Where the browser supports it the parts are streamed straight to
     disk, so a 140 MB download never sits in memory. */
  function fetchParts(f, onProgress, signal) {
    var total = f.bytes || 0;
    var done = 0;

    function pump(writer, i) {
      if (i >= f.parts.length) return Promise.resolve();
      return fetch(f.parts[i], { signal: signal }).then(function (r) {
        if (!r.ok) throw new Error('part ' + (i + 1) + ' failed (' + r.status + ')');
        var reader = r.body.getReader();
        return (function read() {
          return reader.read().then(function (res) {
            if (res.done) return;
            done += res.value.byteLength;
            onProgress(done, total);
            return Promise.resolve(writer(res.value)).then(read);
          });
        })();
      }).then(function () { return pump(writer, i + 1); });
    }

    /* The parts are collected and handed over as one file, the same way any
       other download behaves: straight to the visitor's Downloads folder,
       no dialog. An earlier version streamed to a file the visitor picked,
       which avoided holding the build in memory but depended on the File
       System Access API; when that refused, the download failed silently.
       A 140 MB buffer is cheap next to the game it delivers. */
    var chunks = [];
    return pump(function (chunk) { chunks.push(chunk); }, 0).then(function () {
      var url = URL.createObjectURL(new Blob(chunks, { type: 'application/zip' }));
      chunks = null;
      var a = document.createElement('a');
      a.href = url; a.download = f.filename || 'download.zip';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      return 'blob';
    });
  }

  function sameOrigin(url) {
    try { return new URL(url, location.href).origin === location.origin; }
    catch (e) { return false; }
  }

  function guessOS() {
    var p = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    var u = navigator.userAgent || '';
    if (/Win/i.test(p) || /Windows/i.test(u)) return 'windows';
    if (/Android/i.test(u)) return 'android';
    if (/Mac/i.test(p) || /Mac OS X/i.test(u)) return 'mac';
    if (/Linux|X11/i.test(p) || /Linux/i.test(u)) return 'linux';
    return '';
  }

  var OS_META = {
    windows: { label: 'Windows', ico: '\u229E' },
    linux:   { label: 'Linux',   ico: '\u25B3' },
    mac:     { label: 'macOS',   ico: '\u2318' },
    android: { label: 'Android', ico: '\u25A2' }
  };

  function steps(file) {
    /* a split build arrives as the zip named in filename, not as file.url */
    var zip = /\.zip($|\?)/i.test(file.url || file.filename || '');
    /* some downloads are an installer rather than a ready-to-run build */
    var inst = !!file.installer;
    var out = [];
    if (zip) out.push('Unzip the folder anywhere you like &mdash; keep all the files together.');
    if (file.os === 'windows') {
      out.push(inst ? 'Run the installer and follow the steps. It installs for your user only, so ' +
                      'Windows will not ask you for an administrator password.'
             : zip  ? 'Open the folder and run the <code>.exe</code>.'
                    : 'Run the file you just downloaded &mdash; it is the whole game, nothing to install.');
      out.push('Windows may show a blue "unrecognised app" screen. Click <b>More info</b> &rarr; ' +
               '<b>Run anyway</b> &mdash; that appears because I haven\'t paid for a code-signing ' +
               'certificate, not because anything is wrong with the file.');
    } else if (file.os === 'linux') {
      out.push('Make it executable: <code>chmod +x ' + (file.exec || 'the game file') + '</code>');
      out.push('Run it from the terminal or your file manager.');
    } else {
      out.push(zip ? 'Open the folder and run the game file.'
                   : 'Run the file you just downloaded.');
    }
    return out;
  }

  function makeRef() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', out = '';
    for (var i = 0; i < 5; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return 'HZ-' + out;
  }

  function close(overlay) {
    overlay.classList.remove('hz-on');
    setTimeout(function () { overlay.remove(); }, 180);
  }

  /* ---------------- the buy modal ------------------------------------ */

  function openBuy(gameId, btn) {
    var cfg = CONFIG.games[gameId] || {};
    var game = {
      name:     (btn && btn.dataset.name)     || cfg.name     || gameId,
      price:    (btn && btn.dataset.price)    || cfg.price,
      currency: (btn && btn.dataset.currency) || cfg.currency || 'EUR'
    };
    if (!game.price) { console.warn('[hz] no price set for game:', gameId); return; }

    var ref = makeRef();
    var overlay = el('div', 'hz-overlay' + (pageIsLight() ? ' hz-light' : ''));
    var modal = el('div', 'hz-modal');
    var wrap = el('div', 'hz-wrap');

    wrap.innerHTML =
      '<button class="hz-x" aria-label="Close">&times;</button>' +
      '<h3>' + game.name + '</h3>' +
      '<p class="hz-sub">' + game.price + ' ' + game.currency + '</p>' +

      '<div class="hz-step"><div class="hz-num">1</div><div class="hz-step-body">' +
        '<p>Copy your reference — it goes in the payment note so I can match it to you.</p>' +
        '<div class="hz-ref"><code>' + ref + '</code>' +
        '<button class="hz-copy" type="button">Copy</button></div>' +
      '</div></div>' +

      '<div class="hz-step"><div class="hz-num">2</div><div class="hz-step-body">' +
        '<p>Pay ' + game.price + ' ' + game.currency + ' with Revolut.</p>' +
        '<a class="hz-btn hz-pay" href="' + CONFIG.revolutUrl + '" target="_blank" rel="noopener">Pay with Revolut</a>' +
      '</div></div>' +

      '<div class="hz-step"><div class="hz-num">3</div><div class="hz-step-body">' +
        '<p>Your email — I send the download here once I see the payment.</p>' +
        '<input class="hz-input" type="email" placeholder="you@email.com" autocomplete="email">' +
        '<button class="hz-btn hz-go" type="button">I\'ve paid</button>' +
        '<p class="hz-err" hidden></p>' +
      '</div></div>';

    modal.appendChild(wrap);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('hz-on'); });

    var input = wrap.querySelector('.hz-input');
    var go    = wrap.querySelector('.hz-go');
    var err   = wrap.querySelector('.hz-err');

    wrap.querySelector('.hz-x').onclick = function () { close(overlay); };
    overlay.onclick = function (e) { if (e.target === overlay) close(overlay); };
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { close(overlay); document.removeEventListener('keydown', esc); }
    });

    wrap.querySelector('.hz-copy').onclick = function () {
      var btn = this;
      navigator.clipboard.writeText(ref).then(function () {
        btn.textContent = 'Copied';
        setTimeout(function () { btn.textContent = 'Copy'; }, 1500);
      }).catch(function () { btn.textContent = 'Copy failed'; });
    };

    go.onclick = function () {
      var email = input.value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        err.textContent = 'Enter a valid email address.';
        err.hidden = false;
        input.focus();
        return;
      }
      err.hidden = true;
      go.disabled = true;
      go.textContent = 'Sending…';

      fetch(CONFIG.webAppUrl, {
        method: 'POST',
        body: JSON.stringify({ gameId: gameId, email: email, ref: ref, price: game.price })
      })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        if (!res.ok) throw new Error(res.error || 'Something went wrong');
        wrap.innerHTML =
          '<button class="hz-x" aria-label="Close">&times;</button>' +
          '<div class="hz-done">' +
            '<div class="hz-tick">&#10003;</div>' +
            '<h3>Order sent</h3>' +
            '<p class="hz-sub">Reference ' + ref + '</p>' +
            '<p style="font-size:14px;opacity:.85;line-height:1.5">As soon as I see your payment ' +
              'I\'ll email the download to<br><b>' + email + '</b>.<br>Usually within a day.</p>' +
          '</div>';
        wrap.querySelector('.hz-x').onclick = function () { close(overlay); };
      })
      .catch(function (e) {
        err.textContent = 'Could not send: ' + e.message + '. Try again, or email me.';
        err.hidden = false;
        go.disabled = false;
        go.textContent = 'I\'ve paid';
      });
    };

    setTimeout(function () { input.focus(); }, 200);
  }

  /* ---------------- the support panel (free downloads) --------------- */

  var SKIP_KEY = 'hz-skip-support';

  function skipSupport() {
    try { return localStorage.getItem(SKIP_KEY) === '1'; } catch (e) { return false; }
  }

  function openSupport(link) {
    var name = link.dataset.name || '';
    var overlay = el('div', 'hz-overlay' + (pageIsLight() ? ' hz-light' : ''));
    var modal = el('div', 'hz-modal');
    var wrap = el('div', 'hz-wrap');

    // Rebuild the original link as a real anchor so the download behaves normally.
    var go = document.createElement('a');
    go.className = 'hz-btn hz-dl';
    go.textContent = link.dataset.goLabel || 'Continue to download';
    go.href = link.getAttribute('href');
    if (link.getAttribute('target')) go.target = link.getAttribute('target');
    if (link.getAttribute('rel')) go.rel = link.getAttribute('rel');
    if (link.hasAttribute('download')) go.setAttribute('download', link.getAttribute('download') || '');

    wrap.innerHTML =
      '<button class="hz-x" aria-label="Close">&times;</button>' +
      '<h3>' + (name ? name + ' is free' : 'This one is free') + '</h3>' +
      '<p class="hz-sub">No price, no catch.</p>' +
      '<p class="hz-support-note">I make these on my own in my spare time. The download is yours ' +
        'either way &mdash; but if you want to chip in a couple of euros, it goes straight back ' +
        'into the next one.</p>' +
      '<a class="hz-btn hz-tip" href="' + CONFIG.revolutUrl + '" target="_blank" rel="noopener">' +
        'Support me &mdash; any amount</a>';

    wrap.appendChild(go);

    var skip = el('button', 'hz-skip', 'No thanks, take me to the download');
    skip.type = 'button';
    wrap.appendChild(skip);

    var remember = el('label', 'hz-remember',
      '<input type="checkbox"> Don\'t ask me again on this device');
    wrap.appendChild(remember);

    modal.appendChild(wrap);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('hz-on'); });

    function remember_choice() {
      if (remember.querySelector('input').checked) {
        try { localStorage.setItem(SKIP_KEY, '1'); } catch (e) {}
      }
    }

    go.addEventListener('click', function () {
      remember_choice();
      setTimeout(function () { close(overlay); }, 120);
    });

    skip.onclick = function () {
      remember_choice();
      close(overlay);
      go.click();
    };

    wrap.querySelector('.hz-x').onclick = function () { remember_choice(); close(overlay); };
    overlay.onclick = function (e) { if (e.target === overlay) { remember_choice(); close(overlay); } };
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { close(overlay); document.removeEventListener('keydown', esc); }
    });
  }

  /* ---------------- the download panel (hosted files) ---------------- */

  function openDownload(btn) {
    var files;
    try { files = JSON.parse(btn.dataset.files || '[]'); } catch (e) { files = []; }
    files = files.filter(function (f) { return f && (f.url || (f.parts && f.parts.length)); });
    if (!files.length) { console.warn('[hz] no files for', btn.dataset.name); return; }

    var name = btn.dataset.name || 'this game';
    var mine = guessOS();
    var overlay = el('div', 'hz-overlay' + (pageIsLight() ? ' hz-light' : ''));
    var modal = el('div', 'hz-modal');
    var wrap = el('div', 'hz-wrap');
    modal.appendChild(wrap);
    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    requestAnimationFrame(function () { overlay.classList.add('hz-on'); });

    function shut() { close(overlay); }
    overlay.onclick = function (e) { if (e.target === overlay) shut(); };
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { shut(); document.removeEventListener('keydown', esc); }
    });

    /* --- step 1: pick a build --- */
    function pick() {
      var html =
        '<button class="hz-x" aria-label="Close">&times;</button>' +
        '<h3>Download ' + name + '</h3>' +
        '<p class="hz-sub">Free &mdash; straight from here, no other site.</p>';
      wrap.innerHTML = html;

      files.forEach(function (f) {
        var meta = OS_META[f.os] || { label: f.label || 'Download', ico: '\u2193' };
        var multi = !!(f.parts && f.parts.length);
        var a = document.createElement(multi ? 'button' : 'a');
        a.className = 'hz-file' + (f.os && f.os === mine ? ' hz-rec' : '');
        if (multi) {
          a.type = 'button';
        } else {
          a.href = directUrl(f.url);
          a.setAttribute('download', '');
          /* Same-origin files download in place. Cross-origin hosts ignore the
             download attribute and would navigate the page away, so those are
             fetched in a throwaway tab instead. */
          if (!sameOrigin(a.href)) { a.target = '_blank'; a.rel = 'noopener'; }
        }
        a.innerHTML =
          '<span class="hz-file-ico">' + meta.ico + '</span>' +
          '<span class="hz-file-txt"><b>' + (f.label || meta.label) + '</b>' +
          '<span>' + (f.size ? f.size : '') +
          (f.os && f.os === mine ? (f.size ? ' &middot; ' : '') + 'your system' : '') + '</span></span>';
        a.addEventListener('click', function () {
          if (multi) { transfer(f); }
          else { setTimeout(function () { started(f); }, 150); }
        });
        wrap.appendChild(a);
      });

      if (!files.some(function (f) { return f.os === mine; }) && mine) {
        wrap.appendChild(el('p', 'hz-warn',
          'No ' + ((OS_META[mine] || {}).label || 'build for your system') + ' build yet &mdash; ' +
          'these are the ones that exist so far.'));
      }
      wrap.querySelector('.hz-x').onclick = shut;
    }

    /* --- step 1b: a split build, put back together as it arrives --- */
    function transfer(f) {
      var ctrl = window.AbortController ? new AbortController() : null;
      wrap.innerHTML =
        '<h3>' + (f.label || '') + ' build</h3>' +
        '<p class="hz-sub">' + name + '</p>' +
        '<div class="hz-bar"><i></i></div>' +
        '<div class="hz-prog"><span class="hz-pct">Starting&hellip;</span>' +
        '<span class="hz-amt"></span></div>' +
        '<p class="hz-warn">This build is delivered in ' + f.parts.length +
          ' parts and joined back together here. Keep this tab open until it finishes.</p>';
      var cancel = el('button', 'hz-skip', 'Cancel');
      cancel.type = 'button';
      cancel.onclick = function () { if (ctrl) ctrl.abort(); pick(); };
      wrap.appendChild(cancel);

      var bar = wrap.querySelector('.hz-bar i');
      var pct = wrap.querySelector('.hz-pct');
      var amt = wrap.querySelector('.hz-amt');

      fetchParts(f, function (done, total) {
        if (total) {
          var p = Math.min(100, Math.round(done / total * 100));
          bar.style.width = p + '%';
          pct.textContent = p + '%';
        } else {
          pct.textContent = 'Downloading\u2026';
        }
        amt.textContent = fmtMB(done) + (total ? ' of ' + fmtMB(total) : '');
      }, ctrl && ctrl.signal)
      .then(function () { started(f); })
      .catch(function (e) {
        /* only an explicit cancel goes back quietly; everything else is shown */
        if (e && e.name === 'AbortError' && ctrl && ctrl.signal.aborted) { pick(); return; }
        wrap.innerHTML =
          '<button class="hz-x" aria-label="Close">&times;</button>' +
          '<h3>Download failed</h3>' +
          '<p class="hz-sub">' + (f.label || '') + ' &mdash; ' + name + '</p>' +
          '<p class="hz-warn">' + String(e && e.message || e) +
            '. Your connection may have dropped. Try again' +
            (btn.dataset.fallback ? ', or get it from the <a href="' + btn.dataset.fallback +
              '" target="_blank" rel="noopener" style="color:inherit">itch.io mirror</a>' : '') +
            '.</p>';
        var again = el('button', 'hz-btn hz-dl', 'Try again');
        again.type = 'button';
        again.onclick = function () { transfer(f); };
        wrap.appendChild(again);
        wrap.querySelector('.hz-x').onclick = shut;
      });
    }

    /* --- step 2: download running, show what to do with it --- */
    function started(f) {
      /* Count the download. analytics.js may not be loaded, or counting may
         be switched off, so this is optional by design. */
      try {
        if (window.hzTrack) window.hzTrack('download', { project: name, os: f.os || '' });
      } catch (e) {}
      var list = steps(f).map(function (t) { return '<li>' + t + '</li>'; }).join('');
      wrap.innerHTML =
        '<button class="hz-x" aria-label="Close">&times;</button>' +
        '<div style="text-align:center;margin-bottom:4px"><div class="hz-tick">&#10003;</div></div>' +
        '<h3 style="text-align:center">Download started</h3>' +
        '<p class="hz-sub" style="text-align:center">' + name + ' &mdash; ' +
          (f.label || (OS_META[f.os] || {}).label || '') + (f.size ? ' &middot; ' + f.size : '') + '</p>' +
        '<ol class="hz-steps">' + list + '</ol>' +
        '<p class="hz-warn">Nothing happening? Check your browser\'s downloads, ' +
          'or <a href="' + directUrl(f.url) + '" download target="_blank" rel="noopener" ' +
          'style="color:inherit">start it again</a>.' +
          (btn.dataset.fallback ? ' Still stuck? <a href="' + btn.dataset.fallback +
            '" target="_blank" rel="noopener" style="color:inherit">mirror on itch.io</a>.' : '') +
          '</p>' +
        '<a class="hz-btn hz-tip" href="' + CONFIG.revolutUrl + '" target="_blank" rel="noopener">' +
          'Support me &mdash; any amount</a>';
      var x = el('button', 'hz-skip', 'Close');
      x.type = 'button';
      x.onclick = shut;
      wrap.appendChild(x);
      wrap.querySelector('.hz-x').onclick = shut;
    }

    if (files.length === 1 && !(files[0].parts && files[0].parts.length)) {
      // one build only: start it immediately, no pointless menu
      var only = files[0];
      var a = document.createElement('a');
      a.href = directUrl(only.url);
      a.setAttribute('download', '');
      if (!sameOrigin(a.href)) { a.target = '_blank'; a.rel = 'noopener'; }
      document.body.appendChild(a);
      a.click();
      a.remove();
      started(only);
    } else {
      pick();
    }
  }

  /* ---------------- wire up the page --------------------------------- */

  document.addEventListener('click', function (e) {
    var buy = e.target.closest('.hz-buy');
    if (buy) {
      e.preventDefault();
      openBuy(buy.dataset.game, buy);
      return;
    }
    var get = e.target.closest('.hz-get');
    if (get) {
      e.preventDefault();
      openDownload(get);
      return;
    }
    var free = e.target.closest('.hz-free');
    if (free && free.getAttribute('href') && !skipSupport()) {
      e.preventDefault();
      openSupport(free);
      return;
    }
    var support = e.target.closest('.hz-support');
    if (support && (!support.href || support.getAttribute('href') === '#')) {
      e.preventDefault();
      window.open(CONFIG.revolutUrl, '_blank', 'noopener');
    }
  });

  // Fill in prices on any button that asks for it: <button class="hz-buy" data-game="x" data-price-label></button>
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('.hz-buy[data-price-label]').forEach(function (b) {
      var g = CONFIG.games[b.dataset.game];
      if (g) b.textContent = 'Buy — ' + g.price + ' ' + (g.currency === 'EUR' ? '€' : g.currency);
    });
  });
})();

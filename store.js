/**
 * Haz33mn_Dev — buy / download widget
 *
 * Add to your page, just before </body>:
 *     <script src="store.js"></script>
 *
 * Then mark up your buttons:
 *     <button class="hz-buy" data-game="last-stop">Buy — €3</button>
 *     <a class="hz-free" href="downloads/game.zip" download>Download</a>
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
  .hz-light .hz-input{border-color:rgba(0,0,0,.2);background:rgba(0,0,0,.03)}`;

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

  /* ---------------- wire up the page --------------------------------- */

  document.addEventListener('click', function (e) {
    var buy = e.target.closest('.hz-buy');
    if (buy) {
      e.preventDefault();
      openBuy(buy.dataset.game, buy);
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

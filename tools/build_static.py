#!/usr/bin/env python3
"""Regenerate the parts of index.html that search engines read without running JS.

The live page builds its project cards from content.json in the browser. Crawlers
index the HTML they are served first, so the static copy below must match
content.json or search engines see stale content. Run this after editing
content.json:  python3 tools/build_static.py
"""
import json, re, pathlib, html

root = pathlib.Path(__file__).resolve().parent.parent
data = json.loads((root / "content.json").read_text(encoding="utf-8"))
page = (root / "index.html").read_text(encoding="utf-8")
SITE = "https://haz33mn.is-a.dev/"

def esc(s):
    return html.escape(str(s or ""), quote=True)

# ---- static project cards (what a crawler sees before any JS runs) ----
cards = []
for p in data.get("projects", []):
    out = p.get("status") == "out"
    pill = '<span class="pill%s">%s</span>' % (
        " out" if out else "",
        esc(p.get("statusLabel") or ("Out now" if out else "In dev")))
    hosted = [f for f in p.get("files", []) if f.get("url") or f.get("parts")]
    if hosted:
        action = '<span class="dl">Download</span>'
    elif p.get("link"):
        action = '<a class="dl" href="%s" target="_blank" rel="noopener">%s</a>' % (
            esc(p["link"]), esc(p.get("linkLabel") or "Download"))
    else:
        action = '<span class="dl soon">%s</span>' % esc(p.get("linkLabel") or "Download soon")
    cards.append(
        '      <div class="card">\n'
        '        <div class="card-top"><h3>%s</h3>%s</div>\n'
        '        <p>%s</p>\n'
        '        <div class="engine">%s</div>\n'
        '        <div class="dl-row"><span class="tag-free">Free</span>%s</div>\n'
        '      </div>' % (esc(p.get("title")), pill, esc(p.get("description")),
                          esc(p.get("engine")), action))

# ---- JSON-LD so search engines can read the catalogue as data ----
games = []
for i, p in enumerate(data.get("projects", []), 1):
    systems = sorted({f["os"].capitalize() for f in p.get("files", []) if f.get("os")}) or ["Windows"]
    # a tool is not a game; telling search engines otherwise is simply wrong data
    is_tool = p.get("kind") == "tool"
    game = {
        "@type": "SoftwareApplication" if is_tool else "VideoGame",
        "name": p.get("title"),
        "description": p.get("description"),
        "author": {"@type": "Organization", "name": "Haz33mn_Dev"},
        "publisher": {"@type": "Organization", "name": "Haz33mn_Dev"},
        "operatingSystem": systems,
        "applicationCategory": "MultimediaApplication" if is_tool else "Game",
        "offers": {"@type": "Offer", "price": p.get("price") or "0",
                   "priceCurrency": "EUR", "availability":
                   "https://schema.org/InStock" if p.get("status") == "out"
                   else "https://schema.org/PreOrder"},
    }
    hosted = [f for f in p.get("files", []) if f.get("url") or f.get("parts")]
    if hosted:
        game["downloadUrl"] = SITE
    elif p.get("link"):
        game["sameAs"] = p["link"]
    games.append({"@type": "ListItem", "position": i, "item": game})

ld = {
    "@context": "https://schema.org",
    "@graph": [
        {"@type": "Organization", "@id": SITE + "#studio", "name": "Haz33mn_Dev",
         "url": SITE, "logo": SITE + "icon.png",
         "description": data.get("about", ""),
         "sameAs": ["https://haz33mn.itch.io"]},
        {"@type": "WebSite", "url": SITE, "name": data.get("site", {}).get("title", "Haz33mn_Dev"),
         "publisher": {"@id": SITE + "#studio"}},
        {"@type": "ItemList", "name": "Games and tools by Haz33mn_Dev",
         "numberOfItems": len(games), "itemListElement": games},
    ],
}
ld_block = ('<script type="application/ld+json">\n'
            + json.dumps(ld, indent=2, ensure_ascii=False) + "\n</script>")

def swap(text, marker, body):
    pat = re.compile(r"(<!-- %s:start -->).*?(<!-- %s:end -->)" % (marker, marker), re.S)
    if not pat.search(text):
        raise SystemExit("marker %r not found in index.html" % marker)
    return pat.sub(lambda m: m.group(1) + "\n" + body + "\n" + m.group(2), text)

# ---- cache-bust store.js so a changed script is never served from cache ----
import hashlib
ver = hashlib.sha256((root / "store.js").read_bytes()).hexdigest()[:8]
page = swap(page, "storejs", '<script src="store.js?v=%s"></script>' % ver)
aver = hashlib.sha256((root / "analytics.js").read_bytes()).hexdigest()[:8]
page = swap(page, "analyticsjs", '<script src="analytics.js?v=%s"></script>' % aver)

page = swap(page, "cards", "\n".join(cards))
page = swap(page, "jsonld", ld_block)
(root / "index.html").write_text(page, encoding="utf-8")
print("rebuilt %d static cards and JSON-LD for %d games; store.js version %s" % (len(cards), len(games), ver))

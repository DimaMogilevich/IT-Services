"""Build the multilingual site from src/template.html + src/i18n/*.json.

Usage:  python build.py
Output: index.html (Hebrew, primary), en/index.html, ru/index.html, pt/index.html
        + sitemap.xml and robots.txt when src/site.json has a site_url.

Edit text in src/i18n/<lang>.json and structure in src/template.html, then run this
script. Never edit the generated index.html files by hand: they are overwritten.
"""
import html
import json
import re
import sys
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
ORDER = ["he", "en", "ru", "pt"]          # menu order; Hebrew is primary (site root)
X_DEFAULT = "en"                           # fallback for visitors whose language we don't have

FONT_PRELOADS = {
    "he": ["heebo-hebrew.woff2", "heebo-latin.woff2"],
    "en": ["heebo-latin.woff2"],
    "ru": ["onest-cyrillic.woff2", "heebo-latin.woff2"],
    "pt": ["heebo-latin.woff2", "heebo-latin-ext.woff2"],
}


def esc(s):
    return html.escape(str(s), quote=True)


LEGAL_PAGES = {"privacy": "privacy_link", "accessibility": "access_link"}   # file name -> title key


def rel(from_lang, to_lang, langs, page="index.html"):
    """Relative link from one language page to another (works on GitHub Pages and from disk)."""
    up = "../" if langs[from_lang]["path"] else ""
    return f"{up}{langs[to_lang]['path']}{page}"


def lang_menu(code, langs, page="index.html"):
    items = []
    for c in ORDER:
        o = langs[c]
        cur = ' aria-current="page" class="current"' if c == code else ""
        items.append(
            f'            <li><a href="{rel(code, c, langs, page)}" hreflang="{o["hreflang"]}" lang="{o["lang"]}"{cur}>'
            f'<span class="lm-code">{o["lang_code"]}</span><span class="lm-name">{esc(o["lang_native"])}</span></a></li>')
    return "\n".join(items)


def fill(tpl, values, label, problems):
    out = re.sub(r"\{\{(\w+)\}\}", lambda m: values.get(m.group(1), m.group(0)), tpl)
    left = re.findall(r"\{\{\w+\}\}", out)
    if left:
        problems.append(f"{label}: unfilled placeholders {sorted(set(left))}")
    if "—" in out or "–" in out:
        problems.append(f"{label}: contains a long dash (rule: use ' - ')")
    return out


def main():
    template = (SRC / "template.html").read_text(encoding="utf-8")
    page_tpl = (SRC / "page.html").read_text(encoding="utf-8")
    site = json.loads((SRC / "site.json").read_text(encoding="utf-8"))
    base = site.get("site_url", "").strip()
    if base and not base.endswith("/"):
        base += "/"
    langs = {code: json.loads((SRC / "i18n" / f"{code}.json").read_text(encoding="utf-8")) for code in ORDER}

    problems = []
    for code in ORDER:
        d = langs[code]
        root = "../" if d["path"] else ""
        tpl = template
        if not base:
            # No public address yet: drop tags that require absolute URLs
            tpl = "\n".join(l for l in tpl.splitlines() if "{{canonical}}" not in l)

        values = {k: esc(v) for k, v in d.items() if isinstance(v, str)}
        values["root"] = root
        # WhatsApp deep link: number (digits only) + pre-filled message
        wa_num = re.sub(r"\D", "", d.get("wa_number", ""))
        values["wa_href"] = esc("https://wa.me/" + wa_num + "?text=" + urllib.parse.quote(d.get("wa_msg", "")))
        values["form_key"] = esc(site.get("web3forms_access_key", "").strip())
        values["form_from"] = esc("Website " + d["lang_code"])
        values["canonical"] = esc(base + d["path"]) if base else ""
        if base:
            og = esc(base + "assets/og.png")
            values["og_image_tags"] = (
                f'  <meta property="og:image" content="{og}">\n'
                f'  <meta property="og:image:width" content="1200">\n'
                f'  <meta property="og:image:height" content="630">\n'
                f'  <meta property="og:image:alt" content="{esc(d["brand_name"])} - {esc(d["brand_tag"])}">\n'
                f'  <meta name="twitter:card" content="summary_large_image">\n'
                f'  <meta name="twitter:image" content="{og}">'
            )
        else:
            values["og_image_tags"] = "  <!-- og:image: set site_url in src/site.json and add assets/og.png -->"

        if base:
            ld = {
                "@context": "https://schema.org",
                "@type": "ProfessionalService",
                "name": d["brand_name"],
                "description": d["meta_description"],
                "url": base + d["path"],
                "email": "dimamogilevich@gmail.com",
                "inLanguage": d["lang"],
                "areaServed": [
                    {"@type": "Country", "name": "Israel"},
                    {"@type": "Country", "name": "Portugal"},
                    "Worldwide",
                ],
                "availableLanguage": ["he", "en", "ru", "pt"],
                "serviceType": ["IT support", "Microsoft 365", "Active Directory",
                                "Cloud", "Information security", "Automation"],
                "provider": {"@type": "Person", "name": d["brand_name"]},
            }
            values["jsonld"] = '  <script type="application/ld+json">' + json.dumps(ld, ensure_ascii=False) + "</script>"
        else:
            values["jsonld"] = "  <!-- JSON-LD: set site_url in src/site.json and rebuild -->"

        if base:
            links = [f'  <link rel="alternate" hreflang="{langs[c]["hreflang"]}" href="{esc(base + langs[c]["path"])}">' for c in ORDER]
            links.append(f'  <link rel="alternate" hreflang="x-default" href="{esc(base + langs[X_DEFAULT]["path"])}">')
            values["hreflang_links"] = "\n".join(links)
        else:
            values["hreflang_links"] = "  <!-- hreflang/canonical: set site_url in src/site.json and rebuild -->"

        values["font_preloads"] = "\n".join(
            f'  <link rel="preload" href="{root}assets/fonts/{f}" as="font" type="font/woff2" crossorigin>'
            for f in FONT_PRELOADS[code])

        values["lang_menu"] = lang_menu(code, langs)
        # keep each price chunk ("10 hours: 2,300 ₪") on one line; chunks are separated by " · "
        for k in [k for k in values if k.endswith("_price")]:
            values[k] = '<span class="sep"> · </span>'.join(f'<span class="nw">{part}</span>' for part in values[k].split(" · "))

        rows = []
        for s in d["services"]:
            rows.append(
                f'          <div class="svc-row" role="row" id="{s["id"]}">\n'
                f'            <div class="svc-name" role="cell"><svg class="icon"><use href="#{s["icon"]}"/></svg><h3>{esc(s["name"])}</h3></div>\n'
                f'            <p role="cell">{esc(s["pain"])}</p>\n'
                f'            <p class="svc-get" role="cell"><span class="get-label">{esc(d["svc_col_get"])}: </span>{esc(s["get"])}</p>\n'
                f'          </div>')
        values["svc_rows"] = "\n".join(rows)

        cards = []
        for pk in d["packages"]:
            gets = "".join(f"<li>{esc(g)}</li>" for g in pk["gets"])
            cards.append(
                f'          <article class="package">\n'
                f'            <h3>{esc(pk["name"])}</h3>\n'
                f'            <p class="pk-for">{esc(pk["for"])}</p>\n'
                f'            <ul>{gets}</ul>\n'
                f'            <div class="pk-foot"><p class="price">{esc(pk["price"])}</p>'
                f'<a class="btn btn-ghost" href="#contact" data-topic="{esc(pk["name"])}">{esc(d["pk_cta"])}</a></div>\n'
                f'          </article>')
        values["package_cards"] = "\n".join(cards)

        exs = []
        for ex in d["examples"]:
            exs.append(
                f'          <article class="example">\n'
                f'            <h3>{esc(ex["title"])}</h3>\n'
                f'            <dl>\n'
                f'              <div><dt>{esc(d["ex_l_problem"])}</dt><dd>{esc(ex["problem"])}</dd></div>\n'
                f'              <div><dt>{esc(d["ex_l_done"])}</dt><dd>{esc(ex["done"])}</dd></div>\n'
                f'              <div class="ex-result"><dt>{esc(d["ex_l_result"])}</dt><dd>{esc(ex["result"])}</dd></div>\n'
                f'            </dl>\n'
                f'          </article>')
        values["example_items"] = "\n".join(exs)

        values["faq_items"] = "\n".join(
            f'          <details class="faq-item"><summary>{esc(f["q"])}</summary><p>{esc(f["a"])}</p></details>'
            for f in d["faq"])

        values["topic_options"] = "\n".join(f"              <option>{esc(t)}</option>" for t in d["topics"])
        values["js_strings"] = json.dumps(d["js"], ensure_ascii=False).replace("</", "<\\/")

        out = fill(tpl, values, code, problems)
        target = ROOT / d["path"] / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(out, encoding="utf-8", newline="\n")
        print(f"built {target.relative_to(ROOT)}")

        # Legal pages (privacy policy, accessibility statement) in the same language folder
        for page, title_key in LEGAL_PAGES.items():
            pv = dict(values)
            pv["page_title"] = esc(d[title_key][:1].upper() + d[title_key][1:])
            pv["page_body"] = (SRC / "legal" / code / f"{page}.html").read_text(encoding="utf-8")
            pv["lang_menu"] = lang_menu(code, langs, f"{page}.html")
            if base:
                pv["hreflang_links"] = "\n".join(
                    f'  <link rel="alternate" hreflang="{langs[c]["hreflang"]}" href="{esc(base + langs[c]["path"] + page + ".html")}">'
                    for c in ORDER)
            lt = ROOT / d["path"] / f"{page}.html"
            lt.write_text(fill(page_tpl, pv, f"{code}/{page}", problems), encoding="utf-8", newline="\n")
            print(f"built {lt.relative_to(ROOT)}")

    if base:
        urls = "\n".join(
            "  <url>\n"
            f"    <loc>{esc(base + langs[c]['path'])}</loc>\n"
            + "\n".join(f'    <xhtml:link rel="alternate" hreflang="{langs[o]["hreflang"]}" href="{esc(base + langs[o]["path"])}"/>' for o in ORDER)
            + f'\n    <xhtml:link rel="alternate" hreflang="x-default" href="{esc(base + langs[X_DEFAULT]["path"])}"/>\n'
            "  </url>" for c in ORDER)
        (ROOT / "sitemap.xml").write_text(
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n'
            f"{urls}\n</urlset>\n", encoding="utf-8")
        (ROOT / "robots.txt").write_text(f"User-agent: *\nAllow: /\n\nSitemap: {base}sitemap.xml\n", encoding="utf-8")
        print("built sitemap.xml, robots.txt")
    else:
        print("note: site_url is empty in src/site.json, so canonical/hreflang tags, sitemap.xml and robots.txt were skipped")

    if not site.get("web3forms_access_key", "").strip():
        print("note: web3forms_access_key is empty in src/site.json, so the forms fall back to opening the visitor's email app")

    if problems:
        print("\nPROBLEMS:\n  " + "\n  ".join(problems))
        sys.exit(1)


if __name__ == "__main__":
    main()

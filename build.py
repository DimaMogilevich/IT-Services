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


def rel(from_lang, to_lang, langs):
    """Relative link from one language page to another (works on GitHub Pages and from disk)."""
    up = "../" if langs[from_lang]["path"] else ""
    return f"{up}{langs[to_lang]['path']}index.html"


def main():
    template = (SRC / "template.html").read_text(encoding="utf-8")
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
        values["form_key"] = esc(site.get("web3forms_access_key", "").strip())
        values["form_from"] = esc("Website " + d["lang_code"])
        values["canonical"] = esc(base + d["path"]) if base else ""

        if base:
            links = [f'  <link rel="alternate" hreflang="{langs[c]["hreflang"]}" href="{esc(base + langs[c]["path"])}">' for c in ORDER]
            links.append(f'  <link rel="alternate" hreflang="x-default" href="{esc(base + langs[X_DEFAULT]["path"])}">')
            values["hreflang_links"] = "\n".join(links)
        else:
            values["hreflang_links"] = "  <!-- hreflang/canonical: set site_url in src/site.json and rebuild -->"

        values["font_preloads"] = "\n".join(
            f'  <link rel="preload" href="{root}assets/fonts/{f}" as="font" type="font/woff2" crossorigin>'
            for f in FONT_PRELOADS[code])

        items = []
        for c in ORDER:
            o = langs[c]
            cur = c == code
            items.append(
                f'            <li><a href="{rel(code, c, langs)}" hreflang="{o["hreflang"]}" lang="{o["lang"]}"'
                f'{" aria-current=\"page\" class=\"current\"" if cur else ""}>'
                f'<span class="lm-code">{o["lang_code"]}</span><span class="lm-name">{esc(o["lang_native"])}</span></a></li>')
        values["lang_menu"] = "\n".join(items)

        rows = []
        for s in d["services"]:
            rows.append(
                f'          <div class="svc-row" role="row" id="{s["id"]}">\n'
                f'            <div class="svc-name" role="cell"><svg class="icon"><use href="#{s["icon"]}"/></svg><h3>{esc(s["name"])}</h3></div>\n'
                f'            <p role="cell">{esc(s["pain"])}</p>\n'
                f'            <p class="svc-get" role="cell"><span class="get-label">{esc(d["svc_col_get"])}: </span>{esc(s["get"])}</p>\n'
                f'          </div>')
        values["svc_rows"] = "\n".join(rows)

        values["topic_options"] = "\n".join(f"              <option>{esc(t)}</option>" for t in d["topics"])
        values["js_strings"] = json.dumps(d["js"], ensure_ascii=False).replace("</", "<\\/")

        out = re.sub(r"\{\{(\w+)\}\}", lambda m: values.get(m.group(1), m.group(0)), tpl)

        left = re.findall(r"\{\{\w+\}\}", out)
        if left:
            problems.append(f"{code}: unfilled placeholders {sorted(set(left))}")
        if "—" in out or "–" in out:
            problems.append(f"{code}: contains a long dash (rule: use ' - ')")

        target = ROOT / d["path"] / "index.html"
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(out, encoding="utf-8", newline="\n")
        print(f"built {target.relative_to(ROOT)}")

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

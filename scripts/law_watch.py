#!/usr/bin/env python3
"""每月法規與驗廠標準「變動偵測」（不用 AI）。

做法：逐一打開下面的來源網頁，抓出頁面上的文章／公告連結，
跟上次記錄比對；新出現、而且標題含關鍵字的連結，列為「待確認」。
第一次執行只建立基準，不會報新項目。

輸出：
  data/law_watch_state.json  每個來源看過的連結（下次比對用）
  data/law_watch.json        最近一次結果與待確認清單（平台可讀）
  環境變數 GITHUB_OUTPUT     new_count、fail_count，給 workflow 決定要不要開 Issue
  law_watch_report.md        Issue 內文（繁中）

只用 Python 標準函式庫。不會寫入任何雲端，也不會發訊息。
"""
import datetime
import hashlib
import html
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATE = os.path.join(ROOT, "data", "law_watch_state.json")
OUT = os.path.join(ROOT, "data", "law_watch.json")
REPORT = os.path.join(ROOT, "law_watch_report.md")

# cat：labour 勞工、environment 環境、tax 稅務、WRAP、GRS、WSE、general 綜合
# all_new=True：官方網站，新連結不必過關鍵字就列出
SOURCES = [
    {"id": "mlvt", "name": "柬埔寨勞工部 MLVT", "cat": "labour", "url": "https://www.mlvt.gov.kh/", "all_new": True},
    {"id": "nssf", "name": "國家社會保障基金 NSSF", "cat": "labour", "url": "https://www.nssf.gov.kh/", "all_new": True,
     "alt": ["https://www.nssf.gov.kh/feed/", "https://www.nssf.gov.kh/en/", "https://www.nssf.gov.kh/news/"]},
    {"id": "moe", "name": "柬埔寨環境部 MOE", "cat": "environment", "url": "https://www.moe.gov.kh/", "all_new": True},
    {"id": "gdt", "name": "柬埔寨稅務總局 GDT", "cat": "tax", "url": "https://www.tax.gov.kh/en/", "all_new": True},
    {"id": "odc", "name": "Open Development Cambodia 法律", "cat": "general", "url": "https://data.opendevelopmentcambodia.net/en/laws_record",
     "alt": ["https://data.opendevelopmentcambodia.net/laws_record", "https://opendevelopmentcambodia.net/feed/", "https://opendevelopmentcambodia.net/"]},
    {"id": "dfdl", "name": "DFDL 法稅更新", "cat": "general", "url": "https://www.dfdl.com/insights/legal-and-tax-updates/"},
    {"id": "acclime", "name": "Acclime Cambodia 新聞", "cat": "general", "url": "https://cambodia.acclime.com/news/"},
    {"id": "kpmg", "name": "KPMG Cambodia", "cat": "general", "url": "https://kpmg.com/kh/en/insights.html"},
    {"id": "bfc", "name": "Better Work Cambodia", "cat": "labour", "url": "https://betterwork.org/cambodia/"},
    {"id": "wrap", "name": "WRAP 官網新聞", "cat": "WRAP", "url": "https://wrapcompliance.org/en/", "all_new": True,
     "alt": ["https://wrapcompliance.org/feed/", "https://wrapcompliance.org/news/", "https://wrapcompliance.org/"]},
    {"id": "te", "name": "Textile Exchange 新聞", "cat": "GRS", "url": "https://textileexchange.org/feed/",
     "alt": ["https://textileexchange.org/news/feed/", "https://textileexchange.org/news/"]},
]

KEYWORDS = [
    # 勞工
    "prakas", "minimum wage", "wage", "nssf", "social security", "pension", "labour", "labor",
    "overtime", "holiday", "seniority", "union", "strike", "dispute", "child", "forced",
    "occupational", "safety", "employment", "contract", "garment", "footwear", "textile",
    # 環境
    "environment", "eia", "waste", "wastewater", "emission", "chemical", "pollution", "burn",
    # 稅與投資
    "tax", "vat", "salary tax", "investment", "cdc", "sub-decree", "decree", "law on", "notification",
    # 驗廠標準
    "wrap", "grs", "rcs", "recycled", "standard", "certification", "materials matter", "woolworths", "big w",
    # 柬文常見字：ប្រកាស(Prakas) អនុក្រឹត្យ(sub-decree) ច្បាប់(law) សេចក្តីជូនដំណឹង(notice) ប្រាក់ឈ្នួល(wage)
    "ប្រកាស", "អនុក្រឹត្យ", "ច្បាប់", "សេចក្តីជូនដំណឹង", "ប្រាក់ឈ្នួល", "បុណ្យ",
]

SKIP_HREF = re.compile(r"^(#|mailto:|tel:|javascript:)|/(tag|category|author|page|login|wp-login|feed|search)/|\.(jpg|jpeg|png|gif|svg|css|js)(\?|$)", re.I)
UA = "Mozilla/5.0 (compatible; VRT-AC-Audit-law-watch/1.0; +https://github.com/saintdou-weng/ac-audit)"


class LinkParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self._href = None
        self._text = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            a = dict(attrs)
            self._href = a.get("href")
            self._text = [a.get("title") or ""]

    def handle_data(self, data):
        if self._href is not None:
            self._text.append(data)

    def handle_endtag(self, tag):
        if tag == "a" and self._href is not None:
            text = re.sub(r"\s+", " ", " ".join(self._text)).strip()
            self.links.append((self._href, text))
            self._href = None


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "en,km;q=0.8"})
    with urllib.request.urlopen(req, timeout=40) as r:
        raw = r.read(4_000_000)
        charset = r.headers.get_content_charset() or "utf-8"
    return raw.decode(charset, errors="replace")


def rss_links(page):
    out = []
    for m in re.finditer(r"<(item|entry)\b.*?</\1>", page, re.S | re.I):
        blk = m.group(0)
        t = re.search(r"<title[^>]*>(.*?)</title>", blk, re.S | re.I)
        l = re.search(r"<link[^>]*>(.*?)</link>", blk, re.S | re.I) or re.search(r"<link[^>]*href=\"([^\"]+)\"", blk, re.I)
        if t and l:
            title = re.sub(r"<!\[CDATA\[|\]\]>|<[^>]+>", "", t.group(1)).strip()
            out.append((l.group(1).strip(), title))
    return out


def extract(src, page, url=None):
    base = url or src["url"]
    if re.search(r"<(rss|feed)\b", page[:2000], re.I):
        links = rss_links(page)
    else:
        p = LinkParser()
        p.feed(page)
        links = p.links
    host = urllib.parse.urlparse(src["url"]).netloc.replace("www.", "")
    out = {}
    for href, text in links:
        if not href or SKIP_HREF.search(href):
            continue
        full = urllib.parse.urljoin(base, href).split("#")[0]
        u = urllib.parse.urlparse(full)
        if u.scheme not in ("http", "https"):
            continue
        same_site = u.netloc.replace("www.", "").endswith(host)
        is_doc = u.path.lower().endswith(".pdf")
        if not (same_site or is_doc):
            continue
        if full.rstrip("/") == base.rstrip("/"):
            continue
        title = html.unescape(text)[:200]
        if len(title) < 8 and not is_doc:  # 選單字（Home、About…）略過
            continue
        if full not in out or len(title) > len(out[full]):
            out[full] = title
    return out


def relevant(src, title, url):
    if src.get("all_new"):
        return True
    hay = (title + " " + urllib.parse.unquote(url)).lower()
    return any(k in hay for k in KEYWORDS)


def load(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def main():
    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).strftime("%Y-%m-%d")
    state = load(STATE, {"sources": {}})
    prev = load(OUT, {"candidates": []})
    candidates = prev.get("candidates", [])
    known = {c["url"] for c in candidates}
    status, new_items, baseline = [], [], []

    for src in SOURCES:
        st = state["sources"].setdefault(src["id"], {"seen": [], "fails": 0})
        links, errors, prev_url = {}, [], st.get("okUrl")
        for u in dict.fromkeys([prev_url or src["url"], src["url"]] + src.get("alt", [])):
            try:
                links = extract(src, fetch(u), u)
                if links:
                    st["okUrl"] = u
                    break
                errors.append("頁面沒有連結（可能要 JavaScript）")
            except Exception as e:  # noqa: BLE001 — 換下一個網址
                errors.append(str(e)[:80])
        if not links:
            e = "；".join(dict.fromkeys(errors))
            st["fails"] = st.get("fails", 0) + 1
            st["lastError"] = str(e)[:200]
            status.append({"id": src["id"], "name": src["name"], "ok": False, "error": st["lastError"], "fails": st["fails"]})
            continue
        seen = set(st.get("seen", []))
        first = not seen or (prev_url and prev_url != st["okUrl"])  # 換了網址就重建基準，避免整頁誤報
        fresh = [(u, t) for u, t in links.items() if u not in seen]
        if first:
            baseline.append(src["name"])
        else:
            for u, t in fresh:
                if relevant(src, t, u) and u not in known:
                    item = {
                        "id": "W-" + hashlib.sha1(u.encode()).hexdigest()[:10],
                        "found": today, "source": src["name"], "sourceId": src["id"],
                        "cat": src["cat"], "title": t or u, "url": u, "status": "待確認",
                    }
                    new_items.append(item)
                    known.add(u)
        st["seen"] = sorted(seen | set(links))[-3000:]
        st["fails"] = 0
        st["lastOk"] = today
        st.pop("lastError", None)
        status.append({"id": src["id"], "name": src["name"], "ok": True, "links": len(links), "new": len(fresh)})

    candidates = (new_items + candidates)[:300]
    state["checkedAt"] = today
    with open(STATE, "w", encoding="utf-8") as f:
        json.dump(state, f, ensure_ascii=False, indent=1)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({
            "checkedAt": today,
            "note": "程式自動偵測（非 AI），只列出來源網站新出現的公告連結，內容請點原文確認。",
            "sources": status,
            "newThisRun": [c["id"] for c in new_items],
            "candidates": candidates,
        }, f, ensure_ascii=False, indent=1)

    fails = [s for s in status if not s["ok"]]
    lines = [f"# 法規／驗廠標準 每月變動檢查 {today}", ""]
    if new_items:
        lines.append(f"## 🆕 新出現 {len(new_items)} 則，請點原文確認是否適用 VRT")
        for c in new_items:
            lines.append(f"- [{c['cat']}] {c['source']}｜[{c['title']}]({c['url']})")
        lines.append("")
    lines.append("## 來源檢查")
    for s in status:
        if s["ok"]:
            lines.append(f"- ✅ {s['name']}：{s['links']} 個連結")
        else:
            lines.append(f"- ⚠️ {s['name']}：讀不到（連續 {s['fails']} 次）— {s['error']}")
    if baseline:
        lines += ["", "第一次讀到的來源只建立基準，下個月起才會比對：" + "、".join(baseline)]
    lines += ["", "這是程式自動比對網站連結的結果，不是法律意見；標題多為原文（英文／柬文）。",
              "確認適用的項目，再加到 data/law_updates.json 或告訴 Claude 整理。"]
    with open(REPORT, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    # 連續 2 個月讀不到的來源才算要通知的異常，避免一次網路不穩就通知
    alert_fails = [s for s in fails if s["fails"] >= 2]
    gh = os.environ.get("GITHUB_OUTPUT")
    if gh:
        with open(gh, "a") as f:
            f.write(f"new_count={len(new_items)}\nfail_count={len(alert_fails)}\nall_failed={'true' if len(fails) == len(status) else 'false'}\n")
    print("\n".join(lines))
    return 0


if __name__ == "__main__":
    sys.exit(main())

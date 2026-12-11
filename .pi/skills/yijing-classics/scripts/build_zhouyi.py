#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
抓取维基文库《周易》六十四卦经文 → 本地 JSON/Markdown（公版原文，注明出处与版本）

数据源：zh.wikisource.org，页面 周易/<卦名>（MediaWiki API，converttitles 自动映射繁體标题）
许可：《周易》经文本身公版；Wikisource 整理本以 CC BY-SA 4.0 提供，引用请注明来源。
断点续跑：原始 wikitext 缓存在 <套件根>/.cache/yijing-classics/wikisource/，已存在不再联网；--force 重抓。
限速：联网请求后 sleep 1.5s；遇 429 按 4/10/20/40s 退避（Wikisource 对批量抓取很敏感）。

用法：
    python .pi/skills/yijing-classics/scripts/build_zhouyi.py            # 增量（用缓存）
    python .pi/skills/yijing-classics/scripts/build_zhouyi.py --force    # 全部重抓
之后务必跑：node .pi/skills/yijing-classics/scripts/test_zhouyi.mjs
"""
import json, re, sys, time, urllib.error, urllib.parse, urllib.request
from pathlib import Path

SKILL = Path(__file__).resolve().parents[1]
ROOT = Path(__file__).resolve().parents[4]  # .pi/skills/yijing-classics/scripts → 套件根
CACHE = ROOT / ".cache" / "yijing-classics" / "wikisource"
OUT_JSON = SKILL / "references" / "zhouyi-64.json"
OUT_MD = SKILL / "references" / "zhouyi-64.md"
API = "https://zh.wikisource.org/w/api.php"
UA = "bazi-skill-zhouyi/1.0 (personal local research copy; ~1 request per 1.5s)"

# 通行本（王弼注本）上下经次序
GUA = ["乾", "坤", "屯", "蒙", "需", "讼", "师", "比", "小畜", "履", "泰", "否", "同人", "大有",
       "谦", "豫", "随", "蛊", "临", "观", "噬嗑", "贲", "剥", "复", "无妄", "大畜", "颐", "大过",
       "坎", "离", "咸", "恒", "遁", "大壮", "晋", "明夷", "家人", "睽", "蹇", "解", "损", "益",
       "夬", "姤", "萃", "升", "困", "井", "革", "鼎", "震", "艮", "渐", "归妹", "丰", "旅", "巽",
       "兑", "涣", "节", "中孚", "小过", "既济", "未济"]
TITLE_MAP = {"遁": "遯", "蛊": "蠱", "兑": "兌", "剥": "剝", "离": "離", "晋": "晉", "损": "損",
             "颐": "頤", "既济": "既濟", "未济": "未濟", "归妹": "歸妹", "渐": "漸", "涣": "渙",
             "节": "節", "丰": "豐", "贲": "賁", "谦": "謙", "随": "隨", "讼": "訟", "师": "師",
             "临": "臨", "观": "觀", "复": "復", "大壮": "大壯", "小过": "小過", "大过": "大過"}
YAO = ["初九", "九二", "九三", "九四", "九五", "上九", "初六", "六二", "六三", "六四", "六五",
       "上六", "用九", "用六"]
# 爻位序（用九/用六排在六爻之后）
POS = {"初九": 0, "初六": 0, "九二": 1, "六二": 1, "九三": 2, "六三": 2, "九四": 3, "六四": 3,
       "九五": 4, "六五": 4, "上九": 5, "上六": 5, "用九": 6, "用六": 6}

FETCHED = []


def fetch(name: str, force=False) -> str:
    title = f"周易/{TITLE_MAP.get(name, name)}"
    key = CACHE / (title.replace("/", "_") + ".wikitext")
    if key.exists() and not force:
        return key.read_text(encoding="utf-8")
    FETCHED.append(name)
    q = urllib.parse.urlencode({"action": "query", "titles": title, "prop": "revisions",
                                "rvprop": "content", "rvslots": "main", "format": "json",
                                "formatversion": "2", "converttitles": "1", "redirects": "1"})
    req = urllib.request.Request(f"{API}?{q}", headers={"User-Agent": UA})
    for attempt in range(5):
        try:
            with urllib.request.urlopen(req, timeout=45) as r:
                data = json.loads(r.read().decode("utf-8"))
            break
        except urllib.error.HTTPError as e:
            if e.code != 429 or attempt == 4:
                raise
            wait = [4, 10, 20, 40][attempt]
            print(f"\n  429 限速，{wait}s 后重试 {title}", flush=True)
            time.sleep(wait)
    pages = data["query"]["pages"]
    if not pages or "missing" in pages[0]:
        raise RuntimeError(f"页面不存在：{title}")
    text = pages[0]["revisions"][0]["slots"]["main"]["content"]
    CACHE.mkdir(parents=True, exist_ok=True)
    key.write_text(text, encoding="utf-8")
    return text


def variant(s: str) -> str:
    """展开 MediaWiki 文字转换标记：-{乾}- → 乾；-{T|…}- / -{zh-hans:…}- → 丢整块。"""
    s = re.sub(r"-\{(?:T|zh|zh-hans|zh-hant|cf)\|[^}]*\}-", "", s)
    s = re.sub(r"-\{([^{}|]*)\|[^{}]*\}-", r"\1", s)
    s = re.sub(r"-\{([^{}]*)\}-", r"\1", s)
    return s


def strip_tags(s: str, variants: list) -> str:
    """去模板/链接/HTML。{{另|正文|另作}} 保留正文，另作记入 variants（异文不丢）。"""
    def tpl(m):
        name, _, rest = m.group(1).partition("|")
        args = [a.strip() for a in rest.split("|")] if rest else []
        name = name.strip().lower()
        if name == "另" and len(args) >= 2:
            variants.append({"正文": args[0], "另作": args[1]})
            return args[0]
        if name in ("tc", "lang", "c", "t", "note", "yn") and args:
            return args[0]
        return ""
    for _ in range(6):                                   # 模板可能嵌套
        s2 = re.sub(r"\{\{([^{}]*?)\}\}", tpl, s)
        if s2 == s:
            break
        s = s2
    s = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", s)
    s = re.sub(r"<ref[^>]*>.*?</ref>|<ref[^/>]*/>", "", s, flags=re.S)
    s = re.sub(r"<[^>]{0,200}>", "", s)
    for a, b in (("'''", ""), ("''", ""), ("&nbsp;", " "), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", '"')):
        s = s.replace(a, b)
    s = re.sub(r"[ \t]+", "", s)
    return variant(s).strip()


def parse(name: str, raw: str, zhname: str = "") -> dict:
    """只取经文层（蓝色 span 块）：卦辞 + 六爻爻辞；彖/象/文言等十翼内容不入。"""
    lines = [l.rstrip() for l in raw.splitlines()]
    start = next((i for i, l in enumerate(lines) if re.search(r"易\s*[經经]\s*[：:]", l)), 0)
    body, variants = [], []
    for l in lines[start + 1:]:
        if "color:blue" not in l and re.search(r"彖\s*曰|象\s*曰|文言|acas", l):
            break
        if "color:blue" not in l and re.match(r"^\*\s*'", l):
            break
        body.append(l)
    guaci, yaoci = "", {}
    heads = [h for h in (name, zhname, "習" + name, "坎" if name == "坎" else "") if h]
    pat = "(" + "|".join(YAO) + r")[：，,]\s*(.+)$"
    for l in body:
        t = strip_tags(re.sub(r"^[*#\s;]+", "", l), variants)
        if not t:
            continue
        m = re.match(pat, t)
        if m:
            yaoci.setdefault(m.group(1), re.sub(r"[：:]+$", "", m.group(2)))
        elif not guaci and len(t) <= 45 and "易經" not in t and not re.match(r"^.+下.+上$", t) \
                and (any(t.startswith(h) for h in heads) or "：" in t):
            guaci = t
    return {"卦辞": guaci, "爻辞": yaoci, "异文": variants, "经文行": len(body)}


def main():
    force = "--force" in sys.argv
    recs, errs = [], []
    for i, g in enumerate(GUA, 1):
        zh = TITLE_MAP.get(g, g)
        try:
            p = parse(g, fetch(g, force), zh)
            recs.append({"序": i, "卦名": g, "页面": f"周易/{zh}",
                         "url": "https://zh.wikisource.org/wiki/" + urllib.parse.quote(f"周易/{zh}"), **p})
            print(f"[{i:02d}/64] {g:　<3} 卦辞{len(p['卦辞'])}字 爻{len(p['爻辞'])} 异文{len(p['异文'])}", flush=True)
            if len(p["爻辞"]) not in (6, 7):
                errs.append((g, f"爻数={len(p['爻辞'])} keys={list(p['爻辞'])}"))
            if not p["卦辞"] or len(p["卦辞"]) > 45:
                errs.append((g, f"卦辞异常：{p['卦辞'][:50]}"))
        except Exception as e:
            errs.append((g, f"抓取/解析失败：{e}"))
            print(f"[{i:02d}/64] {g} FAIL", flush=True)
        if FETCHED and FETCHED[-1] == g:
            time.sleep(1.5)
    print()
    out = {"source": "维基文库 zh.wikisource.org《周易》各卦页面",
           "license": "《周易》经文属公版；Wikisource 整理本以 CC BY-SA 4.0 提供，引用请注明来源与版本。",
           "retrieved_at": time.strftime("%Y-%m-%dT%H:%M:%S%z"),
           "edition": "通行本王弼注本经序（上经三十、下经三十四）；仅经文（卦辞+爻辞，乾坤含用九/用六），不含十翼",
           "count": len(recs), "gua": recs}
    OUT_JSON.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    L = ["# 《周易》六十四卦经文（卦辞 + 爻辞）", "",
         f"> 来源：[维基文库《周易》](https://zh.wikisource.org/wiki/周易) 各卦页面，抓取于 {out['retrieved_at']}。",
         f"> 版本口径：{out['edition']}。",
         "> 许可：经文属公版；Wikisource 整理本以 CC BY-SA 4.0 提供，引用请注明来源。",
         "> 本文件由 `scripts/build_zhouyi.py` 生成，请勿手改；原始 wikitext 见 `.cache/yijing-classics/wikisource/`。",
         "> 引用前先跑 `node scripts/test_zhouyi.mjs`（与排盘引擎的卦画逐爻互校）。", ""]
    for r in recs:
        L += [f"## {r['序']:02d} {r['卦名']}", "", f"- 卦辞：{r['卦辞'] or '（未取到）'}"]
        for k in sorted(r["爻辞"], key=lambda k: POS.get(k, 9)):
            L.append(f"- {k}：{r['爻辞'][k]}")
        for v in r.get("异文", []):
            L.append(f"  - 异文：正文作「{v['正文']}」，另作「{v['另作']}」")
        L.append("")
    OUT_MD.write_text("\n".join(L), encoding="utf-8")
    print(f"written: {OUT_JSON}\n         {OUT_MD}")
    if errs:
        print(f"\n需人工核对 {len(errs)} 项：")
        for g, e in errs:
            print(f"  - {g}: {e}")
        sys.exit(1)
    print("全部 64 卦解析正常。")


main()

#!/usr/bin/env python3
"""生成 2027年第1季《重大的启示预言》离线审查版单页 HTML（导言 + 指定课次）。

完全复用 tools/q4/ 的配色、排版、字体子集引擎、经文弹窗、打卡勾选与笔记交互，
不修改线上网站（index.html / site/ / data/）任何文件。

用法：
  python tools/q271/render_q271.py 0 1        # 生成本季导言 + 第1课离线 HTML
  python tools/q271/render_q271.py --missing-zhlit 0 1   # 仅列出缺失中文直译的经节
"""
import datetime
import importlib
import json
import os
import re
import subprocess
import sys

Q271 = os.path.dirname(os.path.abspath(__file__))
Q4 = os.path.normpath(os.path.join(Q271, '..', 'q4'))
ROOT = os.path.normpath(os.path.join(Q271, '..', '..'))
OUT = os.path.join(ROOT, 'lessons', '2027-Q1')

if not os.environ.get('Q4_WORK'):
    os.environ['Q4_WORK'] = os.path.join(Q4, '.work')

sys.path.insert(0, Q271)
sys.path.insert(0, os.path.join(Q271, 'data'))
sys.path.insert(0, Q4)

import bible
import done_ui
import lamb
import gen_yw_ss
import intro_q271
import q271_svg

Q_START = datetime.date(2026, 12, 26)   # 2027 Q1 第1课安息日下午
DAYS = gen_yw_ss.DAYS
DAYNAMES = dict(DAYS)
WEEKDAY_OF = {'sun': '星期日', 'mon': '星期一', 'tue': '星期二', 'wed': '星期三', 'thu': '星期四', 'fri': '星期五'}
WEEKDAY = {'六': '安息日', '导言': '安息日', '日': '星期日', '一': '星期一', '二': '星期二', '三': '星期三', '四': '星期四', '五': '星期五', '总结': '本课'}

REF_RE = re.compile(r'（([^（）<>]{1,28}?(?:\d+[:：]\d|原文第|\d+章|\d+篇)[^（）<>]{0,12}?)）')
def fmt(s):
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'(?<![*\w])\*([^*\n]+?)\*(?!\*)', r'<i class="tr">\1</i>', s)
    def wrap_ref(m):
        inner = m.group(1)
        # 仅把纯经文/页码出处包成 .ref；含长解释语句的括号保持普通正文，由 bible.Linker 自动识别其中经文
        if len(inner) > 28 or re.search(r'[，。！？]|例如|象征|指|可见|称为|意为', inner):
            return m.group(0)
        return f'<span class="ref">（{inner}）</span>'
    return REF_RE.sub(wrap_ref, s)


def md(d):
    return f'{d.month}月{d.day}日'


def dates_for(no):
    s = Q_START + datetime.timedelta(days=7 * (no - 1))
    return [s + datetime.timedelta(days=i) for i in range(7)]


def qnest(t):
    return t.replace('“', '‘').replace('”', '’')


def egw(q, cite):
    return (f'<div class="egw"><span class="k">怀著亮光</span><blockquote>“{fmt(q)}”</blockquote>'
            f'<cite>{fmt(cite)}</cite></div>')


def lens(title, inner):
    return f'<div class="lens">\n<h3>{title}</h3>\n{inner}\n</div>'


def blocks(items):
    out = []
    for it in items:
        if isinstance(it, str):
            out.append(f'<p>{fmt(it)}</p>')
        elif it[0] in ('ul', 'ol'):
            lis = ''.join(f'<li>{fmt(x)}</li>' for x in it[1])
            out.append(f'<{it[0]}>{lis}</{it[0]}>')
        elif it[0] == 'table':
            th = ''.join(f'<th>{h}</th>' for h in it[1])
            rows = ''.join('<tr>' + ''.join(f'<td>{fmt(c)}</td>' for c in r) + '</tr>' for r in it[2])
            out.append(f'<div class="tbl"><table><thead><tr>{th}</tr></thead><tbody>{rows}</tbody></table></div>')
        elif it[0] == 'egw':
            out.append(egw(it[1], it[2]))
        elif it[0] == 'svg':
            _, skey, stitle, scap = it
            out.append(
                f'<figure class="qfig"><figcaption class="qfig-t">{fmt(stitle)}</figcaption>'
                f'{q271_svg.get_svg(skey)}<p class="qfig-c">{fmt(scap)}</p></figure>'
            )
        else:
            raise ValueError(it)
    return '\n'.join(out)


def render_day(no, i, d):
    key = d['key']
    dt = md(dates_for(no)[i])
    parts = []
    parts.append(lens('核心概述', f'<div class="prose">{blocks(d["core"])}</div>'))
    X = '<span class="x">↔</span>'
    pair_items = []
    for p in d['pairs']:
        if isinstance(p, dict):
            kind_lbl = p.get('tag') or '经文对碰'
            refs_html = X.join(fmt(x.strip()) for x in p['refs'].split('↔'))
            vs_html = ''.join(
                f'<div class="pq-v"><span class="pq-vc">{fmt(vref)}</span><span class="pq-vt">{fmt(vtxt)}</span></div>'
                for vref, vtxt in p['verses']
            )
            pair_items.append(
                f'<li class="pcard">'
                f'<div class="pq-top"><span class="pq-tag">{kind_lbl}</span><span class="pq-r">{refs_html}</span></div>'
                f'<p class="pq-h">{fmt(p["q"])}</p>'
                f'<div class="pq-vs">{vs_html}</div>'
                f'<p class="pq-go"><span class="pq-ar" aria-hidden="true">→</span><span>{fmt(p["point"])}</span></p>'
                f'</li>'
            )
        else:
            a, b = p
            pair_items.append(
                f'<li><span class="link">{X.join(fmt(x.strip()) for x in a.split("↔"))}</span>'
                f'<span class="why">{fmt(b)}</span></li>'
            )
    pairs = ''.join(pair_items)
    eg = ''.join(egw(q, c) for q, c in d.get('egw', []))
    parts.append(lens('以经解经', f'<ul class="pairs">{pairs}</ul>{eg}'))
    qas = []
    qn = 0
    en = 0
    for qa in d['qa']:
        if qa['t'] == 'q':
            qn += 1
            qid = f' id="{key}-q{qn}"'
            tag = '<span class="tag">学课原题</span>'
            mk = f'{key}-q{qn}'
        else:
            en += 1
            qid = ''
            tag = '<span class="tag ext">延伸思考</span>'
            mk = f'{key}-e{en}'
        my = (
            f'<details class="my"><summary>写下我的回答</summary><textarea data-k="{mk}" aria-label="我的回答">'
            f'</textarea><span class="saved"></span></details>'
        ) if qa.get('my') else ''
        qas.append(
            f'<div class="qa"{qid}>{tag}<p class="q">{fmt(qa["q"])}</p><div class="lines" aria-hidden="true"></div>'
            f'<div class="ans">{blocks(qa["a"])}{my}</div></div>'
        )
    parts.append(lens('思考问答', '\n'.join(qas)))
    sh = ''.join(
        f'<li><span class="from">{fmt(a)}</span><span class="arrow">→</span><span class="to">{fmt(b)}</span></li>'
        for a, b in d['shift']
    )
    parts.append(lens('需要提升的认知', f'<ul class="shift">{sh}</ul>'))
    parts.append(lens('上帝的心意', f'<p class="heart">{fmt(d["heart"])}</p>'))
    acts = ''.join(
        f'<li><label><input type="checkbox" data-k="{key}-{j}"><span>{fmt(a)}</span></label></li>'
        for j, a in enumerate(d['acts'], 1)
    )
    parts.append(lens('我们的行动', f'<ul class="acts">{acts}</ul>'))
    dn = DAYNAMES[key]
    return f'''<section class="day" id="{key}">
  <header class="dayhead">
    <p class="when"><span class="dn">{dn}</span><span class="dt">{dt}</span></p>
    <h2>{fmt(d["title"])}</h2>
    <p class="btnrow"><a class="btn" href="#yw-{key}">阅读本日学课原文 →</a></p>
    <p class="texts">{d["texts"]}</p>
  </header>
{chr(10).join(parts)}
</section>''', qn


def nav_html(titles):
    abbr = ['导言', '日', '一', '二', '三', '四', '五']
    r1 = ''.join(f'<a href="#{k}"><span class="d">{a}</span><span class="t">{t}</span></a>'
                 for (k, _), a, t in zip(DAYS, abbr, titles))
    r2 = ''.join(f'<a href="#yw-{k}"><span class="d">{a}</span><span class="t">{t}</span></a>'
                 for (k, _), a, t in zip(DAYS, abbr, titles))
    return f'''<nav class="nav" aria-label="本课目录">
  <div class="navrow" data-row="jd"><span class="k">解读</span>{r1}<a href="#sum"><span class="d">总结</span><span class="t">知 · 信 · 行</span></a></div>
  <div class="navrow" data-row="yw"><span class="k">原文</span>{r2}</div>
</nav>'''


def ic(d):
    return f'<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">{d}</svg>'

I_LEFT = ic('<path d="M15 5 8 12l7 7"/>')
I_DOWN = ic('<path d="m6 9 6 6 6-6"/>')
I_SCREEN = ic('<rect x="3" y="4.5" width="18" height="12" rx="1.5"/><path d="M12 16.5v3.5M8 20h8"/>')
I_OPEN = ic('<path d="M4 6.5h6.5a2 2 0 0 1 2 2V20a2 2 0 0 0-2-2H4zM20 6.5h-5.5a2 2 0 0 0-2 2V20a2 2 0 0 1 2-2H20z"/>')
AA = '<span class="aa" aria-hidden="true">A<small>A</small></span>'


def reorder(h):
    m = re.search(r'<section class="yw" id="yuanwen">.*?</section>\n?', h, re.S)
    yw = h[m.start():m.end()]
    h = h[:m.start()] + h[m.end():]
    yw = yw.replace('<p class="k">第二部分</p>', '<p class="k">第一部分</p>', 1)
    yw = re.sub(
        r'(<h2>学课原文</h2>\s*<p>)[^<]*(</p>)',
        r'\1先读原文。每天读完，点最后的“接着看本日解读”就能深入当天的解读（标题下也有）；原文里的思考题下有“看参考解答”。\2',
        yw,
        count=1,
    )
    jd = (
        '<header class="parthead jdhead" id="yandu">\n  <p class="k">第二部分</p>\n  <h2>逐日解读</h2>\n'
        '  <p>读完原文，再逐日深入：核心概述、以经解经、思考问答、需要提升的认知、上帝的心意、我们的行动。'
        '标着“学课原题”的问答，可点“回到原文问题”翻回原文。</p>\n</header>\n'
    )
    h = h.replace('<main>\n', '<main>\n' + yw + jd, 1)
    h = re.sub(
        r'(<div class="navrow" data-row="jd">.*?</div>)(\s*)(<div class="navrow" data-row="yw">.*?</div>)',
        r'\3\2\1',
        h,
        count=1,
        flags=re.S,
    )
    h = h.replace('<a class="btn" href="#sab">开始研读</a>', '<a class="btn" href="#yandu">逐日解读</a>')
    ids = set(re.findall(r'id="yw-(\w+-q\d+)"', h))
    def back(mm):
        q = mm.group(1)
        if q not in ids:
            return mm.group(0)
        return (
            f'<div class="qa" id="{q}">{mm.group(2)}<p class="qtop"><span class="tag">学课原题</span>'
            f'<a class="toyw" href="#yw-{q}">↩ 回到原文问题</a></p>'
        )
    h = re.sub(r'<div class="qa" id="(\w+-q\d+)">(\s*)<span class="tag">学课原题</span>', back, h)
    missing = ids - set(re.findall(r'href="#yw-(\w+-q\d+)"', h))
    if missing:
        raise SystemExit(f'原文问题缺少返回链接：{sorted(missing)}')
    return h


def modernize(frag, n, title):
    i = frag.index('<div class="layout">')
    head, rest = frag[:i], frag[i:]
    assert '<main>\n' in rest, n
    rest = rest.replace('<main>\n', '<main>\n' + head.strip() + '\n', 1)
    no_html = '' if n == 0 else f'<span class="nb-no">第{n}课</span>'
    seg = (
        '<div class="seg" role="group" aria-label="原文或解读"><span class="thumb" aria-hidden="true"></span>'
        '<button type="button" data-seg="yw">原文</button><button type="button" data-seg="jd">解读</button></div>'
    )
    bar = (
        f'<div class="lbar" data-part="yw"><a class="nb-back" href="#home" aria-label="返回学课目录">{I_LEFT}</a>'
        f'<button class="nb-t" type="button" data-picker aria-label="切换课次">{no_html}<span class="nb-tt">{title}</span>{I_DOWN}</button>'
        f'<span class="nb-sp"></span>{seg}'
        f'<button class="nb-pres" type="button" data-present aria-label="投屏模式（P）">{I_SCREEN}<span>投屏</span></button>'
        f'<button class="nb-aa" type="button" data-rsettings aria-label="字号与外观">{AA}</button></div>'
    )
    m = re.search(r'<p class="meta"><b>([^<]*)</b><span>([^<]*)</span>', head)
    mm = re.search(r'<div class="memory">\s*<span class="k">([^<]*)</span>\s*<blockquote>(.*?)</blockquote>', head, re.S)
    k = mm.group(1).split(' · ', 1) if mm else ['', '']
    cite = f'{k[1]} · {k[0]}' if len(k) == 2 else ''
    oq = mm.group(2).strip() if mm else ''
    ocard = (
        f'<div class="ocard"><p class="label">{(m.group(1) + " · " + m.group(2).split(" · ")[0]) if m else ""}</p><p class="ot">{title}</p>'
        + (f'<blockquote>{oq}</blockquote><p class="ocite">{cite}</p>' if mm else '')
        + '</div>'
    )
    def nav(mt):
        body = mt.group(2)
        def dname(x):
            d = '六' if n and x.group(1) == '导言' else x.group(1)
            return f'<span class="d">{d}</span><span class="w">{d if n == 0 else WEEKDAY.get(d, "")}</span>'
        body = re.sub(r'<span class="d">([^<]*)</span>', dname, body)
        sab = re.search(r'<section class="day" id="(l\d+-sab)">.*?<h2>(.*?)</h2>', rest, re.S)
        if sab:
            body = re.sub(
                r'(<a href="#' + sab.group(1).replace('-sab', '-(?:yw-)?sab') + r'">.*?<span class="t">)[^<]*(</span>)',
                lambda x: x.group(1) + re.sub(r'<[^>]+>', '', sab.group(2)) + x.group(2),
                body,
            )
        return (
            mt.group(1) + ' data-part="yw">' + ocard + '<div class="nrow">' + seg
            + f'<div class="nrows" data-h="{"全季总览" if n == 0 else "本周七天"}">' + body
            + '</div></div><div class="otoc" hidden><p class="ohd">本日内容<span class="opct"></span></p><div class="ol"></div></div>'
            + '<p class="okeys">快捷键：P 投屏 · Ctrl K 搜索</p>' + mt.group(3)
        )
    rest, c = re.subn(r'(<nav class="nav"[^>]*)>(.*?)(</nav>)', nav, rest, count=1, flags=re.S)
    assert c == 1, n
    def hdr(mt):
        h = mt.group(3)
        h = h.replace('>阅读本日学课原文 →</a>', f'>{I_OPEN}本日原文</a>').replace('>查看本日解读 →</a>', f'>{I_OPEN}本日解读</a>')
        return mt.group(1) + h + mt.group(4)
    rest = re.sub(
        r'(<(?:section class="day"|article class="ywday") id="(l\d+-[\w-]+)">\s*<header class="(?:dayhead|ywhead)">)(.*?)(</header>)',
        hdr,
        rest,
        flags=re.S,
    )
    if n:
        def dayend(mt):
            L, kk = mt.group(2), mt.group(3)
            go = (
                f'<a class="btn" href="#{L}-sum">本课总结：知 · 信 · 行 →</a>' if kk == 'sum'
                else f'<a class="btn" href="#{L}-yw-{kk}">下一天原文：{WEEKDAY_OF[kk]} →</a>'
            )
            return f'<p class="btnrow dayend">{go}</p>\n</section>{mt.group(1)}<section class="day" id="{L}-{kk}">'
        rest, c = re.subn(
            r'</section>(\s*(?:<!--.*?-->\s*)?)<section class="day" id="(l\d+)-(sun|mon|tue|wed|thu|fri|sum)">',
            dayend,
            rest,
        )
        assert c == 7, (n, c)
    return bar + '\n' + rest


def yw_section(no, overrides, qids):
    ds = [md(x) for x in dates_for(no)]
    frag = gen_yw_ss.build_lesson_yw(no, ds, overrides, qids)
    return f'''<section class="yw" id="yuanwen">
  <header class="parthead">
    <p class="k">第二部分</p>
    <h2>学课原文</h2>
    <p>以下是《安息日学研经指引》2027年第1季第{no}课的原文，按日排列。每一天的标题下都有“查看本日解读”按钮，可随时在原文与解读之间切换；原文中的思考题旁边有“看参考解答”链接。</p>
  </header>
{frag}
</section>'''


def render_lesson(mod):
    no = mod.NO
    L = mod.L
    ov = getattr(mod, 'OVERRIDES', {})
    ds = dates_for(no)
    titles = gen_yw_ss.yw_titles(no)
    days = []
    qids = {}
    for i, d in enumerate(L['days']):
        h, qn = render_day(no, i, d)
        want = gen_yw_ss.orig_qcount(no, d['key'], ov)
        if qn != want:
            raise SystemExit(f'第{no}课 {d["key"]}：解读里有 {qn} 道学课原题，原文有 {want} 道')
        for n in range(1, qn + 1):
            qids[f'{d["key"]}-{n}'] = f'{d["key"]}-q{n}'
        days.append(h)
    HI = ' class="hi"'
    arc = ''.join(
        f'<li{HI if hi else ""}><span class="w">{w}</span><span class="v">{v}</span><span class="r">{r}</span></li>'
        for w, v, r, hi in L['arc']
    )
    ess = ''.join(f'<p>{fmt(p)}</p>' for p in L['essence'])
    k = L['kxx']
    kxx = ''.join(
        f'<section><h4>{h}<small>{s}</small></h4><ul>{"".join(f"<li>{fmt(x)}</li>" for x in k[key])}</ul></section>'
        for h, s, key in (('知', '要明白的', 'know'), ('信', '要持守的', 'believe'), ('行', '要去做的', 'do'))
    )
    disc = ''.join(f'<li>{fmt(x)}</li>' for x in L['discuss'])
    summary = f'''<section class="day" id="sum">
  <header class="dayhead">
    <p class="when"><span class="dn">本课总结</span><span class="dt">{md(ds[0] + datetime.timedelta(days=7))}安息日</span></p>
    <h2>知 · 信 · 行</h2>
  </header>
  <div class="kxx">{kxx}</div>
  {lens('安息日班讨论建议', f'<ol>{disc}</ol>')}
  {lens('本周背诵', f'<p class="heart">{fmt(L["recite"])}</p>')}
</section>'''
    yw = yw_section(no, ov, qids)
    rng = f'{md(ds[0])}—{md(ds[6])}'
    return reorder(f'''<header class="masthead">
  <p class="eyebrow">安息日学研经指引 · 2027年第1季 ·《重大的启示预言》</p>
  <p class="meta"><b>第{no}课</b><span>{rng}</span><span>为{md(ds[0] + datetime.timedelta(days=7))}安息日预备</span></p>
  <h1>{L["title"]}</h1>
  <div class="memory">
    <span class="k">存心节 · {L["mem_ref"]}</span>
    <blockquote>“{qnest(L["mem"])}”</blockquote>
  </div>
  <p class="readings"><b>本周经文</b>{L["readings"]}</p>
  <p class="btnrow top"><a class="btn solid" href="#yuanwen">学课原文</a><a class="btn" href="#sab">开始研读</a></p>
</header>

<section class="essence" aria-label="本课精要">
  <span class="k">本课精要</span>
  {ess}
  <ol class="arc" style="--n:{len(L["arc"])}" aria-label="本课一条线">{arc}</ol>
  <p class="arc-cap">{fmt(L["arc_cap"])}</p>
</section>

<div class="layout">
{nav_html(titles)}
<main>
{chr(10).join(days)}
{summary}
{yw}
</main>
</div>''')


def prefix(frag, no):
    p = f'l{no}-'
    frag = re.sub(r'\bid="([^"]+)"', lambda m: f'id="{p}{m.group(1)}"', frag)
    frag = re.sub(r'href="#([^"]+)"', lambda m: f'href="#{p}{m.group(1)}"', frag)
    frag = re.sub(r'data-k="([^"]+)"', lambda m: f'data-k="{p}{m.group(1)}"', frag)
    return frag


POPUP = '''<div id="bpop" class="bpop" hidden>
  <div class="bpop-bg" data-bclose></div>
  <div class="bpop-card" role="dialog" aria-modal="true" aria-labelledby="bpop-t" tabindex="-1">
    <div class="bpop-grip" aria-hidden="true"></div>
    <header class="bpop-head">
      <div><p class="bpop-k">经文 · 三版本对照</p><h3 id="bpop-t"></h3></div>
      <button class="bpop-img" type="button" data-imgverse="bpop">做成图片</button><button class="bpop-x" type="button" data-bclose aria-label="关闭">×</button>
    </header>
    <nav class="bpop-tabs" aria-label="版本">
      <button type="button" data-sec="cuv" class="on">和合本</button><button type="button" data-sec="en">NKJV</button><button type="button" data-sec="og">原文 · 直译</button>
    </nav>
    <div class="bpop-body"></div>
    <details class="bpop-foot"><summary>版本与版权说明</summary>和合本（上帝版，公有领域）。英文：Scripture taken from the New King James Version®. Copyright © 1982 by Thomas Nelson. Used by permission. All rights reserved.（全书 NKJV 引用以 1000 节为限，其余经节以 KJV 补足并标注。）原文与英文逐字直译：STEPBible.org TAHOT / TAGNT，CC BY 4.0。中文直译为本页编者依据原文逐字释义译出，保留原文语序与习语（以“直译：”标注），仅供研读参考。点原文单词可看词典原形与字义。</details>
  </div>
</div>'''

ONLINE = 'https://2377568565.github.io/Ethan_bay/'
NOJS = f'''<div class="nojs-note" role="note">
  <p><b>你现在是在“预览模式”里阅读</b>（苹果手机在微信里直接点开 HTML 文件时就是这样）。这种模式不运行网页脚本，所以<b>经文弹窗、字号切换、翻页动画</b>不会出现，但所有文字内容仍可完整阅读。</p>
  <p>建议用手机或电脑的浏览器打开此离线 HTML 文件以体验完整交互功能。</p>
</div>'''

BASE_CSS = open(os.path.join(Q4, 'base.css'), encoding='utf-8').read()
EXTRA_CSS = open(os.path.join(Q4, 'extra.css'), encoding='utf-8').read()
THEME_CSS = (
    open(os.path.join(Q4, 'theme.css'), encoding='utf-8').read()
    + done_ui.CSS
    + '\n' + open(os.path.join(Q4, 'bible.css'), encoding='utf-8').read()
    + '\n' + lamb.sprite_css() + lamb.pop_css()
    + '\n.lessonbar.single{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}'
    + '\n.lessonbar.single .snav-links{display:flex;align-items:center;gap:10px;flex-wrap:wrap}'
    + '\n.lessonbar.single a.slink{color:var(--gold);text-decoration:none;font-weight:600;font-size:.86rem}'
    + '\n.lessonbar.single a.slink:hover{text-decoration:underline}'
    + '\n.lessonbar.single .saa{border:1px solid var(--rule);background:var(--surface);color:var(--ink);border-radius:999px;padding:3px 10px;font-size:.82rem;cursor:pointer}'
    + '\n.day>.lens{counter-increment:lens}.day>.lens>h3::before{counter-increment:none}'
    + '\n.prose,.prose p,.lens,.qa,.ans,.pairs li,.shift li,.acts li{min-width:0;max-width:100%}.ref{white-space:normal}.he,.gk{white-space:normal;overflow-wrap:anywhere}'
    + '\n.tbl .he,.tbl .gk{white-space:normal}@media (max-width:600px){.tbl td:first-child,.tbl th:first-child{white-space:normal;min-width:96px}}'
    + '\n/* 升级版以经解经卡片（方向A原话对碰 + 方向B串珠） */'
    + '\n.pairs li.pcard{display:grid;gap:10px;padding:15px 16px}'
    + '\n.pq-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 10px}'
    + '\n.pq-tag{font-size:.72rem;font-weight:700;letter-spacing:.08em;color:var(--gold);background:var(--gold-soft);padding:2px 9px;border-radius:999px}'
    + '\n.pq-r{font-size:.82rem;font-weight:600;color:var(--slate)}.pq-r .x{color:var(--gold);margin:0 4px}'
    + '\n.pq-h{margin:0;font-family:var(--serif);font-weight:700;font-size:1.05rem;line-height:1.45;color:var(--ink)}'
    + '\n.pq-vs{display:grid;gap:6px;padding:10px 12px;border-radius:12px;background:var(--paper);border:1px solid var(--rule)}'
    + '\n.pq-v{display:grid;gap:2px;font-size:.92rem;line-height:1.7;color:var(--ink-2)}'
    + '\n.pq-v+.pq-v{padding-top:6px;border-top:1px dashed var(--rule)}'
    + '\n.pq-vc{font-size:.78rem;font-weight:700;color:var(--slate)}'
    + '\n.pq-vt b{color:var(--ink)}'
    + '\n.pq-go{margin:0;display:flex;gap:7px;align-items:flex-start;font-size:.94rem;line-height:1.78;color:var(--ink)}'
    + '\n.pq-ar{color:var(--gold);font-weight:900;flex:none;line-height:1.7}'
    + '\n/* 内联逻辑 SVG 插图卡片（自动适配昼夜双色） */'
    + '\n.qfig{margin:14px 0 4px;padding:14px 14px 12px;border-radius:16px;background:var(--surface);border:1px solid var(--rule);box-shadow:var(--shadow)}'
    + '\n@media (max-width:520px){.qfig{padding:12px 8px 10px}}'
    + '\n.qfig-t{font-family:var(--serif);font-weight:700;font-size:.96rem;line-height:1.45;color:var(--ink);margin:0 0 10px;padding:0 2px}'
    + '\n.qfig-t::before{content:"✦";color:var(--gold);font-size:.82rem;margin-right:6px;vertical-align:.05em}'
    + '\n.qfig .qfig-c{margin:9px 2px 0;font-size:.83rem;line-height:1.65;color:var(--muted)}'
    + '\n.qsvg{display:block;width:100%;height:auto;font-family:var(--sans)}'
    + '\n.qs-card{fill:var(--paper);stroke:var(--rule);stroke-width:1.1}'
    + '\n.qs-gold{fill:var(--gold-soft);stroke:var(--gold-2);stroke-width:1.2}'
    + '\n.qs-hi{fill:var(--gold-soft);stroke:var(--gold);stroke-width:1.5}'
    + '\n.qs-pill-s{fill:var(--slate-soft);stroke:var(--slate);stroke-width:.8}'
    + '\n.qs-pill-a{fill:var(--accent-soft);stroke:var(--accent);stroke-width:.8}'
    + '\n.qs-gap{fill:var(--surface-2);stroke:var(--rule);stroke-width:1;stroke-dasharray:4 4}'
    + '\n.qs-m-gold{fill:var(--gold-soft);stroke:var(--gold);stroke-width:1.3}'
    + '\n.qs-m-silv{fill:var(--surface-2);stroke:var(--muted);stroke-width:1.2}'
    + '\n.qs-m-brz{fill:var(--accent-soft);stroke:var(--accent);stroke-width:1.1}'
    + '\n.qs-m-iron{fill:var(--slate-soft);stroke:var(--slate);stroke-width:1.2}'
    + '\n.qs-m-clay{fill:var(--paper);stroke:var(--muted);stroke-width:1.2;stroke-dasharray:5 3}'
    + '\n.qs-rule{stroke:var(--rule);stroke-width:1}.qs-axis{stroke:var(--gold-2);stroke-width:1.6}'
    + '\n.qs-vgrid{stroke:var(--rule);stroke-width:.8;stroke-dasharray:3 4;opacity:.7}'
    + '\n.qs-dash{stroke:var(--gold-2);stroke-width:1.2;stroke-dasharray:3 3}'
    + '\n.qs-dot{fill:var(--gold)}.qs-arr{fill:none;stroke:var(--gold);stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}'
    + '\n.qs-arr2{fill:none;stroke:var(--muted);stroke-width:1.2;stroke-linecap:round;stroke-linejoin:round;opacity:.7}'
    + '\n.qs-link{fill:none;stroke:var(--gold-2);stroke-width:1.4;opacity:.85}'
    + '\n.qs-halo{fill:var(--gold-soft);stroke:var(--gold-2);stroke-width:1.2;stroke-dasharray:4 4}'
    + '\n.qs-center{fill:var(--gold);stroke:var(--gold-2);stroke-width:1.5}'
    + '\n.qt-h{font-size:13px;font-weight:700;fill:var(--muted);letter-spacing:.08em}'
    + '\n.qt-b{font-size:13.5px;font-weight:700;fill:var(--ink)}'
    + '\n.qt-hi{font-size:14px;font-weight:700;fill:var(--gold)}'
    + '\n.qt-k{font-size:13px;font-weight:700;fill:var(--ink)}'
    + '\n.qt-m{font-size:12px;fill:var(--ink-2)}'
    + '\n.qt-s{font-size:12px;fill:var(--ink-2)}'
    + '\n.qt-p{font-size:11.5px;font-weight:700;fill:var(--ink)}'
    + '\n.qt-xs{font-size:11px;fill:var(--muted)}'
    + '\n.qt-cap{font-size:11px;fill:var(--muted)}'
    + '\n.qt-muted{font-size:11.5px;fill:var(--muted)}'
    + '\n.qt-warn{font-size:11.2px;font-weight:600;fill:var(--accent)}'
    + '\n.qt-ok{font-size:11.5px;font-weight:700;fill:var(--ok)}'
    + '\n.qt-ct{font-size:17.5px;font-weight:900;fill:var(--paper);font-family:var(--serif)}'
    + '\n.qt-cs{font-size:11.2px;font-weight:600;fill:var(--paper);opacity:.94}'
    + '\n.off-set{position:fixed;inset:0;z-index:220;display:grid;place-items:center;padding:18px;background:rgba(12,17,28,.45)}'
    + '\n.off-set[hidden]{display:none}'
    + '\n.off-card{width:min(360px,100%);background:var(--surface);color:var(--ink);border:1px solid var(--rule);border-radius:18px;padding:18px 20px;box-shadow:var(--shadow-2)}'
    + '\n.off-hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:12px}'
    + '\n.off-hd h3{margin:0;font-family:var(--serif);font-size:1.05rem}'
    + '\n.off-x{width:30px;height:30px;border-radius:50%;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);font-size:18px;line-height:1;cursor:pointer}'
    + '\n.off-k{margin:12px 0 6px;font-size:.76rem;color:var(--muted);letter-spacing:.1em}'
    + '\n.off-seg{display:flex;gap:6px;flex-wrap:wrap}'
    + '\n.off-seg button{flex:1;min-width:52px;padding:6px 8px;border-radius:10px;border:1px solid var(--rule);background:var(--paper);color:var(--ink-2);font:inherit;font-size:.84rem;cursor:pointer}'
    + '\n.off-seg button.on{background:var(--ink);color:var(--paper);border-color:var(--ink);font-weight:600}\n'
)
OFFLINE_SET_JS = r'''
(function(){
  if(document.body.classList.contains('combined'))return;
  var de=document.documentElement;
  function get(k){try{return localStorage.getItem('q4:'+k);}catch(e){return null;}}
  function set(k,v){try{localStorage.setItem('q4:'+k,v);}catch(e){}}
  var box=document.createElement('div');
  box.className='off-set';box.id='off-set';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','阅读设置');
  box.innerHTML='<div class="off-card"><div class="off-hd"><h3>阅读设置</h3><button type="button" class="off-x" data-ox aria-label="关闭">×</button></div>'+
    '<p class="off-k">字号</p><div class="off-seg" data-ofs><button type="button" data-fs="0.9">小</button><button type="button" data-fs="1">标准</button><button type="button" data-fs="1.12">大</button><button type="button" data-fs="1.25">特大</button><button type="button" data-fs="1.4">超大</button></div>'+
    '<p class="off-k">外观模式</p><div class="off-seg" data-oth><button type="button" data-th="auto">跟随系统</button><button type="button" data-th="light">白天</button><button type="button" data-th="dark">夜间</button></div></div>';
  document.body.appendChild(box);
  function paint(){
    var f=+(get('fs')||1),t=get('theme')||'auto';
    box.querySelectorAll('[data-fs]').forEach(function(b){b.classList.toggle('on',+b.dataset.fs===f);});
    box.querySelectorAll('[data-th]').forEach(function(b){b.classList.toggle('on',b.dataset.th===t);});
  }
  box.addEventListener('click',function(e){
    if(e.target===box||e.target.closest('[data-ox]')){box.hidden=true;return;}
    var b=e.target.closest('button');if(!b)return;
    if(b.dataset.fs){set('fs',b.dataset.fs);if(+b.dataset.fs===1)de.style.removeProperty('--fs');else de.style.setProperty('--fs',b.dataset.fs);}
    if(b.dataset.th){set('theme',b.dataset.th);if(b.dataset.th==='light'||b.dataset.th==='dark')de.setAttribute('data-theme',b.dataset.th);else de.removeAttribute('data-theme');}
    paint();
  });
  document.addEventListener('click',function(e){if(e.target.closest('[data-rsettings]')){e.preventDefault();paint();box.hidden=false;}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!box.hidden)box.hidden=true;});
})();
'''
JS = (
    open(os.path.join(Q4, 'ask_core.js'), encoding='utf-8').read() + '\n'
    + open(os.path.join(Q4, 'card.js'), encoding='utf-8').read() + '\n'
    + done_ui.JS + '\n'
    + open(os.path.join(Q4, 'app.js'), encoding='utf-8').read() + '\n'
    + lamb.sprite_js() + lamb.pop_js() + '\n' + OFFLINE_SET_JS
)
FOOT = '''<footer>
  <p class="credit">整理制作：Ethan（HangZhou_XG） · © 2026–2027　转发分享请保留出处，请勿修改后另行发布，或用于商业用途。</p>
  <details class="fnote fold"><summary><span class="fs">版权与引用说明</span><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>
  <p>本页为安息日学研读辅助材料，依据《安息日学研经指引》2027年第1季《重大的启示预言》整理。“学课原文”部分版权归原出版机构所有，仅供教会安息日学学习使用，请勿用于商业用途。</p>
  <p>经文引自和合本（上帝版）。怀爱伦著作引文依英文原著核对译出，页码为英文原文页码；学课中已有译文的，沿用学课译文。</p>
  <p>“写下我的回答”和行动勾选只保存在你自己的浏览器里。</p>
  </details>
</footer>'''


def with_bible(body_html):
    # 保护 <svg>...</svg> 内部不被 bible.Linker 插入 <span> 破坏 SVG DOM 结构
    svgs = []
    def _stash_svg(m):
        svgs.append(m.group(0))
        return f'<!--Q271_SVG_{len(svgs) - 1}-->'
    safe_html = re.sub(r'<svg\b[^>]*>.*?</svg>', _stash_svg, body_html, flags=re.S)
    L = bible.Linker()
    h = L.html(safe_html)
    for idx, s in enumerate(svgs):
        h = h.replace(f'<!--Q271_SVG_{idx}-->', s)
    nkjv = bible.nkjv_choice(L.refs)
    data = bible.payload(L.refs, nkjv)
    return h + '\n' + POPUP + f'\n<script type="application/json" id="bdata">{data}</script>', L.refs


def shell(title, desc, body):
    early = (
        "<script>document.documentElement.classList.add('jsok');"
        "try{var d=document.documentElement,f=localStorage.getItem('q4:fs'),t=localStorage.getItem('q4:theme');"
        "if(f)d.style.setProperty('--fs',f);if(t==='light'||t==='dark')d.setAttribute('data-theme',t);}catch(e){}</script>"
    )
    return f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="description" content="{desc}">
<meta name="theme-color" content="#0B1222">
<title>{title}</title>
{early}
<style>
/*FONTS*/
{BASE_CSS}
{EXTRA_CSS}
{THEME_CSS}
</style>
</head>
<body>
<div class="page">
{NOJS}
{body}
{FOOT}
</div>
<script>
{JS}
</script>
</body>
</html>
'''


def load_mod(no):
    return importlib.import_module(f'l{no:02d}')


def build_intro_html():
    yw = gen_yw_ss.build_intro_article()
    frag = modernize(prefix(intro_q271.render_intro(yw, fmt), 0).replace('#l0-NEXTLESSON', 'lesson-01.html'), 0, '本季导言')
    bar = (
        '<div class="lessonbar single"><span>2027年第1季《重大的启示预言》离线审查版 · 本季导言</span>'
        '<span class="snav-links"><a class="slink" href="lesson-01.html">进入第1课 →</a>'
        '<button class="saa" type="button" data-rsettings>Aa 字号/夜间</button></span></div>'
    )
    body, refs = with_bible(f'<div class="lesson" id="l0">{bar}\n{frag}\n</div>')
    out = shell('重大的启示预言 · 本季导言', '安息日学2027年第1季《重大的启示预言》导言原文与全季总览。', body)
    return out, refs


def build_lesson_html(no):
    mod = load_mod(no)
    t = mod.L['title']
    frag = modernize(prefix(render_lesson(mod), no), no, t)
    bar = (
        f'<div class="lessonbar single"><span>2027年第1季《重大的启示预言》离线审查版 · 第{no}课</span>'
        f'<span class="snav-links"><a class="slink" href="lesson-00-intro.html">← 本季导言</a>'
        f'<button class="saa" type="button" data-rsettings>Aa 字号/夜间</button></span></div>'
    )
    body, refs = with_bible(f'<div class="lesson" id="l{no}">{bar}\n{frag}\n</div>')
    out = shell(f'{t} · 第{no}课研读 · 重大的启示预言', f'安息日学2027年第1季《重大的启示预言》第{no}课《{t}》逐日研读与学课原文。', body)
    return out, refs


def emit_pdf_font_page(raw_html, dst_name):
    os.makedirs(OUT, exist_ok=True)
    tmp = os.path.join(Q4, '.work', f'_q271_{dst_name}')
    dst = os.path.join(OUT, dst_name)
    open(tmp, 'w', encoding='utf-8').write(raw_html)
    subprocess.run([sys.executable, os.path.join(Q4, 'build.py'), tmp, dst], check=True)
    return dst


def main():
    args = sys.argv[1:]
    missing_only = '--missing-zhlit' in args
    nums = [int(a) for a in args if a.isdigit()] or [0, 1]

    all_vs = set()
    for n in nums:
        raw, refs = build_intro_html() if n == 0 else build_lesson_html(n)
        for b, vs in refs:
            for c, v in vs:
                all_vs.add((b, c, v))
        if not missing_only:
            fname = 'lesson-00-intro.html' if n == 0 else f'lesson-{n:02d}.html'
            dst = emit_pdf_font_page(raw, fname)
            print('BUILT:', dst)

    zhlit = bible.ZHLIT
    missing = sorted(v for v in all_vs if f'{v[0]}.{v[1]}.{v[2]}' not in zhlit)
    print(f'Total referenced verses: {len(all_vs)}, missing zhlit: {len(missing)}')
    if missing_only and missing:
        og = bible.original(missing)
        for k in missing:
            bname = bible.BOOKS[k[0]][1]
            cuv_t = bible.cuv(*k)
            ws = ' '.join(f'{w[2]}' for w in og.get(k, []))
            print(f'{k[0]}.{k[1]}.{k[2]} | {bname}{k[1]}:{k[2]} | CUV: {cuv_t} | ENLIT: {ws}')


if __name__ == '__main__':
    main()

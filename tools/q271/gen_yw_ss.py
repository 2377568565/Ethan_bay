"""从 tools/q4/.work/ss-2027-01/structured.json 生成 2027 Q1《重大的启示预言》的“学课原文”HTML。

保持与 2026 Q4（gen_yw.py）完全一致的 DOM 结构与 CSS class：
  - .ywday / .ywhead / .ywbox / .ywbody / .yq / .yqlink / .yquote / .ynote / .tbl / .btnrow
  - 自动把每课的导言与七天原文（安息日下午～星期五）渲染为带经文 span.ref 与思考题双向锚点的原文片段。
  - 支持对特定某天将连续“填空表号/称号练习”自动合并为清晰阅读卡片 + 1 个「看参考解答 →」锚点（与解读原题一一对应）。
"""
import html
import json
import os
import re

Q271 = os.path.dirname(os.path.abspath(__file__))
Q4 = os.path.normpath(os.path.join(Q271, '..', 'q4'))
SS_JSON = os.path.join(Q4, '.work', 'ss-2027-01', 'structured.json')

DAYS = [
    ('sab', '安息日下午'),
    ('sun', '星期日'),
    ('mon', '星期一'),
    ('tue', '星期二'),
    ('wed', '星期三'),
    ('thu', '星期四'),
    ('fri', '星期五'),
]
DAYNAMES = dict(DAYS)

REF_RE = re.compile(r'（([^（）<>]*?(?:\d+[:：]\d|原文第|\d+章|\d+篇|但\d+|启\d+|创\d+|赛\d+)[^（）<>]*?)）')
_CACHE = None


def load_ss():
    global _CACHE
    if _CACHE is None:
        with open(SS_JSON, encoding='utf-8') as f:
            _CACHE = json.load(f)
    return _CACHE


def esc_with_refs(t):
    out = html.escape(t)
    # 恢复原文中显式加粗/斜体标记（仅限单行内安全替换）
    out = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', out)
    out = re.sub(r'(?<![*\w])\*([^*\n]+?)\*(?!\*)', r'<i>\1</i>', out)
    def wrap_ref(m):
        inner = m.group(1)
        if len(inner) > 28 or re.search(r'[，。！？]|例如|象征|指|可见|称为|意为', inner):
            return m.group(0)
        return f'<span class="ref">（{inner}）</span>'
    out = REF_RE.sub(wrap_ref, out)
    return out


def para_html(kind, text, qlink=None, raw_html=None):
    if kind == 'html':
        return raw_html or text
    h = esc_with_refs(text)
    if kind == 'q':
        link = f' <a class="toans" href="#{qlink}">看参考解答 →</a>' if qlink else ''
        qid = f' id="yw-{qlink}"' if qlink else ''
        return f'<p class="yq"{qid}>{h}</p>' + (f'<p class="yqlink">{link.strip()}</p>' if link else '')
    if text.startswith('“') and ('—怀爱伦' in text or '─怀爱伦' in text or '—《' in text or '─《' in text):
        return f'<blockquote class="yquote">{h}</blockquote>'
    if text.startswith('*研究本周学课') or text.startswith('研究本周学课') or text.startswith('欲了解更多内容'):
        return f'<p class="ynote">{h}</p>'
    return f'<p>{h}</p>'


def render_table(rows):
    if not rows:
        return ''
    th = ''.join(f'<th>{esc_with_refs(c["text"])}</th>' for c in rows[0])
    tb = ''.join(
        '<tr>' + ''.join(f'<td>{esc_with_refs(c["text"])}</td>' for c in r) + '</tr>'
        for r in rows[1:]
    )
    return f'<div class="tbl"><table><thead><tr>{th}</tr></thead><tbody>{tb}</tbody></table></div>'


def day_article(key, dayname, date, title, paras, head_extra=''):
    body = '\n'.join(paras)
    nxt = {'sab': 'sun', 'sun': 'mon', 'mon': 'tue', 'tue': 'wed', 'wed': 'thu', 'thu': 'fri'}.get(key)
    nxtname = DAYNAMES.get(nxt, '')
    nav = f'<a class="btn" href="#{key}">接着看本日解读 →</a>'
    if nxt:
        nav += f'<a class="btn ghost" href="#yw-{nxt}">下一天原文：{nxtname} →</a>'
    else:
        nav += '<a class="btn ghost" href="#sab">原文读完，开始逐日解读 →</a>'
    return f'''<article class="ywday" id="yw-{key}">
  <header class="ywhead">
    <p class="when"><span class="dn">{dayname}</span><span class="dt">{date}</span><span class="src">学课原文</span></p>
    <h3 class="ywtitle">{html.escape(title)}</h3>
    <p class="btnrow"><a class="btn" href="#{key}">查看本日解读 →</a></p>
  </header>
  {head_extra}
  <div class="ywbody">
{body}
  </div>
  <p class="btnrow end">{nav}</p>
</article>'''


def build_intro_article():
    ss = load_ss()
    q = ss['quarterly']
    raw_intro = q['introduction'].strip()
    lines = [ln.strip() for ln in raw_intro.split('\n') if ln.strip()]
    subtitle = ''
    paras = []
    for ln in lines:
        if ln.startswith('### '):
            subtitle = ln[4:].strip()
        else:
            paras.append(f'<p>{esc_with_refs(ln)}</p>')
    title = subtitle or q['title']
    return f'''<article class="ywday" id="yw-intro">
  <header class="ywhead">
    <p class="when"><span class="dn">本季导言</span><span class="src">学课原文</span></p>
    <h3 class="ywtitle">{html.escape(title)}</h3>
  </header>
  <div class="ywbody">
{chr(10).join(paras)}
  </div>
</article>'''


def get_lesson_raw(no):
    ss = load_ss()
    for ls in ss['lessons']:
        if ls['no'] == no:
            return ls
    raise KeyError(f'找不到第 {no} 课数据')


def yw_titles(no):
    ls = get_lesson_raw(no)
    by_key = {d['key']: d for d in ls['days']}
    out = ['安息日下午']
    for k, dn in DAYS[1:]:
        out.append(by_key[k]['title'] if k in by_key else dn)
    return out


def default_day_items(no, key):
    """将 structured.json 中某一天的 blocks 转为统一的 (kind, text) 列表。"""
    ls = get_lesson_raw(no)
    day = next(d for d in ls['days'] if d['key'] == key)
    items = []
    skip_next = False
    for b in day['blocks']:
        k = b['kind']
        t = b.get('text', '').strip()
        md = (b.get('md') or t).strip()
        if key == 'sab':
            # 跳过已放进 ywbox 的“阅读本周学课经文”标题、经文段与存心节引用块
            if k == 'h' and '阅读本周学课经文' in t:
                skip_next = True
                continue
            if skip_next:
                skip_next = False
                continue
            if k == 'quote' and t.startswith('存心节'):
                continue
        if k == 'q':
            items.append(('q', t))
        elif k == 'h':
            items.append(('p', f'**{t}**'))
        elif k == 'quote':
            items.append(('html', f'<blockquote class="yquote">{esc_with_refs(t)}</blockquote>'))
        elif k == 'table':
            items.append(('html', render_table(b['rows'])))
        elif k == 'img':
            # 原文插图（如第5课星期四七十个七年代图）由高清昼夜双色矢量图替代，避免外链或夜间发白
            lp = b.get('local_path', '')
            if 'L05-06-4' in lp:
                import q271_svg
                if 'dan9_70weeks_timeline' in q271_svg.SVGS:
                    items.append(('html',
                        '<figure class="qfig"><figcaption class="qfig-t">《但以理书》第8—9章：七十个七与2300日年代轴</figcaption>'
                        + q271_svg.get_svg('dan9_70weeks_timeline')
                        + '<p class="qfig-c">依学课原图重绘为高清矢量图，自动适配白天与夜间模式。</p></figure>'
                    ))
                else:
                    items.append(('p', '（注：此处为七十个七与2300日年代图，详见本日解读矢量图。）'))
            continue
        elif k in ('ul', 'ol'):
            start_attr = f' start="{b["start"]}"' if k == 'ol' and b.get('start', 1) != 1 else ''
            lis = ''.join(f'<li>{esc_with_refs(it["md"])}</li>' for it in b['items'])
            items.append(('html', f'<{k}{start_attr}>{lis}</{k}>'))
        else:
            if t == '讨论问题':
                items.append(('p', '**讨论问题**'))
            else:
                items.append(('p', md))
    return day['title'], items


def orig_qcount(no, key, overrides):
    if key in overrides:
        return sum(1 for k, _ in overrides[key][1] if k == 'q')
    _, items = default_day_items(no, key)
    return sum(1 for k, _ in items if k == 'q')


def build_lesson_yw(no, dates, overrides, qids):
    ls = get_lesson_raw(no)
    arts = []
    for i, (key, dayname) in enumerate(DAYS):
        date = dates[i]
        qn = 0
        paras = []
        head_extra = ''
        if key == 'sab':
            reading = ls.get('readings', '').strip()
            mem = ls.get('memory_text', '').strip()
            head_extra = (
                f'<div class="ywbox"><p><b>阅读本周学课经文：</b>{esc_with_refs(reading)}</p>'
                f'<p><b>存心节：</b>{esc_with_refs(mem)}</p></div>'
            )
        if key in overrides:
            title, items = overrides[key]
        else:
            title, items = default_day_items(no, key)
            if key == 'sab':
                title = ls['title']
        for kind, content in items:
            if kind == 'q':
                qn += 1
                qid = qids.get(f'{key}-{qn}')
                paras.append(para_html('q', content, qlink=qid))
            elif kind == 'html':
                paras.append(content)
            else:
                paras.append(para_html(kind, content))
        arts.append(day_article(key, dayname, date, title, paras, head_extra=head_extra))
    return '\n'.join(arts)

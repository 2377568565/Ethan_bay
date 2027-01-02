# 由单文件合集生成在线版：字体、各课正文与经文数据拆成带内容哈希的独立文件，首屏极速按需加载
import re, base64, hashlib, json, os, sys

src, root = sys.argv[1], sys.argv[2]
h = open(src, encoding='utf-8').read()
site_dir = os.path.join(root, 'site')
os.makedirs(site_dir, exist_ok=True)


def put(data, ext):
    name = f'site/{hashlib.sha1(data).hexdigest()[:10]}.{ext}'
    open(os.path.join(root, name), 'wb').write(data)
    return name


def font(m):
    d = base64.b64decode(m.group(3))
    name = put(d, 'woff2')
    return m.group(0).split('src:')[0] + f'src:url({name}) format("woff2")}}'


h, n = re.subn(
    r'@font-face\{font-family:"(\w+)";font-weight:(\d+);font-style:\w+;font-display:swap;src:url\(data:font/woff2;base64,([^)]*)\) format\("woff2"\)\}',
    font, h
)
assert n == 5, n

# 正文字体（LessonSerif 两个粗细，各约 500 KB）不写在样式表里：由 app.js 延后从手机里取（没有才下载）
wf = []


def body_font(m):
    wf.append([m.group(1), m.group(2), m.group(3)])
    return ''


h, n = re.subn(
    r'@font-face\{font-family:"(LessonSerif)";font-weight:(\d+);font-style:normal;font-display:swap;src:url\((site/[0-9a-f]{10}\.woff2)\) format\("woff2"\)\}',
    body_font, h
)
assert n == 2, n
h = h.replace('</head>', '<script type="application/json" id="wfonts">' + json.dumps(wf) + '</script>\n</head>', 1)

# 经文弹窗数据拆分为：bmeta（书卷名 + 词典，约 70 KB gzip）+ 按书卷拆分的 66 个小分片（每卷 2–15 KB gzip）
m = re.search(r'<script type="application/json" id="bdata">(.*?)</script>', h, re.S)
bobj = json.loads(m.group(1))
bmeta_name = put(json.dumps({'b': bobj['b'], 'x': bobj['x']}, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), 'json')
by_book = {}
for k, val in bobj['v'].items():
    bk = k.split('.', 1)[0]
    by_book.setdefault(bk, {})[k] = val
bv_map = {}
for bk in sorted(by_book, key=lambda x: int(x)):
    bv_map[bk] = put(json.dumps(by_book[bk], ensure_ascii=False, separators=(',', ':')).encode('utf-8'), 'json')
h = h[:m.start()] + f'<script type="application/json" id="bdata" data-meta="{bmeta_name}"></script>' + h[m.end():]

# 正文字体延后应用
h = h.replace('</head>', '<style>html:not(.wf){--serif:"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif}</style>\n</head>', 1)


def extract_mains(html_text, ids):
    out = {}
    for lid in ids:
        i = html_text.index(f'<div class="lesson" id="{lid}"')
        a = html_text.index('<main>', i) + len('<main>')
        b = html_text.index('</main>', a)
        assert html_text.index('<div class="layout">', i) < a < html_text.index('</div>', html_text.index('<nav class="lnext"', i)) and '<script' not in html_text[a:b]
        out[lid] = html_text[a:b]
        html_text = html_text[:a] + html_text[b:]
    return html_text, out


# 2027 Q1（当前季）按单课拆成 14 个独立分片（首屏零多余加载，切哪课拉哪课，约 40 KB gzip/课）
h, lz_cur = extract_mains(h, [f'q271l{n}' for n in range(0, 14)])
cur_map = {}
for lid, html_frag in lz_cur.items():
    cur_map[lid] = put(html_frag.encode('utf-8'), 'json')

# 2026 Q4（往季归档）保留为整包按需懒加载
h, lz_q4 = extract_mains(h, [f'l{n}' for n in range(0, 14)])
q4name = put(json.dumps(lz_q4, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), 'json')

big = [m for m in re.finditer(r'<script>(.*?)</script>', h, re.S) if len(m.group(1)) > 100000]
assert len(big) == 1
m = big[0]
jname = put(m.group(1).encode('utf-8'), 'js')
h = h[:m.start()] + h[m.end():]

boot = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'boot.js'), encoding='utf-8').read()
boot = (re.sub(r'(?m)^\s*//.*\n', '', boot)
        .replace('%CM%', json.dumps(cur_map, separators=(',', ':')))
        .replace('%BM%', json.dumps(bmeta_name))
        .replace('%BV%', json.dumps(bv_map, separators=(',', ':')))
        .replace('%J%', json.dumps(jname))
        .replace('%Q4%', json.dumps(q4name)))
assert '<style>' in h
h = h.replace('<style>', '<script>' + boot + '</script>\n<style>', 1)
open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(h)

keep = set(re.findall(r'site/[0-9a-f]{10}\.\w+', h)) | {q4name, bmeta_name} | set(cur_map.values()) | set(bv_map.values())
for f in os.listdir(site_dir):
    fp = os.path.join(site_dir, f)
    if f'site/{f}' not in keep and os.path.isfile(fp):
        os.remove(fp)   # site/bible、site/brand 等子目录不动

print(
    f'index.html {len(h.encode())}B | js={jname} | bmeta={bmeta_name} | '
    f'bv_books={len(bv_map)} | cur_lessons={len(cur_map)} | q4_lazy={q4name} | total_keep={len(keep)}'
)

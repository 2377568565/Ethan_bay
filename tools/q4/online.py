# 由单文件合集生成在线版：字体与经文数据拆成独立文件（带内容哈希），首屏只下载正文
import re, base64, hashlib, json, os, sys
src, root = sys.argv[1], sys.argv[2]
h = open(src, encoding='utf-8').read()
os.makedirs(os.path.join(root, 'site'), exist_ok=True)
def put(data, ext):
    name = f'site/{hashlib.sha1(data).hexdigest()[:10]}.{ext}'
    open(os.path.join(root, name), 'wb').write(data); return name
pre = []
def font(m):
    fam, w, d = m.group(1), m.group(2), base64.b64decode(m.group(3))
    name = put(d, 'woff2')
    return m.group(0).split('src:')[0] + f'src:url({name}) format("woff2")}}'
h, n = re.subn(r'@font-face\{font-family:"(\w+)";font-weight:(\d+);font-style:\w+;font-display:swap;src:url\(data:font/woff2;base64,([^)]*)\) format\("woff2"\)\}', font, h)
assert n == 5, n
# 正文字体（LessonSerif 两个粗细，各约 400 KB）不写在样式表里：由 app.js 从手机里取（没有才下载），见 app.js 的 q4keep
wf = []
def body_font(m):
    wf.append([m.group(1), m.group(2), m.group(3)]); return ''
h, n = re.subn(r'@font-face\{font-family:"(LessonSerif)";font-weight:(\d+);font-style:normal;font-display:swap;src:url\((site/[0-9a-f]{10}\.woff2)\) format\("woff2"\)\}', body_font, h)
assert n == 2, n
h = h.replace('</head>', '<script type="application/json" id="wfonts">' + json.dumps(wf) + '</script>\n</head>', 1)
m = re.search(r'<script type="application/json" id="bdata">(.*?)</script>', h, re.S)
name = put(m.group(1).encode('utf-8'), 'json')
h = h[:m.start()] + f'<script type="application/json" id="bdata" data-src="{name}"></script>' + h[m.end():]
# 正文字体（两个各约 400 KB）不在首屏抢网速：脚本就绪后才给 html 加上 wf，这时 --serif 才用到它们（字体会自动换上）
h = h.replace('</head>', '<style>html:not(.wf){--serif:"Noto Serif SC","Source Han Serif SC","Songti SC","STSong","SimSun",serif}</style>\n</head>', 1)
# 各课正文（<main> 里面）和主程序拆成带内容哈希的独立文件：
# 首屏仅加载当前季（2027 Q1: q271l0..q271l13）正文与主程序，保持中国大陆极速首屏；
# 往季（2026 Q4: l0..l13）拆成独立按需懒加载包（点到往季或旧书签时才下载并缓存在本机 q4keep）。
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

h, lz_cur = extract_mains(h, [f'q271l{n}' for n in range(0, 14)])
h, lz_q4 = extract_mains(h, [f'l{n}' for n in range(0, 14)])
bname = put(json.dumps(lz_cur, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), 'json')
q4name = put(json.dumps(lz_q4, ensure_ascii=False, separators=(',', ':')).encode('utf-8'), 'json')
big = [m for m in re.finditer(r'<script>(.*?)</script>', h, re.S) if len(m.group(1)) > 100000]
assert len(big) == 1
m = big[0]
jname = put(m.group(1).encode('utf-8'), 'js')
h = h[:m.start()] + h[m.end():]
boot = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'boot.js'), encoding='utf-8').read()
boot = re.sub(r'(?m)^\s*//.*\n', '', boot).replace('%B%', json.dumps(bname)).replace('%J%', json.dumps(jname)).replace('%Q4%', json.dumps(q4name))
assert '<style>' in h
h = h.replace('<style>', '<script>' + boot + '</script>\n<style>', 1)
open(os.path.join(root, 'index.html'), 'w', encoding='utf-8').write(h)
keep = set(re.findall(r'site/[0-9a-f]{10}\.\w+', h)) | {q4name}
for f in os.listdir(os.path.join(root, 'site')):
    if f'site/{f}' not in keep and os.path.isfile(os.path.join(root, 'site', f)): os.remove(os.path.join(root, 'site', f))   # site/bible 等文件夹不动
print('index.html', len(h.encode()), 'cur_json:', bname, len(json.dumps(lz_cur)), 'q4_lazy:', q4name, len(json.dumps(lz_q4)), sorted(keep))

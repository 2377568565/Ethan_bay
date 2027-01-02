"""欢迎页（网站首页）：黎明的光 + 今日经文（从本季2027 Q1《重大的启示预言》学课中随机选出，点一下换一节）+ 今日学课（进度环）+ 四个入口 + 研读星星。"""
import os, re, html, importlib, sys

Q4 = os.path.dirname(os.path.abspath(__file__))
Q271 = os.path.normpath(os.path.join(Q4, '..', 'q271'))

# 2027 Q1《重大的启示预言》候选补充经文（和合本上帝版）。只有能在某一课（解读或原文）里找到的经文才会进入经文池。
VERSES = [
 ('赛46:10', '我从起初指明末后的事，从古时言明未成的事，说：我的筹算必立定；凡我所喜悦的，我必成就。'),
 ('启1:3', '念这书上预言的和那些听见又遵守其中所记载的，都是有福的，因为日期近了。'),
 ('彼后1:19', '我们并有先知更确的预言，如同灯照在暗处。你们在这预言上留意，直等到天发亮，晨星在你们心里出现的时候，才是好的。'),
 ('约14:29', '现在事情还没有成就，我预先告诉你们，叫你们到事情成就的时候就可以信。'),
 ('约14:3', '我若去为你们预备了地方，就必再来接你们到我那里去，我在哪里，叫你们也在那里。'),
 ('路24:32', '在路上，他和我们说话，给我们讲解圣经的时候，我们的心岂不是火热的吗？'),
 ('但2:44', '当那列王在位的时候，天上的上帝必另立一国，永不败坏，也不归别国的人，却要打碎灭绝那一切国，这国必存到永远。'),
 ('但7:22', '直到亘古常在者来给至高者的圣民伸冤，圣民得国的时候就到了。'),
 ('约一2:1', '若有人犯罪，在父那里我们有一位中保，就是那义者耶稣基督。'),
 ('罗8:1', '如今，那些在基督耶稣里的就不定罪了。'),
 ('来4:16', '所以我们只管坦然无惧地来到施恩的宝座前，为要得怜恤，蒙恩惠，作随时的帮助。'),
 ('来7:25', '凡靠着他进到上帝面前的人，他都能拯救到底；因为他是长远活着，替他们祈求。'),
 ('启12:11', '弟兄胜过它，是因羔羊的血和自己所见证的道。他们虽至于死，也不爱惜性命。'),
 ('启14:6', '我又看见另有一位天使飞在空中，有永远的福音要传给住在地上的人，就是各国、各族、各方、各民。'),
 ('启17:14', '他们与羔羊争战，羔羊必胜过他们，因为羔羊是万主之主、万王之王。同着羔羊的，就是蒙召、被选、有忠心的，也必得胜。'),
 ('太24:35', '天地要废去，我的话却不能废去。'),
 ('帖前4:16', '因为主必亲自从天降临，有呼叫的声音和天使长的声音，又有上帝的号吹响；那在基督里死了的人必先复活。'),
 ('启21:4', '上帝要擦去他们一切的眼泪；不再有死亡，也不再有悲哀、哭号、疼痛，因为以前的事都过去了。'),
 ('启22:20', '证明这事的说：“是了，我必快来！”阿们！主耶稣啊，我愿你来！'),
 ('林后5:17', '若有人在基督里，他就是新造的人，旧事已过，都变成新的了。'),
 ('诗119:105', '你的话是我脚前的灯，是我路上的光。'),
 ('腓1:6', '我深信那在你们心里动了善工的，必成全这工，直到耶稣基督的日子。'),
 ('赛41:10', '你不要害怕，因为我与你同在；不要惊惶，因为我是你的上帝。我必坚固你，我必帮助你，我必用我公义的右手扶持你。'),
 ('彼后3:9', '主所应许的尚未成就，有人以为他是耽延，其实不是耽延，乃是宽容你们，不愿有一人沉沦，乃愿人人都悔改。'),
 ('约一1:9', '我们若认自己的罪，上帝是信实的，是公义的，必要赦免我们的罪，洗净我们一切的不义。'),
]

BOOK_SHORT = {
    '但以理书': '但', '利未记': '利', '马太福音': '太', '启示录': '启',
    '提多书': '多', '以弗所书': '弗', '以赛亚书': '赛', '历代志下': '代下',
    '哥林多前书': '林前', '罗马书': '罗', '路加福音': '路', '约翰一书': '约一',
    '希伯来书': '来', '阿摩司书': '摩', '约珥书': '珥', '提摩太后书': '提后',
}


def _q271_corpus():
    """2027 Q1 每课的全部文字（解读数据 + 原文 JSON），经文冒号统一为半角。"""
    import json
    ss_path = os.path.join(Q4, '.work', 'ss-2027-01', 'structured.json')
    ss = json.load(open(ss_path, encoding='utf-8')) if os.path.exists(ss_path) else {'lessons': []}
    by_no = {ls['no']: ls for ls in ss.get('lessons', [])}
    out = {}
    for n in range(1, 14):
        txt = ''
        if n in by_no:
            txt += json.dumps(by_no[n], ensure_ascii=False)
        p = os.path.join(Q271, 'data', f'l{n:02d}.py')
        if os.path.exists(p):
            txt += open(p, encoding='utf-8').read()
        out[n] = re.sub(r'\s+', '', txt).replace('：', ':')
    return out


def pool(titles):
    """返回 [(显示经文出处, 经文, 课号)]；使用 2027 Q1 全季 13 课存心节 + 精选经文池。"""
    corp = _q271_corpus()
    res = []
    seen = set()
    import importlib.util
    q271_data = os.path.join(Q271, 'data')
    for n in range(1, 14):
        spec = importlib.util.spec_from_file_location(f'q271_w_l{n:02d}', os.path.join(q271_data, f'l{n:02d}.py'))
        spec_mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(spec_mod)
        L = spec_mod.L
        b = re.match(r'(\D+)(.*)', L['mem_ref'])
        disp = (BOOK_SHORT.get(b.group(1), b.group(1)) + b.group(2)) if b else L['mem_ref']
        res.append((disp, L['mem'], n))
        seen.add(disp)
    for v in VERSES:
        ref, text = v[0], v[1]
        disp = v[2] if len(v) > 2 else ref
        if disp in seen:
            continue
        pat = re.escape(ref) + r'(?!\d)'
        hit = next((n for n in range(1, 14) if re.search(pat, corp[n])), None)
        if hit is None and '、' not in ref:
            ch, vs = ref.split(':')
            hit = next((n for n in range(1, 14)
                        if re.search(re.escape(ch) + r':\d+[-–]\d+', corp[n]) and
                        any(int(a) <= int(vs) <= int(b) for a, b in re.findall(re.escape(ch) + r':(\d+)[-–](\d+)', corp[n]))), None)
        if hit is None:
            print('  经文池跳过（课文中未提及）:', ref, file=sys.stderr)
            continue
        res.append((disp, text, hit))
        seen.add(disp)
    return res


# 欢迎页“本站累计访问 N 人次”的起点：换成自己计数之前不蒜子上的数字（2026-10-01 为 368）。
# 同步任务第一次运行时会从不蒜子取最新的数字存进 data/ask.json（hits0），网页优先用那个。
VISITS_BASE = 368


def welcome_html(titles, ui):
    """欢迎页 = 网站的首页（“黎明的光”）：上半部是光和今日经文（点经文换一节），下半部是今日学课和四个入口。"""
    items = ''.join(f'<li data-r="{html.escape(r)}" data-l="q271l{n}" data-no="{n}" data-t="{html.escape(titles[n])}">{html.escape(t.replace("“", "‘").replace("”", "’"))}</li>'
                    for r, t, n in pool(titles))
    stars = ''.join('<i><svg viewBox="-11 -11 22 22"><path d="M0-10C1-2 2-1 10 0C2 1 1 2 0 10C-1 2-2 1-10 0C-2-1-1-2 0-10Z"/></svg></i>' for _ in range(12))
    ring = ('<span class="wring" aria-hidden="true"><svg viewBox="0 0 62 62"><circle class="bgc" cx="31" cy="31" r="27"/>'
            '<circle class="fgc" cx="31" cy="31" r="27" stroke-dasharray="169.6" stroke-dashoffset="169.6"/></svg><i><b class="wr-n">0/7</b><small>本周</small></i></span>')
    return f'''<div id="welcome" class="welcome" role="dialog" aria-modal="true" aria-labelledby="wtitle" tabindex="-1" hidden>
<section class="whero">
  <div class="wsky" aria-hidden="true"><i class="wst"></i><i class="wdawn"></i><i class="whz"></i><i class="wgrain"></i></div>
  <div class="wtop">
    <span class="wtl"><span class="wlogo">{ui['logo']}</span><button class="wacct glass" type="button" data-me aria-label="我的：账号、使用时长、字号、继续阅读">{ui['user']}<span>我的</span></button></span>
    <span class="wtr"><button class="glass" type="button" data-rsearch aria-label="搜索全季内容">{ui['search']}</button><button class="glass" type="button" data-rsettings aria-label="字号与夜间模式">{ui['aa']}</button></span>
  </div>
  <div class="whin">
    <p class="weyebrow">安息日学研经指引 · 2027年第1季</p>
    <h2 id="wtitle" class="wtitle">重大的启示预言</h2>
    <span class="wrule" aria-hidden="true"></span>
    <div class="wverse" role="button" tabindex="0" aria-label="今日经文：轻点换一节">
      <blockquote class="wvt"></blockquote>
      <p class="wvr"></p>
    </div>
    <p class="wvbtns"><button class="wshuf" type="button">{ui['refresh']}换一节</button><button class="wshuf wimg" type="button" data-imgverse="welcome">{ui['image']}做成图片</button></p>
  </div>
</section>
<div class="wmain">
  <div class="wgreet"><b class="whello">平安</b><span class="wdate"></span></div>
  <a class="wtoday" id="wgo" href="#q271l1"><span class="wt-tx"><span class="l1"></span><b class="l2"></b><small class="l3"></small></span>{ring}</a>
  <p class="wclass" hidden><a href="#q271l1"></a></p>
  <nav class="wtiles" aria-label="栏目">
    <a class="wtile" href="#home">{ui['book']}<b>学课目录</b><small>2027 Q1 · 含往季</small></a>
    <a class="wtile egg" href="#qa">{ui['spark']}<b>问题彩蛋</b><small>{ui['nqa']} 篇深度解答</small></a>
    <a class="wtile" href="#health">{ui['heart']}<b>健康</b><small>{ui['nhealth']} 篇科学分析</small></a>
    <a class="wtile" href="#ask">{ui['chat']}<b>提问区</b><small>一起问，一起查考</small></a>
  </nav>
  <div class="wnews" hidden></div>
  <p class="wresume" hidden></p>
  <details class="wstart fold">
    <summary><span class="ws-k">✦ 第一次来？</span><span class="ws-t">从这 3 篇入门开始</span>{ui['down']}</summary>
    <p class="ws-sub">如果觉得《但以理书》《启示录》有点深，可以先读这 3 篇最常被问到的问题：</p>
    <div class="ws-list">
      <a class="ws-it" href="trust.html" data-art="qa19" data-title="圣经可信吗？会不会是后人编的？"><span class="ws-no">No.18</span><span class="ws-q">圣经可信吗？会不会是后人编的？</span><span class="ws-go" aria-hidden="true">→</span></a>
      <a class="ws-it" href="pain.html" data-art="qa17" data-title="一个好上帝，为什么允许苦难？"><span class="ws-no">No.16</span><span class="ws-q">一个好上帝，为什么允许苦难？</span><span class="ws-go" aria-hidden="true">→</span></a>
      <a class="ws-it" href="faiths.html" data-art="qa34" data-title="宗教这么多，为什么偏偏是耶稣？"><span class="ws-no">No.33</span><span class="ws-q">宗教这么多，为什么偏偏是耶稣？</span><span class="ws-go" aria-hidden="true">→</span></a>
    </div>
    <p class="ws-more"><a href="#qa">查看全部 {ui['nqa']} 篇问题彩蛋 →</a></p>
  </details>
  <div class="wcard wprog">
    <p class="wk"><span>本周研读</span><b class="wmin"></b></p>
    <p class="wstars" aria-hidden="true">{stars}</p>
    <p class="wmsg m0">每读满 5 分钟点亮一颗星。点亮 12 颗星（本周累计 1 小时），上面的晨光会变成满天的荣光。</p>
    <p class="wmsg m1" hidden><b>本周你已在这里研读满 1 小时</b>，这是你第 <b class="wn">1</b> 周达成目标。<br>“你们要尝尝主恩的滋味，便知道他是美善。”（诗34:8）</p>
    <details class="wnote fold"><summary><span class="fs">时间怎么算？</span>{ui['down']}</summary><p>页面开着、你在阅读时才计时（停下 10 分钟不动就暂停）。时间记在这台设备的浏览器里，登录账号后各设备加起来；每周六晚上 12 点（北京时间）清零，重新计算。累计的“总使用时长”在“我的”里。</p></details>
  </div>
  <p class="wcredit">整理制作 · Ethan（HangZhou_XG）</p>
  <p class="wvisits" data-base="{VISITS_BASE}"><span hidden>本站累计访问 <b></b> 人次</span></p>
  <button class="wx" type="button" data-wclose aria-label="关闭首页，查看学课目录" hidden></button>
  <ol class="vpool" hidden>{items}</ol>
</div>
</div>
<div id="wtoast" class="wtoast" role="status" hidden>✦ 本周研读已满 1 小时！回到首页看看：晨光已经变成满天的荣光。</div>'''

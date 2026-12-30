"""2027年第1季《重大的启示预言》内联矢量逻辑图（SVG）。

全部采用站点 CSS 变量（--paper / --surface / --ink / --gold / --accent / --slate / --rule），
自动适配白天与夜间双色主题，手机窄屏清晰缩放无模糊、离线 HTML 零外链。
"""
import html as _h


def _t(x, y, s, cls='qt', anchor='middle'):
    return f'<text x="{x}" y="{y}" text-anchor="{anchor}" class="{cls}">{_h.escape(s)}</text>'


def intro_spiral():
    """导言总览图：全季十三课“重复并扩大”四层推进结构。"""
    W, H = 640, 408
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="全季十三课重复并扩大推进图">',
        # 顶层钥匙条（拉开行距，杜绝重叠）
        '<rect x="16" y="12" width="608" height="54" rx="10" class="qs-gold"/>',
        _t(320, 33, '第 1 课 · 打开预言的三把圣经钥匙', 'qt-b'),
        _t(320, 54, '历史研究法（顺历史读） · 以经解经（圣经自解表号） · 以基督为中心', 'qt-s'),
        # 向下引导箭头
        '<path d="M320 66v16m-5-5 5 5 5-5" class="qs-arr"/>',
    ]
    rows = [
        (86,  'qs-card', 'qs-pill-s', '第 2—3 课',  '但 2、7 章',   '搭起主干：列国依次兴衰，天上开庭为圣民伸冤'),
        (144, 'qs-card', 'qs-pill-s', '第 4—6 课',  '但 8、9 章',   '放大核心：70个七直指弥赛亚受死，2300日洁净天上圣所'),
        (202, 'qs-card', 'qs-pill-a', '第 7 课',    '太 24 章',     '耶稣亲讲：从耶路撒冷毁灭一路说到主驾云再来'),
        (260, 'qs-card', 'qs-pill-s', '第 8—11 课', '启 12—14 章', '拉开天幕：龙与兽攻击余民，三天使传永远的福音'),
    ]
    for y, card_cls, pill_cls, lno, book, desc in rows:
        out.append(f'<rect x="16" y="{y}" width="608" height="45" rx="10" class="{card_cls}"/>')
        out.append(f'<rect x="26" y="{y+9}" width="84" height="27" rx="7" class="{pill_cls}"/>')
        out.append(_t(68, y + 27, lno, 'qt-p'))
        out.append(_t(122, y + 27, book, 'qt-k', 'start'))
        out.append(_t(214, y + 27, desc, 'qt-m', 'start'))
        out.append(f'<path d="M68 {y+45}v12m-4-4 4 4 4-4" class="qs-arr2"/>')
    # 终点高亮卡
    out.append('<rect x="16" y="318" width="608" height="60" rx="12" class="qs-hi"/>')
    out.append(_t(320, 342, '第 12—13 课 · 终局与归宿：蒙福的盼望 · 与主同行', 'qt-hi'))
    out.append(_t(320, 365, '每一轮异象都把救主放大得更清楚——最终领我们悔改、和好，欢喜迎见主再来', 'qt-s'))
    out.append(_t(320, 396, '全季读法：不是四套互不相干的故事，而是同一条救赎长河一遍遍放大看清', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def dan2_statue():
    """第1课星期日图：但以理书第2章大像与世界帝国历史序列。"""
    W, H = 640, 476
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="但以理书第2章大像与历史帝国对照图">',
        _t(116, 24, '尼布甲尼撒所见大像', 'qt-h'),
        _t(426, 24, '圣经与世界历史对照', 'qt-h'),
        '<line x1="18" y1="34" x2="622" y2="34" class="qs-rule"/>',
    ]
    tiers = [
        (46,  116, 52, 'qs-m-gold',  '精金的头',     '但2:32、38',   '巴比伦帝国（约前605—前539年）', '圣经直接点名：“你就是那金头”'),
        (108, 152, 52, 'qs-m-silv',  '银胸与双臂',   '但2:32、39',   '玛代波斯（约前539—前331年）',   '双臂呼应玛代与波斯联合掌权'),
        (170, 136, 52, 'qs-m-brz',   '铜腹与腰',     '但2:32、39',   '希腊帝国（约前331—前168年）',   '亚历山大迅速兴起，掌管天下'),
        (232, 120, 52, 'qs-m-iron',  '铁的双腿',     '但2:33、40',   '罗马帝国（约前168—公元476年）', '坚壮如铁，打碎克制列国最久'),
        (294, 174, 54, 'qs-m-clay',  '半铁半泥的脚', '但2:33、41-43', '分裂的欧洲列国（公元476年至今）', '有强有弱，不能相合，直至末了'),
    ]
    for y, bw, bh, mcls, part, ref, empire, note in tiers:
        bx = 116 - bw // 2
        out.append(f'<rect x="{bx}" y="{y}" width="{bw}" height="{bh}" rx="9" class="{mcls}"/>')
        out.append(_t(116, y + 22, part, 'qt-b'))
        out.append(_t(116, y + 42, ref, 'qt-xs'))
        # 水平虚线连到右侧卡片
        out.append(f'<line x1="{bx + bw + 4}" y1="{y + bh//2}" x2="228" y2="{y + bh//2}" class="qs-dash"/>')
        out.append(f'<circle cx="230" cy="{y + bh//2}" r="3.5" class="qs-dot"/>')
        out.append(f'<rect x="238" y="{y}" width="386" height="{bh}" rx="9" class="qs-card"/>')
        out.append(_t(252, y + 22, empire, 'qt-k', 'start'))
        out.append(_t(252, y + 42, note, 'qt-m', 'start'))
    # 底部：非人手凿出来的石头
    out.append('<path d="M116 354v16m-5-5 5 5 5-5" class="qs-arr"/>')
    out.append('<rect x="18" y="374" width="606" height="72" rx="12" class="qs-hi"/>')
    out.append('<rect x="30" y="386" width="174" height="48" rx="9" class="qs-gold"/>')
    out.append(_t(117, 407, '非人手凿出的石头', 'qt-b'))
    out.append(_t(117, 426, '但2:34、44、45', 'qt-xs'))
    out.append(_t(218, 405, '天上的上帝必另立一国，永不败坏', 'qt-hi', 'start'))
    out.append(_t(218, 428, '前五步历史都已应验；最后一步，基督必再来建永恒之国', 'qt-s', 'start'))
    out.append(_t(320, 464, '“这梦准是这样，这讲解也是确实的。”（但2:45）', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def three_methods():
    """第1课星期三图：过去论、未来论与历史研究法时间轴一眼对比。"""
    W, H = 640, 396
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="三种预言读法在历史时间轴上的对比图">',
        # 顶部时间标尺
        '<line x1="138" y1="38" x2="614" y2="38" class="qs-axis"/>',
    ]
    milestones = [
        (146, '先知时代', '但以理'),
        (276, '十字架与使徒', '耶稣·保罗'),
        (438, '两千年教会历史', '从早期到今天'),
        (596, '基督复临', '永恒之国'),
    ]
    for mx, t1, t2 in milestones:
        out.append(f'<circle cx="{mx}" cy="38" r="4.5" class="qs-dot"/>')
        out.append(_t(mx, 21, t1, 'qt-xs'))
        out.append(_t(mx, 58, t2, 'qt-cap'))
        out.append(f'<line x1="{mx}" y1="66" x2="{mx}" y2="362" class="qs-vgrid"/>')

    # 行1：过去论
    y1 = 80
    out.append(f'<rect x="14" y="{y1}" width="612" height="78" rx="10" class="qs-card"/>')
    out.append(_t(72, y1 + 33, '过去论', 'qt-b'))
    out.append(_t(72, y1 + 54, 'Preterism', 'qt-xs'))
    out.append(f'<rect x="138" y="{y1+14}" width="128" height="26" rx="6" class="qs-pill-a"/>')
    out.append(_t(202, y1 + 31, '只算到古代就结束', 'qt-p'))
    out.append(f'<rect x="274" y="{y1+14}" width="336" height="26" rx="6" class="qs-gap"/>')
    out.append(_t(442, y1 + 31, '后面两千年一片空白', 'qt-muted'))
    out.append(_t(140, y1 + 62, '× 与圣经冲突：耶稣在公元31年把但以理指向未来（太24:15），保罗指向复临（帖后2:8）', 'qt-warn', 'start'))

    # 行2：未来论
    y2 = 172
    out.append(f'<rect x="14" y="{y2}" width="612" height="78" rx="10" class="qs-card"/>')
    out.append(_t(72, y2 + 33, '未来论', 'qt-b'))
    out.append(_t(72, y2 + 54, 'Futurism', 'qt-xs'))
    out.append(f'<rect x="138" y="{y2+14}" width="398" height="26" rx="6" class="qs-gap"/>')
    out.append(_t(337, y2 + 31, '跳过整整两千年教会历史', 'qt-muted'))
    out.append(f'<rect x="544" y="{y2+14}" width="66" height="26" rx="6" class="qs-pill-a"/>')
    out.append(_t(577, y2 + 31, '末后7年', 'qt-p'))
    out.append(_t(140, y2 + 62, '× 与圣经冲突：保罗明说“那不法的隐意已经发动”（帖后2:7），绝非全挤在最后几年', 'qt-warn', 'start'))

    # 行3：历史研究法（高亮推荐）
    y3 = 264
    out.append(f'<rect x="14" y="{y3}" width="612" height="90" rx="11" class="qs-hi"/>')
    out.append(_t(72, y3 + 37, '历史研究法', 'qt-hi'))
    out.append(_t(72, y3 + 58, 'Historicism', 'qt-xs'))
    out.append(f'<rect x="138" y="{y3+14}" width="472" height="30" rx="7" class="qs-gold"/>')
    out.append(_t(374, y3 + 34, '从巴比伦 → 十字架 → 两千年教会史 → 基督荣耀复临（连续不断）', 'qt-b'))
    out.append(_t(140, y3 + 68, '✓ 圣经自己的读法：但以理、耶稣、保罗与约翰全站在同一条贯通古今的历史长河里', 'qt-ok', 'start'))

    out.append(_t(320, 380, '只有历史研究法没有把两千年基督徒的历史从预言里抹掉：每个时代，天父都在看顾祂的教会', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def christ_center():
    """第1课星期四图：以基督为中心的启示预言辐射图。"""
    W, H = 640, 404
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="但以理书与启示录共同指向耶稣基督的中心结构图">',
        _t(110, 24, '《但以理书》中的基督', 'qt-h'),
        _t(530, 24, '《启示录》中的基督', 'qt-h'),
    ]
    left_cards = [
        (44,  '像人子的',     '但7:13、22',   '驾云受审，为圣民伸冤'),
        (126, '受膏君弥赛亚', '但9:25、26',   '按期降世，为人被剪除'),
        (208, '天象之君',     '但8:11、25',   '天上圣所的大祭司与统帅'),
        (290, '大君米迦勒',   '但10:21;12:1', '在大艰难中站起保护子民'),
    ]
    right_cards = [
        (44,  '被杀的羔羊',   '启5:6、9',     '用宝血买赎万民、洗净罪污'),
        (126, '行走金灯台间', '启1:20;2:1',   '亲手扶持、常与历代教会同在'),
        (208, '上帝之道',     '启19:13',      '凭真理与公义审判一切邪恶'),
        (290, '万王之王',     '启17:14;19:16', '胜过一切黑暗权势，荣耀再来'),
    ]
    # 连线到中心
    for y, _, _, _ in left_cards:
        cy = y + 34
        out.append(f'<path d="M210 {cy} C234 {cy} 240 200 254 200" class="qs-link"/>')
    for y, _, _, _ in right_cards:
        cy = y + 34
        out.append(f'<path d="M430 {cy} C406 {cy} 400 200 386 200" class="qs-link"/>')

    # 左右卡片
    for y, name, ref, sub in left_cards:
        out.append(f'<rect x="14" y="{y}" width="196" height="68" rx="10" class="qs-card"/>')
        out.append(_t(25, y + 25, name, 'qt-k', 'start'))
        out.append(_t(199, y + 25, ref, 'qt-xs', 'end'))
        out.append(_t(25, y + 49, sub, 'qt-m', 'start'))
    for y, name, ref, sub in right_cards:
        out.append(f'<rect x="430" y="{y}" width="196" height="68" rx="10" class="qs-card"/>')
        out.append(_t(441, y + 25, name, 'qt-k', 'start'))
        out.append(_t(615, y + 25, ref, 'qt-xs', 'end'))
        out.append(_t(441, y + 49, sub, 'qt-m', 'start'))

    # 中央金色光环
    out.append('<circle cx="320" cy="200" r="68" class="qs-halo"/>')
    out.append('<circle cx="320" cy="200" r="57" class="qs-center"/>')
    out.append(_t(320, 181, '耶稣基督', 'qt-ct'))
    out.append(_t(320, 203, '整部预言的中心', 'qt-cs'))
    out.append(_t(320, 223, '路24:27 · 约5:39', 'qt-cs'))

    out.append(_t(320, 386, '读懂预言的最高标准：不是记住多少兽和角，而是在每一章中央都看见耶稣', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def dan2_dan7_parallel():
    """第2课星期日图：但以理书第2章大像 × 第7章四兽平行对照图。"""
    W, H = 640, 468
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="但以理书第2章大像与第7章四兽平行对照图">',
        _t(116, 22, '但 2 章 · 地上眼光（大像）', 'qt-h'),
        _t(318, 22, '但 7 章 · 天上眼光（四兽）', 'qt-h'),
        _t(520, 22, '世界历史与归宿', 'qt-h'),
        '<line x1="14" y1="32" x2="626" y2="32" class="qs-rule"/>',
    ]
    rows = [
        (44,  'qs-m-gold', '精金的头',     '2:32、38', '带鹰翅的狮子',     '7:4',    '巴比伦帝国',   '约前605—前539年'),
        (106, 'qs-m-silv', '银胸与双臂',   '2:32、39', '口衔三肋骨的熊',   '7:5',    '玛代波斯帝国', '约前539—前331年'),
        (168, 'qs-m-brz',  '铜腹与腰',     '2:32、39', '四头四翅的豹',     '7:6',    '希腊帝国',     '约前331—前168年'),
        (230, 'qs-m-iron', '铁的双腿',     '2:33、40', '大铁牙可怕第四兽', '7:7',    '罗马帝国',     '约前168—公元476年'),
        (292, 'qs-m-clay', '半铁半泥十趾', '2:41-43',  '十角与兴起的小角', '7:7-8',  '分裂列国＋小角', '公元476年→1260年→末时'),
    ]
    for y, mcls, d2, r2, d7, r7, emp, yrs in rows:
        out.append(f'<rect x="14" y="{y}" width="186" height="50" rx="9" class="{mcls}"/>')
        out.append(_t(107, y + 21, d2, 'qt-b'))
        out.append(_t(107, y + 40, r2, 'qt-xs'))
        out.append(f'<path d="M204 {y+25}h16" class="qs-dash"/>')
        out.append(f'<rect x="224" y="{y}" width="190" height="50" rx="9" class="qs-card"/>')
        out.append(_t(319, y + 21, d7, 'qt-k'))
        out.append(_t(319, y + 40, r7, 'qt-xs'))
        out.append(f'<path d="M418 {y+25}h14" class="qs-dash"/>')
        out.append(f'<rect x="436" y="{y}" width="190" height="50" rx="9" class="qs-card"/>')
        out.append(_t(531, y + 21, emp, 'qt-k'))
        out.append(_t(531, y + 40, yrs, 'qt-m'))
    out.append('<path d="M320 346v16m-5-5 5 5 5-5" class="qs-arr"/>')
    out.append('<rect x="14" y="366" width="612" height="72" rx="12" class="qs-hi"/>')
    out.append(_t(320, 392, '共同高潮：非人手石头（但2:44）＝ 天上审判伸冤、圣民得永存之国（但7:22、27）', 'qt-hi'))
    out.append(_t(320, 417, '第7章不仅重复第2章的帝国顺序，更放大了小角迫害与天上审判的救赎真相', 'qt-s'))
    out.append(_t(320, 456, '“重复并扩大”铁律：同一条救赎历史，每一轮异象都把细节与恩典照得更亮', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def little_horn_marks():
    """第2课星期四图：但以理书第7章小角九大圣经特征与1260年时间锁。"""
    W, H = 640, 424
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="但以理书第7章小角九大特征与1260年预言速览图">',
        _t(320, 22, '圣经亲手画出的小角辨识清单（但 7:8、20-26）', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    marks = [
        ('1. 从第四兽十角中兴起', '兴起在西罗马分裂后的欧洲（7:8）'),
        ('2. 在十角之后兴起',     '晚于公元476年列国分裂（7:24）'),
        ('3. 拔除先前三角',       '连根除去三股拦阻势力（7:8、24）'),
        ('4. 与先前诸国不同',     '不只是政权，更是宗教与政权合一（7:24）'),
        ('5. 像人的眼与夸大的口', '以人意自居，向至高者说僭妄话（7:8、25）'),
        ('6. 折磨至高者的圣民',   '长期压迫忠守圣经的信徒（7:25）'),
        ('7. 企图改变节期和律法', '试图改动上帝的律法与敬拜时间（7:25）'),
        ('8. 掌权一载二载半载',   '3.5年＝1260日＝1260年（公元538—1798年）'),
        ('9. 终被天上审判除灭',   '国度必归至高者的圣民，存到永远（7:26、27）'),
    ]
    for i, (t1, t2) in enumerate(marks):
        col = i % 3
        row = i // 3
        x = 14 + col * 206
        y = 44 + row * 94
        cls = 'qs-hi' if i in (7, 8) else 'qs-card'
        out.append(f'<rect x="{x}" y="{y}" width="198" height="82" rx="10" class="{cls}"/>')
        out.append(_t(x + 12, y + 26, t1, 'qt-hi' if i in (7, 8) else 'qt-k', 'start'))
        # split t2 cleanly if > 15 chars
        if len(t2) > 15:
            mid = 14
            out.append(_t(x + 12, y + 48, t2[:mid], 'qt-m', 'start'))
            out.append(_t(x + 12, y + 66, t2[mid:], 'qt-m', 'start'))
        else:
            out.append(_t(x + 12, y + 52, t2, 'qt-m', 'start'))
    out.append('<rect x="14" y="330" width="612" height="62" rx="11" class="qs-gold"/>')
    out.append(_t(320, 354, '时间锁对照：但7:25（三载半）＝ 启12:14（三载半）＝ 启12:6（1260日）＝ 启13:5（42个月）', 'qt-b'))
    out.append(_t(320, 377, '依圣经一日顶一年原则（民14:34；结4:6）＝ 公元538年至1798年；辨认的是历史制度，对个人常存基督的爱', 'qt-s'))
    out.append(_t(320, 412, '九条特征同时严丝合缝，历史中唯有一处吻合——圣经自己替我们排除了胡乱猜测', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def dan7_judgment_court():
    """第3课星期一图：但以理书第7章天上审判庭与人子伸冤图。"""
    W, H = 640, 412
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="但以理书第7章天上审判庭与人子伸冤图">',
        # 顶层宝座
        '<rect x="140" y="14" width="360" height="62" rx="12" class="qs-gold"/>',
        _t(320, 38, '亘古常在者坐宝座（但 7:9、10）', 'qt-b'),
        _t(320, 59, '圣洁公义的审判主 · 千万天使侍立 · 案卷公开展开', 'qt-s'),
        '<path d="M320 76v22m-5-5 5 5 5-5" class="qs-arr"/>',
        # 中央三角色并行
        '<rect x="16" y="102" width="184" height="126" rx="10" class="qs-pill-a"/>',
        _t(108, 128, '控告与受审者', 'qt-k'),
        _t(108, 152, '小角与兽的权势', 'qt-m'),
        _t(108, 174, '曾夸大亵渎、折磨圣民', 'qt-xs'),
        _t(108, 196, '撒但作弟兄的控告者', 'qt-xs'),
        _t(108, 214, '（但7:25；启12:10）', 'qt-xs'),

        '<rect x="218" y="98" width="204" height="134" rx="12" class="qs-hi"/>',
        _t(320, 126, '像人子的 · 耶稣基督', 'qt-hi'),
        _t(320, 150, '驾天云来到父面前（7:13）', 'qt-b'),
        _t(320, 174, '既是我们的辩护中保（约一2:1）', 'qt-s'),
        _t(320, 195, '又是体恤软弱的大祭司（来4:15）', 'qt-s'),
        _t(320, 216, '凭宝血领受永恒国度（7:14）', 'qt-ok'),

        '<rect x="440" y="102" width="184" height="126" rx="10" class="qs-pill-s"/>',
        _t(532, 128, '至高者的圣民', 'qt-k'),
        _t(532, 152, '凭信藏身在基督里', 'qt-m'),
        _t(532, 174, '靠羔羊宝血罪得赦免', 'qt-xs'),
        _t(532, 196, '在逼迫冤屈中仰望主', 'qt-xs'),
        _t(532, 214, '（罗8:1、33-34）', 'qt-xs'),

        # 汇聚到判决结果
        '<path d="M108 228v18h424v-18M320 232v30m-5-5 5 5 5-5" class="qs-arr"/>',
        '<rect x="16" y="266" width="608" height="110" rx="12" class="qs-card"/>',
        _t(320, 294, '天上法庭的最终判决（但 7:22、26、27）', 'qt-b'),
        '<rect x="30" y="308" width="276" height="54" rx="8" class="qs-pill-a"/>',
        _t(168, 331, '对小角与恶势力', 'qt-warn'),
        _t(168, 351, '夺去权柄，彻底毁坏灭绝直到终结', 'qt-m'),
        '<rect x="334" y="308" width="276" height="54" rx="8" class="qs-gold"/>',
        _t(472, 331, '对至高者的圣民', 'qt-ok'),
        _t(472, 351, '为圣民伸冤，得国享受直到永永远远', 'qt-b'),
        _t(320, 398, '信靠耶稣的人面向天上审判庭，心里不是发抖，而是踏实、感恩与盼望', 'qt-cap'),
        '</svg>',
    ]
    return '\n'.join(out)


def three_phase_judgment():
    """第3课星期三图：圣经末世审判三阶段时间轴（但7章 × 启20章）。"""
    W, H = 640, 368
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="圣经末世审判三阶段时间轴">',
        '<line x1="36" y1="42" x2="604" y2="42" class="qs-axis"/>',
        '<circle cx="116" cy="42" r="5" class="qs-dot"/>',
        '<circle cx="320" cy="42" r="5" class="qs-dot"/>',
        '<circle cx="524" cy="42" r="5" class="qs-dot"/>',
        _t(116, 22, '基督复临之前', 'qt-k'),
        _t(320, 22, '复临后 · 千禧年', 'qt-k'),
        _t(524, 22, '千禧年结束之后', 'qt-k'),
    ]
    cols = [
        (16,  'qs-hi',   '第一阶段 · 查案审判', '地点：天上圣所', '对象：历代信主之人', '依据：但7:9-10；启14:7', '在基督再来带赏赐前', '公开显明谁属基督、为圣民伸冤'),
        (220, 'qs-card', '第二阶段 · 复审审判', '地点：天上宝座', '对象：恶人与堕落天使', '依据：启20:4；林前6:2-3', '得救圣徒同坐审判席', '亲自查验案卷，解开一切疑问'),
        (424, 'qs-card', '第三阶段 · 执行审判', '地点：白色大宝座前', '对象：撒但与不悔改恶人', '依据：启20:11-15；玛4:1', '全宇宙一致称颂公义', '彻底清除罪恶，新天新地降临'),
    ]
    for x, ccls, h1, p1, p2, p3, p4, p5 in cols:
        out.append(f'<rect x="{x}" y="62" width="200" height="248" rx="11" class="{ccls}"/>')
        out.append(_t(x + 100, 90, h1, 'qt-hi' if ccls == 'qs-hi' else 'qt-b'))
        out.append(f'<line x1="{x+14}" y1="102" x2="{x+186}" y2="102" class="qs-rule"/>')
        out.append(_t(x + 14, 128, p1, 'qt-k', 'start'))
        out.append(_t(x + 14, 154, p2, 'qt-m', 'start'))
        out.append(_t(x + 14, 180, p3, 'qt-xs', 'start'))
        out.append(f'<rect x="{x+12}" y="200" width="176" height="94" rx="8" class="qs-gold"/>' if ccls == 'qs-hi' else f'<rect x="{x+12}" y="200" width="176" height="94" rx="8" class="qs-pill-s"/>')
        out.append(_t(x + 100, 232, p4, 'qt-p'))
        out.append(_t(x + 100, 258, p5[:11], 'qt-m'))
        if len(p5) > 11:
            out.append(_t(x + 100, 278, p5[11:], 'qt-m'))
    out.append('<path d="M216 186h4M420 186h4" class="qs-arr"/>')
    out.append('<rect x="16" y="322" width="608" height="34" rx="9" class="qs-gold"/>')
    out.append(_t(320, 344, '审判的目的不是让上帝自己知道谁得救，而是让全宇宙看见天父行事全然透明、公义且满有慈爱', 'qt-b'))
    out.append('</svg>')
    return '\n'.join(out)


def dan8_vision_map():
    """第4课星期一图：但以理书第8章公绵羊、公山羊、小角与2300日推进图。"""
    W, H = 640, 392
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="但以理书第8章圣所祭牲、小角扩张与2300日推进图">',
        _t(320, 22, '从地上帝国转向天上圣所（但 8 章四幕推进）', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    steps = [
        (46,  'qs-m-silv', '第 1 幕 · 公绵羊', '但8:3-4、20', '玛代波斯（双角一高一低）', '赎罪日祭牲入画，从波斯起笔跳过将倾的巴比伦'),
        (114, 'qs-m-brz',  '第 2 幕 · 公山羊', '但8:5-8、21', '希腊帝国（大角折断生四角）', '亚历山大疾行如飞，死后帝国分裂为四块'),
        (182, 'qs-pill-a', '第 3 幕 · 小角兴起', '但8:9-12',  '由横转纵：罗马帝国 → 属灵篡权', '先向南、东、荣美之地扩张，再向上直攻天象之君与圣所'),
    ]
    for y, lcls, k1, r1, t1, t2 in steps:
        out.append(f'<rect x="16" y="{y}" width="178" height="54" rx="9" class="{lcls}"/>')
        out.append(_t(105, y + 23, k1, 'qt-b'))
        out.append(_t(105, y + 43, r1, 'qt-xs'))
        out.append(f'<path d="M198 {y+27}h18" class="qs-dash"/>')
        out.append(f'<rect x="220" y="{y}" width="404" height="54" rx="9" class="qs-card"/>')
        out.append(_t(234, y + 23, t1, 'qt-k', 'start'))
        out.append(_t(234, y + 43, t2, 'qt-m', 'start'))
        out.append(f'<path d="M105 {y+54}v14m-4-4 4 4 4-4" class="qs-arr2"/>')
    # 第4幕高亮
    out.append('<rect x="16" y="256" width="608" height="96" rx="12" class="qs-hi"/>')
    out.append(_t(320, 282, '第 4 幕 · 天庭的回答：到二千三百日，圣所就必洁净（但 8:13、14）', 'qt-hi'))
    out.append('<rect x="30" y="294" width="280" height="44" rx="8" class="qs-card"/>')
    out.append(_t(170, 313, '小角践踏真理与“常献的”有尽头', 'qt-k'))
    out.append(_t(170, 331, '天上真圣所与真理终必得伸冤与复原', 'qt-m'))
    out.append('<rect x="330" y="294" width="280" height="44" rx="8" class="qs-gold"/>')
    out.append(_t(470, 313, '接续第 9 章：七十个七从 2300 年截出', 'qt-b'))
    out.append(_t(470, 331, '公元前457年 → 十字架 → 公元1844年', 'qt-s'))
    out.append(_t(320, 376, '“异象（mar’eh）”一词把但8:26与但9:23紧扣在一起：第9章正是第8章2300日的起点说明', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def sanctuary_daily_truth():
    """第4课星期三图：天上真圣所代求 vs 小角篡改真理对照图。"""
    W, H = 640, 376
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="天上真圣所代求与小角篡改真理对照图">',
        '<rect x="16" y="14" width="290" height="316" rx="12" class="qs-hi"/>',
        _t(161, 42, '天上真圣所 · 基督的“常献的”', 'qt-hi'),
        _t(161, 62, '希伯来书 7—9 章 · 但 8:11', 'qt-xs'),
        '<line x1="30" y1="74" x2="292" y2="74" class="qs-rule"/>',

        '<rect x="334" y="14" width="290" height="316" rx="12" class="qs-card"/>',
        _t(479, 42, '地上小角 · 属灵篡改与遮挡', 'qt-warn'),
        _t(479, 62, '但 8:11-12 · 帖后 2:3-4', 'qt-xs'),
        '<line x1="348" y1="74" x2="610" y2="74" class="qs-rule"/>',
    ]
    pairs = [
        (88,  '唯一大祭司与中保', '耶稣基督（提前2:5；来8:1-2）', '地上神职取代唯一中保', '把信徒的视线引向人的中介'),
        (164, '一次献上永远有效的祭', '十字架宝血（来10:12）', '不断重演的礼仪与功德', '遮蔽白白恩典的完全足够'),
        (240, '高举圣经与上帝律法', '神的话是脚前灯（诗119:105）', '将真理抛在地上', '人定传统高过圣经明文'),
    ]
    for y, l1, l2, r1, r2 in pairs:
        out.append(f'<rect x="30" y="{y}" width="262" height="62" rx="9" class="qs-gold"/>')
        out.append(_t(161, y + 25, l1, 'qt-b'))
        out.append(_t(161, y + 47, l2, 'qt-s'))
        out.append(f'<circle cx="320" cy="{y+31}" r="12" class="qs-card"/>')
        out.append(_t(320, y + 35, 'vs', 'qt-xs'))
        out.append(f'<rect x="348" y="{y}" width="262" height="62" rx="9" class="qs-pill-a"/>')
        out.append(_t(479, y + 25, r1, 'qt-k'))
        out.append(_t(479, y + 47, r2, 'qt-m'))
    out.append(_t(320, 356, '结论：末世圣所洁净就是要挪开一切遮挡，让万民重新直面在天上圣所为我们代求的耶稣', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def dan9_70weeks_timeline():
    """第5课星期四图：但以理书第8—9章“七十个七”与“2300日”精确年代轴。"""
    W, H = 640, 396
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="但以理书第8至9章七十个七与2300日精确年代轴">',
        _t(320, 22, '全长：二千三百日＝2300年（但 8:14；公元前457年 → 公元1844年）', 'qt-h'),
        # 顶层2300年总跨度条
        '<rect x="24" y="34" width="592" height="24" rx="7" class="qs-pill-s"/>',
        _t(320, 50, '2300 年总跨度（公元前457年秋 — 公元1844年秋）', 'qt-p'),
        # 截出：490年 vs 1810年
        '<rect x="24" y="68" width="388" height="28" rx="7" class="qs-gold"/>',
        _t(218, 86, '“截出”（nechtakh）七十个七＝490年（前457—公元34年）', 'qt-b'),
        '<rect x="420" y="68" width="196" height="28" rx="7" class="qs-card"/>',
        _t(518, 86, '余下 1810 年（公元34—1844）', 'qt-m'),
        # 三小段细分：7个七(49) + 62个七(434) + 1个七(7)
        '<rect x="24" y="106" width="84" height="22" rx="5" class="qs-card"/>',
        _t(66, 121, '7个七=49年', 'qt-xs'),
        '<rect x="114" y="106" width="166" height="22" rx="5" class="qs-card"/>',
        _t(197, 121, '62个七＝434年', 'qt-xs'),
        '<rect x="286" y="106" width="126" height="22" rx="5" class="qs-hi"/>',
        _t(349, 121, '最后1个七＝7年', 'qt-ok'),
        # 主时间轴线
        '<line x1="24" y1="158" x2="616" y2="158" class="qs-axis"/>',
    ]
    pts = [
        (36,  '前457', '亚达薛西', '出令重建城', '拉7:7-26', False),
        (114, '前408', '圣城建成', '街道濠沟完工', '但9:25', False),
        (286, '公元27', '耶稣受洗', '圣灵膏立弥赛亚', '路3:21-22', True),
        (349, '公元31', '十架受死', '一七之半止息祭', '太27:51', True),
        (412, '公元34', '司提反殉道', '福音向外邦广传', '徒7:59', False),
        (596, '1844年', '圣所洁净', '末世赎罪日开启', '但8:14', True),
    ]
    for x, yr, t1, t2, ref, hi in pts:
        out.append(f'<line x1="{x}" y1="132" x2="{x}" y2="158" class="qs-vgrid"/>')
        out.append(f'<circle cx="{x}" cy="158" r="{6 if hi else 4.5}" class="qs-dot"/>')
        out.append(_t(x, 180, yr, 'qt-hi' if hi else 'qt-k'))
    # 下方6张说明卡（两排3列，杜绝拥挤）
    cards = [
        (16,  198, 'qs-card', '① 公元前457年秋', '亚达薛西王第七年出令', '恢复城政与自治的诏令（拉7）'),
        (220, 198, 'qs-card', '② 公元前408年',   '7个七（49年）满期',   '耶路撒冷艰难中完工（但9:25）'),
        (424, 198, 'qs-hi',   '③ 公元27年秋',    '69个七（483年）直抵', '耶稣受洗宣告日期满了（可1:15）'),
        (16,  282, 'qs-hi',   '④ 公元31年春',    '一七之半（3年半）',   '弥赛亚被剪除祭祀止息（但9:27）'),
        (220, 282, 'qs-card', '⑤ 公元34年秋',    '70个七（490年）满期', '司提反殉道福音向外邦（徒7—8）'),
        (424, 282, 'qs-gold', '⑥ 公元1844年秋',  '2300年满期',         '天上圣所洁净审判展开（但8:14）'),
    ]
    for x, y, ccls, h1, h2, h3 in cards:
        out.append(f'<rect x="{x}" y="{y}" width="198" height="72" rx="10" class="{ccls}"/>')
        out.append(_t(x + 12, y + 23, h1, 'qt-hi' if ccls == 'qs-hi' else 'qt-b', 'start'))
        out.append(_t(x + 12, y + 43, h2, 'qt-k', 'start'))
        out.append(_t(x + 12, y + 61, h3, 'qt-xs', 'start'))
    out.append(_t(320, 380, '算法提示：历史纪年没有“公元0年”，公元前457年秋 + 483年 = 公元27年秋，+ 2300年 = 公元1844年秋', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def day_of_atonement_compare():
    """第6课星期二图：利16章地上赎罪日 ↔ 希伯来书天上真圣所对照图。"""
    W, H = 640, 388
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="地上赎罪日与天上真圣所对照图">',
        _t(166, 22, '地上会幕的影像（出25；利16）', 'qt-h'),
        _t(474, 22, '天上真圣所的实体（希伯来书）', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    rows = [
        (46,  '外院祭坛 · 羔羊流血', '罪人按手认罪，祭牲代死', '各各他十字架（来10:12）', '耶稣一次献上自己，赎罪祭物完全成就', False),
        (124, '圣所平日 · 常献代求', '祭司每天带血进圣所，罪转入圣所', '天上圣所代求（来7:25）', '升天大祭司把宝血恩典施行给每个悔改者', False),
        (202, '至圣所 · 一年一度赎罪日', '七月初十洁净圣所，会众刻苦己心', '1844年起末世赎罪日（但8:14）', '复临前查案审判与洁净，涂抹圣民罪迹', True),
        (280, '阿撒泻勒活公山羊', '洁净完毕后担罪责赶入无人旷野', '千禧年捆绑与终结（启20章）', '撒但担负挑起罪恶的罪责，罪恶彻底除灭', False),
    ]
    for y, l1, l2, r1, r2, hi in rows:
        out.append(f'<rect x="16" y="{y}" width="276" height="64" rx="10" class="{"qs-gold" if hi else "qs-card"}"/>')
        out.append(_t(30, y + 25, l1, 'qt-b', 'start'))
        out.append(_t(30, y + 48, l2, 'qt-m', 'start'))
        out.append(f'<path d="M296 {y+32}h36m-6-5 6 5-6 5" class="qs-arr"/>')
        out.append(f'<rect x="336" y="{y}" width="288" height="64" rx="10" class="{"qs-hi" if hi else "qs-card"}"/>')
        out.append(_t(350, y + 25, r1, 'qt-hi' if hi else 'qt-k', 'start'))
        out.append(_t(350, y + 48, r2, 'qt-m', 'start'))
    out.append(_t(320, 372, '十字架完成赎罪的“祭物”，天上真圣所完成救恩的“施行、洁净与罪恶彻底除根”', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def dan7_dan8_sanctuary():
    """第6课星期三图：但7章天上审判 ↔ 但8章圣所洁净平行图。"""
    W, H = 640, 368
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="但以理书第7章天上审判与第8章圣所洁净平行图">',
        _t(170, 22, '《但以理书》第 7 章', 'qt-h'),
        _t(470, 22, '《但以理书》第 8 章', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    rows = [
        (44,  '狮子（巴比伦）',         '（巴比伦已近尾声，略过）', False),
        (92,  '熊（玛代波斯）',         '双角公绵羊（玛代波斯）', False),
        (140, '四头豹（希腊）',         '公山羊与四角（希腊）', False),
        (188, '铁牙第四兽 ＋ 小角1260年', '小角由横转纵，践踏圣所与真理', False),
        (238, '天上开庭审判、为圣民伸冤（7:9-14、22）', '到2300日，圣所就必洁净/伸冤（8:14）', True),
    ]
    for y, left, right, hi in rows:
        bh = 58 if hi else 38
        out.append(f'<rect x="16" y="{y}" width="276" height="{bh}" rx="9" class="{"qs-hi" if hi else "qs-card"}"/>')
        out.append(_t(154, y + (bh // 2 + 5), left, 'qt-hi' if hi else 'qt-k'))
        out.append(f'<path d="M298 {y+bh//2}h44" class="qs-dash"/>')
        out.append(f'<circle cx="320" cy="{y+bh//2}" r="10" class="{"qs-gold" if hi else "qs-card"}"/>')
        out.append(_t(320, y + bh // 2 + 4, '＝', 'qt-b'))
        out.append(f'<rect x="348" y="{y}" width="276" height="{bh}" rx="9" class="{"qs-hi" if hi else "qs-card"}"/>')
        out.append(_t(486, y + (bh // 2 + 5), right, 'qt-hi' if hi else 'qt-k'))
    out.append('<rect x="16" y="308" width="608" height="44" rx="10" class="qs-gold"/>')
    out.append(_t(320, 335, '两章完全平行：小角之后、复临之前的同一件天上大事＝复临前查案审判（末世赎罪日）', 'qt-b'))
    out.append('</svg>')
    return '\n'.join(out)


def matt24_dual_horizon():
    """第7课星期二图：马太福音第24章耶稣橄榄山预言双重视野图。"""
    W, H = 640, 386
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="马太福音第24章耶稣橄榄山预言双重视野图">',
        '<rect x="16" y="14" width="608" height="48" rx="10" class="qs-gold"/>',
        _t(320, 35, '门徒的双重提问（太 24:3）', 'qt-b'),
        _t(320, 54, '“什么时候有这些事（圣殿被毁）？” ＋ “你降临和世界的末了有什么预兆呢？”', 'qt-s'),
        '<path d="M122 62v18m-4-4 4 4 4-4M320 62v18m-4-4 4 4 4-4M518 62v18m-4-4 4 4 4-4" class="qs-arr2"/>',
    ]
    cols = [
        (16,  'qs-card', '近景 · 公元31—70年', '圣殿被毁与逃生信号',
         '罗马军围困耶路撒冷', '“行毁坏可憎的”（24:15）', '公元66年退兵，信徒逃比拉', '公元70年城毁竟无一信徒丧命'),
        (220, 'qs-card', '中景 · 教会历代与中世纪', '大灾难与福音广传',
         '1260年漫长属灵大患难', '为选民这日子必减少（24:22）', '假基督假先知层出迷惑', '天国福音必传遍天下作见证'),
        (424, 'qs-hi',   '远景 · 末时与主再来', '宇宙预兆与荣耀降临',
         '日月变黑众星坠落（24:29）', '如闪电从东照到西（24:27）', '人子驾云荣耀降临（24:30）', '天使从四风招聚选民团圆'),
    ]
    for x, ccls, h1, h2, l1, l2, l3, l4 in cols:
        out.append(f'<rect x="{x}" y="84" width="200" height="222" rx="11" class="{ccls}"/>')
        out.append(_t(x + 100, 110, h1, 'qt-hi' if ccls == 'qs-hi' else 'qt-b'))
        out.append(_t(x + 100, 130, h2, 'qt-xs'))
        out.append(f'<line x1="{x+14}" y1="142" x2="{x+186}" y2="142" class="qs-rule"/>')
        out.append(_t(x + 14, 168, '· ' + l1, 'qt-m', 'start'))
        out.append(_t(x + 14, 200, '· ' + l2, 'qt-m', 'start'))
        out.append(_t(x + 14, 232, '· ' + l3, 'qt-m', 'start'))
        out.append(_t(x + 14, 264, '· ' + l4, 'qt-k' if ccls == 'qs-hi' else 'qt-m', 'start'))
    out.append('<rect x="16" y="320" width="608" height="48" rx="10" class="qs-pill-s"/>')
    out.append(_t(320, 341, '耶稣的吩咐：那日子那时辰“惟独父知道”（24:36）——绝不猜日期，乃要清醒警醒、忠心分粮', 'qt-b'))
    out.append(_t(320, 359, '正如公元70年字字应验保护了顺命门徒，基督荣耀再来的应许同样分毫不差', 'qt-xs'))
    out.append('</svg>')
    return '\n'.join(out)


def rev12_three_acts():
    """第8课星期三图：启示录第12章善恶大争战三幕全景图。"""
    W, H = 640, 396
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="启示录第12章善恶大争战三幕全景图">',
        _t(320, 22, '天上到地上的大争战：从起初叛乱到末后余民（启 12 章）', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    acts = [
        (46,  'qs-card', 'qs-pill-s', '第一幕 · 天上', '米迦勒与龙争战（12:7-9）',
         '大龙古蛇被摔在地上，带着三分之一天使堕落；控告弟兄的仇敌从此失去天上地位'),
        (134, 'qs-hi',   'qs-gold',   '第二幕 · 十架', '男孩降生、受死与升天（12:4-5、10-11）',
         '龙企图吞吃男孩失败；耶稣十架败坏魔鬼、升天坐宝座，救恩就此定局！'),
        (222, 'qs-card', 'qs-pill-a', '第三幕 · 旷野', '妇人蒙保守1260日（12:6、14-16）',
         '教会在1260年大逼迫中蒙天父养育，地开口吞了龙吐出的大水，护佑忠心子民'),
    ]
    for y, ccls, pcls, tag, title, desc in acts:
        out.append(f'<rect x="16" y="{y}" width="608" height="72" rx="11" class="{ccls}"/>')
        out.append(f'<rect x="28" y="{y+18}" width="112" height="36" rx="8" class="{pcls}"/>')
        out.append(_t(84, y + 41, tag, 'qt-b'))
        out.append(_t(156, y + 29, title, 'qt-hi' if ccls == 'qs-hi' else 'qt-k', 'start'))
        out.append(_t(156, y + 52, desc, 'qt-m', 'start'))
        out.append(f'<path d="M84 {y+72}v14m-4-4 4 4 4-4" class="qs-arr2"/>')
    out.append('<rect x="16" y="310" width="608" height="62" rx="12" class="qs-gold"/>')
    out.append(_t(320, 334, '末后高潮 · 龙向其余的儿女（余民）发怒（启 12:17）', 'qt-b'))
    out.append(_t(320, 357, '余民两大记号：守上帝诫命 ＋ 为耶稣作见证（启19:10） · 得胜秘诀：羔羊的血和所见证的道（12:11）', 'qt-s'))
    out.append(_t(320, 388, '十字架已经宣判了大龙的死刑；仇敌如今气忿忿的，恰因知道自己的时候不多了（启12:12）', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def rev13_sea_beast():
    """第9课星期一图：启示录第13章海中兽与但以理书第7章对照图。"""
    W, H = 640, 396
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="启示录第13章海中兽与但以理书第7章印证图">',
        _t(170, 22, '《但以理书》第 7 章', 'qt-h'),
        _t(470, 22, '《启示录》第 13 章海中兽', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    rows = [
        (44,  '狮（巴比伦）＋熊（波斯）＋豹（希腊）', '狮口 ＋ 熊脚 ＋ 豹身（合成一体，13:2）', False),
        (94,  '可怕第四兽与十角（罗马及分裂列国）', '龙把座位和大权柄给这十角兽（13:1-2）', False),
        (144, '小角向至高者说夸大的话（7:25）', '赐给它说夸大亵渎话的口（13:5-6）', False),
        (194, '折磨至高者的圣民（7:25）', '任凭它与圣徒争战并且得胜（13:7）', False),
        (244, '掌权“一载、二载、半载”（7:25）', '任意而行“四十二个月”＝1260年（13:5）', True),
    ]
    for y, l, r, hi in rows:
        out.append(f'<rect x="16" y="{y}" width="276" height="40" rx="8" class="{"qs-gold" if hi else "qs-card"}"/>')
        out.append(_t(154, y + 25, l, 'qt-b' if hi else 'qt-m'))
        out.append(f'<path d="M298 {y+20}h44" class="qs-dash"/>')
        out.append(f'<circle cx="320" cy="{y+20}" r="10" class="{"qs-hi" if hi else "qs-card"}"/>')
        out.append(_t(320, y + 24, '↔', 'qt-b'))
        out.append(f'<rect x="348" y="{y}" width="276" height="40" rx="8" class="{"qs-hi" if hi else "qs-card"}"/>')
        out.append(_t(486, y + 25, r, 'qt-hi' if hi else 'qt-k'))
    # 底部：真羔羊 vs 假冒兽
    out.append('<rect x="16" y="298" width="296" height="68" rx="10" class="qs-hi"/>')
    out.append(_t(164, 323, '真羔羊 · 耶稣基督（启5:6；1:18）', 'qt-hi'))
    out.append(_t(164, 348, '曾被杀（esphagmenon）又活了，赐人生命册', 'qt-s'))
    out.append('<rect x="328" y="298" width="296" height="68" rx="10" class="qs-pill-a"/>')
    out.append(_t(476, 323, '假冒兽 · 死伤医好（启13:3、4）', 'qt-warn'))
    out.append(_t(476, 348, '模仿“似受死伤却医好”，诱人问“谁能比这兽”', 'qt-m'))
    out.append(_t(320, 384, '启13:3与启5:6在希腊文竟用同一个词“似被杀”——仇敌最深的诡计就是高仿耶稣', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def rev13_two_beasts_test():
    """第10课星期三图：启示录第13章伪三位一体与末后敬拜考验图。"""
    W, H = 640, 396
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="启示录第13章伪三位一体与末后敬拜考验图">',
        _t(166, 22, '天上的真三位一体（单配得敬拜）', 'qt-h'),
        _t(474, 22, '启 13 章的属灵假冒（伪三位一体）', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    rows = [
        (46,  '圣父 · 坐宝座的创造主', '把权柄与宝座赐给圣子（启4—5）', '大龙 · 撒但（启12:9）', '把能力、座位和大权柄给海兽（13:2）'),
        (124, '圣子 · 被杀复活的羔羊', '死而复活，领万民归向天父（启5:6）', '海中兽（启13:1-10）', '似受死伤却医好，强夺全地敬拜（13:3-4）'),
        (202, '圣灵 · 五旬节降火作见证', '荣耀基督，把上帝律法写进心里', '地中两角兽（启13:11-18）', '行大奇事叫火降下，立兽像逼人受兽印'),
    ]
    for y, l1, l2, r1, r2 in rows:
        out.append(f'<rect x="16" y="{y}" width="276" height="64" rx="10" class="qs-gold"/>')
        out.append(_t(30, y + 25, l1, 'qt-b', 'start'))
        out.append(_t(30, y + 48, l2, 'qt-s', 'start'))
        out.append(f'<circle cx="320" cy="{y+32}" r="12" class="qs-card"/>')
        out.append(_t(320, y + 36, 'vs', 'qt-xs'))
        out.append(f'<rect x="348" y="{y}" width="276" height="64" rx="10" class="qs-pill-a"/>')
        out.append(_t(362, y + 25, r1, 'qt-warn', 'start'))
        out.append(_t(362, y + 48, r2, 'qt-m', 'start'))
    out.append('<rect x="16" y="282" width="608" height="84" rx="12" class="qs-hi"/>')
    out.append(_t(320, 308, '终极分水岭：自由里的真爱敬拜 vs 强迫下的虚假顺从', 'qt-hi'))
    out.append(_t(320, 332, '上帝的印记（创造主主权 · 诚心爱主守诫命）  ↔  兽的印记（额上认同或手上妥协 · 666人的数目）', 'qt-b'))
    out.append(_t(320, 354, '靠的不是害怕或算密码，而是像但3章火窑里的三少年：单凭信靠紧跟圣经与救主同行', 'qt-s'))
    out.append(_t(320, 386, '真羔羊永远说“愿意的，都可以来”（启22:17）；唯有假冒者才靠奇事与威吓逼人低头', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def three_angels_structure():
    """第11课星期三图：启示录第14章三天使信息核心结构图。"""
    W, H = 640, 408
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="启示录第14章三天使信息核心结构图">',
        # 顶层地基：永远的福音
        '<rect x="16" y="14" width="608" height="58" rx="11" class="qs-hi"/>',
        _t(320, 38, '整段信息的根基：永远的福音（启 14:6）', 'qt-hi'),
        _t(320, 59, '基督在十字架上的白白救恩传给各国、各族、各方、各民——三位天使的呼喊全都立在恩典上', 'qt-s'),
        '<path d="M116 72v18m-4-4 4 4 4-4M320 72v18m-4-4 4 4 4-4M524 72v18m-4-4 4 4 4-4" class="qs-arr"/>',
    ]
    angels = [
        (16,  'qs-gold',   '第一天使（14:6-7）', '敬拜创造主',
         [(0, '· 应当敬畏上帝'), (0, '· 将荣耀归给祂'), (0, '· 祂审判时候到了'), (0, '· 敬拜创造天地海'), (10, '和众水泉源的主')], '（直引出20:11安息日）'),
        (220, 'qs-card',   '第二天使（14:8）',   '巴比伦倾倒了',
         [(0, '· 巴比伦大城倾倒'), (0, '· 揭露假教导混乱'), (0, '· 拒绝靠人自救的'), (10, '巴别塔骄傲之路'), (0, '· 呼召神儿女归回')], '（参启18:4温柔呼唤）'),
        (424, 'qs-pill-a', '第三天使（14:9-11）', '拒绝兽像与兽印',
         [(0, '· 严正警告拜兽与'), (10, '受兽印的沉重结局'), (0, '· 严厉背后藏深爱'), (0, '· 如火场外急迫拉人'), (0, '· 催人彻底归向基督')], '（单单忠于羔羊）'),
    ]
    for x, ccls, h1, h2, lines, foot in angels:
        out.append(f'<rect x="{x}" y="94" width="200" height="206" rx="11" class="{ccls}"/>')
        out.append(_t(x + 100, 118, h1, 'qt-b'))
        out.append(_t(x + 100, 138, h2, 'qt-hi' if ccls == 'qs-gold' else 'qt-k'))
        out.append(f'<line x1="{x+14}" y1="150" x2="{x+186}" y2="150" class="qs-rule"/>')
        for li, (dx, txt) in enumerate(lines):
            out.append(_t(x + 14 + dx, 174 + li * 21.5, txt, 'qt-m', 'start'))
        out.append(_t(x + 100, 286, foot, 'qt-xs'))
    out.append('<path d="M116 300v12h408v-12M320 300v22m-5-5 5 5 5-5" class="qs-arr"/>')
    out.append('<rect x="16" y="326" width="608" height="58" rx="11" class="qs-gold"/>')
    out.append(_t(320, 350, '最终结出的果子（启 14:12）：“圣徒的忍耐就在此；他们是守上帝诫命和耶稣真道的。”', 'qt-b'))
    out.append(_t(320, 372, '福音（信心）与律法（顺服）在耶稣里手拉手——不是靠守诫命换救恩，而是蒙了恩典甘心爱主顺从', 'qt-s'))
    out.append(_t(320, 400, '三天使信息不是冷冰冰的定罪书，而是主再来前传向全人类最恳切、最温柔的最后福音邀请', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def second_coming_marks():
    """第12课星期二图：基督真复临四大圣经特征 vs 假冒迷惑对照图。"""
    W, H = 640, 388
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="基督真复临四大圣经特征与假冒迷惑对照图">',
        _t(166, 22, '圣经明说的真复临（四大铁证）', 'qt-h'),
        _t(474, 22, '末世常见的假冒与误解', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    rows = [
        (46,  '1. 亲自降临（真实位格）', '“这离开你们的耶稣……还要怎样来”（徒1:11）', '把复临虚化成心里感觉', '或说成灵界抽象降临、历史进步'),
        (122, '2. 众目可见（普世明照）', '如闪电从东照到西，众目要看见祂（启1:7）', '局部现身或“秘密被提”', '“在旷野里”“在内屋中”都不可信（太24:26）'),
        (198, '3. 声震天地（绝非悄无声息）', '主呼叫声、天使长声音与上帝号筒（帖前4:16）', '悄然无声突然失踪', '把复临拆成秘密与公开两次降临'),
        (274, '4. 荣耀同归（复活与改变）', '在基督里死了的先复活，活着的一同被提见主', '在地上再建千年肉身王国', '忽略圣经明说“在空中与主相遇”（帖前4:17）'),
    ]
    for y, l1, l2, r1, r2 in rows:
        out.append(f'<rect x="16" y="{y}" width="286" height="64" rx="10" class="qs-hi"/>')
        out.append(_t(28, y + 25, l1, 'qt-hi', 'start'))
        out.append(_t(28, y + 48, l2, 'qt-s', 'start'))
        out.append(f'<circle cx="320" cy="{y+32}" r="11" class="qs-card"/>')
        out.append(_t(320, y + 36, '≠', 'qt-warn'))
        out.append(f'<rect x="338" y="{y}" width="286" height="64" rx="10" class="qs-pill-a"/>')
        out.append(_t(350, y + 25, r1, 'qt-k', 'start'))
        out.append(_t(350, y + 48, r2, 'qt-m', 'start'))
    out.append(_t(320, 366, '握紧圣经这四条特征，就能一眼识破一切假基督与秘密被提的迷惑，欢喜等候“所盼望的福”（多2:13）', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


def ready_for_jesus():
    """第13课星期三图：为迎见主来预备的四重日常操练图。"""
    W, H = 640, 376
    out = [
        f'<svg viewBox="0 0 {W} {H}" class="qsvg" role="img" aria-label="为迎见主来预备的四重日常操练图">',
        _t(320, 22, '整季宏大预言的落脚点：今天就在基督里预备妥当', 'qt-h'),
        '<line x1="16" y1="32" x2="624" y2="32" class="qs-rule"/>',
    ]
    boxes = [
        (16,  48,  'qs-card', '01 · 真心悔改归回', '徒3:19 · 罗2:4', '不是怕受罚的短暂懊悔', '而是被天父的恩慈感动，转回向主'),
        (328, 48,  'qs-card', '02 · 凭信与上帝和好', '林后5:18-21 · 弗2:19', '卸下自救重担，单靠十架宝血', '不再作外人，成为上帝家里的人'),
        (16,  166, 'qs-card', '03 · 靠圣灵天天长大', '加5:22-23 · 创5:24', '像以诺一样在平凡小事与主同行', '每天读经祷告，结出仁爱喜乐和平'),
        (328, 166, 'qs-gold', '04 · 在爱与传道中等候', '约13:35 · 启22:20', '拆毁人际隔断的墙，温和分享盼望', '天天与主同行，欢喜迎见主荣耀再来'),
    ]
    for x, y, ccls, h1, ref, l1, l2 in boxes:
        out.append(f'<rect x="{x}" y="{y}" width="296" height="98" rx="11" class="{ccls}"/>')
        out.append(_t(x + 14, y + 28, h1, 'qt-b', 'start'))
        out.append(_t(x + 282, y + 28, ref, 'qt-xs', 'end'))
        out.append(f'<line x1="{x+14}" y1="{y+40}" x2="{x+282}" y2="{y+40}" class="qs-rule"/>')
        out.append(_t(x + 14, y + 63, l1, 'qt-m', 'start'))
        out.append(_t(x + 14, y + 84, l2, 'qt-k' if ccls == 'qs-gold' else 'qt-m', 'start'))
    # 连接箭头
    out.append('<path d="M312 97h16m-5-4 5 4-5 4M312 215h16m-5-4 5 4-5 4" class="qs-arr"/>')
    out.append('<path d="M164 146v20m-4-5 4 5 4-5M476 146v20m-4-5 4 5 4-5" class="qs-arr2"/>')
    # 底部祝福
    out.append('<rect x="16" y="282" width="608" height="62" rx="12" class="qs-hi"/>')
    out.append(_t(320, 307, '“证明这事的说：‘是了，我必快来！’阿们！主耶稣啊，我愿你来！”（启 22:20）', 'qt-hi'))
    out.append(_t(320, 331, '最好的末世预备，不是躲进深山猜日子，而是此刻牵紧救主的手，安稳走过每一个今天', 'qt-s'))
    out.append(_t(320, 364, '2027年第1季《重大的启示预言》十三课全卷归宿：在基督里平安、喜乐、警醒、和好', 'qt-cap'))
    out.append('</svg>')
    return '\n'.join(out)


SVGS = {
    'intro_spiral': intro_spiral,
    'dan2_statue': dan2_statue,
    'three_methods': three_methods,
    'christ_center': christ_center,
    'dan2_dan7_parallel': dan2_dan7_parallel,
    'little_horn_marks': little_horn_marks,
    'dan7_judgment_court': dan7_judgment_court,
    'three_phase_judgment': three_phase_judgment,
    'dan8_vision_map': dan8_vision_map,
    'sanctuary_daily_truth': sanctuary_daily_truth,
    'dan9_70weeks_timeline': dan9_70weeks_timeline,
    'day_of_atonement_compare': day_of_atonement_compare,
    'dan7_dan8_sanctuary': dan7_dan8_sanctuary,
    'matt24_dual_horizon': matt24_dual_horizon,
    'rev12_three_acts': rev12_three_acts,
    'rev13_sea_beast': rev13_sea_beast,
    'rev13_two_beasts_test': rev13_two_beasts_test,
    'three_angels_structure': three_angels_structure,
    'second_coming_marks': second_coming_marks,
    'ready_for_jesus': ready_for_jesus,
}


def get_svg(key):
    return SVGS[key]()

#!/usr/bin/env python3
"""2027 Q1 单课/多课质量自动质检脚本。

用法：python tools/q271/qa_check.py 1 2 3
检查项目：
  1. 模块导入与 7 天结构完整性（sab..fri）
  2. 思考题数与 structured.json 原文（含 OVERRIDES）严格一致
  3. 和合本逐字检查（check_cuv.py + pairs['verses'] 全量核对）
  4. AI 晦涩用词扫描（必须为 0）
  5. 知·信·行（kxx）字数均衡检查（单条 <= 42 字，防止电脑版三栏过长失衡）
  6. 以经解经新版 dict 卡片（2-3 张/天）、怀著英文页码标注检查
"""
import importlib
import os
import re
import subprocess
import sys

Q271 = os.path.dirname(os.path.abspath(__file__))
Q4 = os.path.normpath(os.path.join(Q271, '..', 'q4'))
ROOT = os.path.normpath(os.path.join(Q271, '..', '..'))
if not os.environ.get('Q4_WORK'):
    os.environ['Q4_WORK'] = os.path.join(Q4, '.work')

sys.path.insert(0, Q271)
sys.path.insert(0, os.path.join(Q271, 'data'))
sys.path.insert(0, Q4)

import bible
import gen_yw_ss

AI_WORDS = [
    '锚定', '锚点', '张力', '范式', '消解', '视域', '全景图', '叙事', '闭环',
    '赋能', '抓手', '语境', '弹性', '落地', '底层逻辑', '穿透', '建构', '解码',
    '证伪', '幕景', '框架', '一以贯之', '拍案叫绝', '掷地有声', '防骗', '一键',
    '降维', '折射', '维度', '映射', '重构', '显化', '本体', '预设', '机制',
    '路径', '脉络', '窄化', '自然主义前提', '释经准绳',
]

DAYS_ORDER = ['sab', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri']


def norm_cuv(s):
    s = re.sub(r'\s+', '', s)
    s = s.replace('祂', '他').replace('象', '像').replace('藉', '借')
    s = re.sub(r'[“”‘’"\'，。；：、！？—…·（）()《》〈〉,.!?;:\-]', '', s)
    return s


def check_lesson(no):
    errs = []
    warns = []
    fpath = os.path.join(Q271, 'data', f'l{no:02d}.py')
    if not os.path.exists(fpath):
        return [f'文件不存在: {fpath}'], []

    mod = importlib.import_module(f'l{no:02d}')
    importlib.reload(mod)
    assert mod.NO == no, f'NO={mod.NO} != {no}'
    L = mod.L
    ov = getattr(mod, 'OVERRIDES', {})

    # 1. Days & question count
    days = L['days']
    keys = [d['key'] for d in days]
    if keys != DAYS_ORDER:
        errs.append(f'days 键顺序错误: {keys}')

    for d in days:
        k = d['key']
        qn = sum(1 for qa in d['qa'] if qa['t'] == 'q')
        want = gen_yw_ss.orig_qcount(no, k, ov)
        if qn != want:
            errs.append(f'{k}: 解读学课原题 {qn} 道 != 原文 {want} 道')
        # pairs dict format
        if not (2 <= len(d['pairs']) <= 3):
            warns.append(f'{k}: pairs 数量为 {len(d["pairs"])}（建议 2-3 张）')
        for pi, p in enumerate(d['pairs'], 1):
            if not isinstance(p, dict):
                errs.append(f'{k} pair#{pi}: 未使用新版 dict 卡片格式')
                continue
            for vref, vtxt in p['verses']:
                # Strip inline parenthetical explanations of original words
                clean = re.sub(r'\*\*|\*[^*]+\*|（[^（）]*(?:[A-Za-z]|原文|意为|奥秘|直译|表号)[^（）]*）', '', vtxt)
                clean = re.sub(r'<[^>]+>', '', clean)
                lk = bible.Linker()
                lk.html(vref.replace(' ', ''))
                if not lk.refs:
                    errs.append(f'{k} pair#{pi}: 无法解析经文出处 {vref}')
                    continue
                cuv_all = ''
                for b, vs in lk.refs:
                    cuv_all += ''.join(bible.cuv(b, c, v) for c, v in vs)
                cuv_n = norm_cuv(cuv_all)
                for chunk in re.split(r'……|…', clean):
                    cn = norm_cuv(chunk)
                    if cn and cn not in cuv_n:
                        errs.append(f'{k} pair#{pi} {vref} 和合本不符: 「{chunk.strip()}」 vs 「{cuv_all[:90]}」')

        # EGW check
        if not d.get('egw'):
            warns.append(f'{k}: 无怀著引文')
        for _, cite in d.get('egw', []):
            if '原文第' not in cite and '页' not in cite and '原刊' not in cite:
                warns.append(f'{k}: 怀著出处缺页码: {cite}')

    # 2. check_cuv.py on source file
    cuv_script = os.path.join(ROOT, 'plugins', 'ethan-bay-site', 'skills', 'verify-sources', 'scripts', 'check_cuv.py')
    r = subprocess.run([sys.executable, cuv_script, fpath], capture_output=True, text=True, encoding='utf-8')
    if r.returncode != 0:
        errs.append('check_cuv.py 不符:\n' + r.stdout.strip())

    # 3. AI words scan
    raw = open(fpath, encoding='utf-8').read()
    # Skip OVERRIDES text (which is original quarterly text)
    body_for_ai = raw.split('L = dict(', 1)[-1]
    ai_hits = [w for w in AI_WORDS if w in body_for_ai]
    if ai_hits:
        errs.append(f'命中 AI 晦涩用词: {", ".join(ai_hits)}')

    # 4. kxx length check
    kxx = L['kxx']
    for col in ('know', 'believe', 'do'):
        items = kxx.get(col, [])
        if not (3 <= len(items) <= 5):
            warns.append(f'kxx.{col} 条数为 {len(items)}（建议 4-5 条）')
        for idx, it in enumerate(items, 1):
            plain = re.sub(r'\*\*|\*|<[^>]+>', '', it)
            if len(plain) > 42:
                errs.append(f'kxx.{col}[{idx}] 过长({len(plain)}字 > 42字，电脑版三栏会太高): {plain}')

    return errs, warns


def main():
    nums = [int(a) for a in sys.argv[1:] if a.isdigit()]
    if not nums:
        print('用法: python tools/q271/qa_check.py 1 [2 3 ...]')
        sys.exit(2)
    failed = 0
    for n in nums:
        errs, warns = check_lesson(n)
        status = 'PASS' if not errs else 'FAIL'
        print(f'=== L{n:02d}: {status} (errors={len(errs)}, warns={len(warns)}) ===')
        for w in warns:
            print('  [WARN]', w)
        for e in errs:
            print('  [ERR ]', e)
        if errs:
            failed += 1
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()

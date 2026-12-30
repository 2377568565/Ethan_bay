#!/usr/bin/env python3
"""从 Adventech 安息日学课网站（sabbath-school.adventech.io）抓取整季学课文字内容。

用法示例：
  python tools/fetch_ss.py                                  # 默认抓取 zh/2027-01 到 tools/q4/.work/ss-2027-01
  python tools/fetch_ss.py --lang en --quarter 2027-01      # 抓取英文原版对照到 tools/q4/.work/ss-2027-01-en

输出目录结构（默认位于 git 忽略的 tools/q4/.work/ 下，不污染仓库提交）：
  raw/                  API 返回的原始 JSON（quarterly.json 与各课各天）
  structured.json       结构化清洗后的全季数据（供后续生成网页与解读程序直接读取）
  markdown/             按课拆分的可读 Markdown（00-导言.md、01-xx.md..13-xx.md）与全季合集
"""
import argparse
import concurrent.futures
import html
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

API_BASE = 'https://sabbath-school.adventech.io/api/v2'
WEB_BASE = 'https://sabbath-school.adventech.io'
DAY_KEYS = {
    '01': ('sab', '安息日下午'),
    '02': ('sun', '星期日'),
    '03': ('mon', '星期一'),
    '04': ('tue', '星期二'),
    '05': ('wed', '星期三'),
    '06': ('thu', '星期四'),
    '07': ('fri', '星期五'),
    'teacher-comments': ('teacher', '教员良助'),
    'inside-story': ('story', '宣教故事'),
}


def fetch_json(url, retries=3, timeout=25):
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) EthanBayLessonFetcher/1.0',
                    'Accept': 'application/json',
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode('utf-8'))
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as e:
            last_err = e
            if attempt + 1 < retries:
                time.sleep(1.2 * (attempt + 1))
    raise RuntimeError(f'抓取失败 {url}: {last_err}')


def norm_space(s):
    s = s.replace('\u00a0', ' ').replace('\r\n', '\n').replace('\r', '\n')
    s = re.sub(r'[ \t]+', ' ', s)
    s = re.sub(r' *\n *', '\n', s)
    return s.strip()


def sanitize_filename(name):
    return re.sub(r'[\\/:*?"<>|]+', '·', name).strip(' .')


class DayHTMLParser(HTMLParser):
    """将 Adventech API 的每日 HTML 解析为结构化块，保留思考题、经文标注、引用、列表和表格。"""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags_seen = set()
        self.blocks = []
        self.verse_refs = []

        self._cur_block = None
        self._in_blockquote = False
        self._bq_parts = []
        self._list_stack = []       # [(tag, items)]
        self._cur_li = None
        self._in_table = False
        self._table_rows = []
        self._cur_row = None
        self._cur_cell = None
        self._in_code = False
        self._in_strong = False
        self._in_em = False
        self._cur_verse = None

    def _append_text(self, text):
        if not text:
            return
        target = None
        if self._cur_cell is not None:
            target = self._cur_cell
        elif self._cur_li is not None:
            target = self._cur_li
        elif self._cur_block is not None:
            target = self._cur_block
        elif self._in_blockquote:
            self._bq_parts.append(text)
            return
        else:
            t = norm_space(text)
            if t:
                self.blocks.append({'kind': 'p', 'text': t, 'md': t, 'has_code': self._in_code})
            return

        target['plain'].append(text)
        if self._in_code:
            target['code_chars'] += len(text.strip())
        else:
            target['noncode_chars'] += len(text.strip())

        md_piece = text
        if self._in_strong:
            md_piece = f'**{md_piece}**' if md_piece.strip() else md_piece
        elif self._in_em:
            md_piece = f'*{md_piece}*' if md_piece.strip() else md_piece
        target['md'].append(md_piece)

    def _new_buf(self, kind, **extra):
        buf = {'kind': kind, 'plain': [], 'md': [], 'code_chars': 0, 'noncode_chars': 0}
        buf.update(extra)
        return buf

    def _finalize_buf(self, buf):
        plain = norm_space(''.join(buf['plain']))
        md = norm_space(''.join(buf['md']))
        # 合并连续的加粗/斜体标记，避免同一段内跨标签出现 ****
        md = md.replace('****', '').replace('** **', ' ')
        is_q = buf['code_chars'] > 0 and buf['code_chars'] >= buf['noncode_chars']
        out = {'kind': 'q' if (buf['kind'] == 'p' and is_q) else buf['kind'], 'text': plain, 'md': md}
        if buf.get('level'):
            out['level'] = buf['level']
        if is_q and buf['kind'] != 'p':
            out['is_q'] = True
        return out

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        self.tags_seen.add(tag)
        attr = dict(attrs)

        if tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
            self._cur_block = self._new_buf('h', level=int(tag[1]))
        elif tag == 'p':
            if self._cur_cell is not None or self._cur_li is not None:
                pass
            elif self._in_blockquote:
                if self._bq_parts and not self._bq_parts[-1].endswith('\n'):
                    self._bq_parts.append('\n')
            else:
                self._cur_block = self._new_buf('p')
        elif tag == 'blockquote':
            self._in_blockquote = True
            self._bq_parts = []
        elif tag in ('ul', 'ol'):
            start_num = 1
            if tag == 'ol' and 'start' in attr:
                try:
                    start_num = int(attr['start'])
                except ValueError:
                    start_num = 1
            self._list_stack.append((tag, [], start_num))
        elif tag == 'li':
            self._cur_li = self._new_buf('li')
        elif tag == 'table':
            self._in_table = True
            self._table_rows = []
        elif tag == 'tr':
            self._cur_row = []
        elif tag in ('th', 'td'):
            self._cur_cell = self._new_buf(tag)
        elif tag == 'code':
            self._in_code = True
        elif tag in ('strong', 'b'):
            self._in_strong = True
        elif tag in ('em', 'i'):
            self._in_em = True
        elif tag == 'br':
            self._append_text('\n')
        elif tag == 'a':
            if 'verse' in attr:
                self._cur_verse = {'verse': attr['verse'], 'label': []}
        elif tag == 'img':
            src = attr.get('src', '')
            alt = attr.get('alt', '')
            if src:
                self.blocks.append({'kind': 'img', 'src': src, 'alt': alt, 'text': alt or src, 'md': f'![{alt}]({src})'})
        elif tag == 'hr':
            self.blocks.append({'kind': 'hr', 'text': '---', 'md': '---'})

    def handle_endtag(self, tag):
        tag = tag.lower()
        if tag in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
            if self._cur_block is not None:
                item = self._finalize_buf(self._cur_block)
                if item['text']:
                    self.blocks.append(item)
                self._cur_block = None
        elif tag == 'p':
            if self._cur_cell is not None:
                self._cur_cell['plain'].append('\n')
                self._cur_cell['md'].append('\n')
            elif self._cur_li is not None:
                self._cur_li['plain'].append('\n')
                self._cur_li['md'].append('\n')
            elif self._in_blockquote:
                self._bq_parts.append('\n')
            elif self._cur_block is not None:
                item = self._finalize_buf(self._cur_block)
                if item['text']:
                    self.blocks.append(item)
                self._cur_block = None
        elif tag == 'blockquote':
            text = norm_space(''.join(self._bq_parts))
            if text:
                self.blocks.append({'kind': 'quote', 'text': text, 'md': text})
            self._in_blockquote = False
            self._bq_parts = []
        elif tag == 'li':
            if self._cur_li is not None and self._list_stack:
                item = self._finalize_buf(self._cur_li)
                if item['text']:
                    self._list_stack[-1][1].append(item)
                self._cur_li = None
        elif tag in ('ul', 'ol'):
            if self._list_stack:
                ltag, items, start_num = self._list_stack.pop()
                if items:
                    blk = {
                        'kind': ltag,
                        'items': items,
                        'text': '\n'.join(it['text'] for it in items),
                    }
                    if ltag == 'ol' and start_num != 1:
                        blk['start'] = start_num
                    self.blocks.append(blk)
        elif tag in ('th', 'td'):
            if self._cur_cell is not None and self._cur_row is not None:
                item = self._finalize_buf(self._cur_cell)
                self._cur_row.append({'tag': tag, 'text': item['text'], 'md': item['md']})
                self._cur_cell = None
        elif tag == 'tr':
            if self._cur_row is not None:
                if any(c['text'] for c in self._cur_row):
                    self._table_rows.append(self._cur_row)
                self._cur_row = None
        elif tag == 'table':
            if self._table_rows:
                self.blocks.append({'kind': 'table', 'rows': self._table_rows})
            self._in_table = False
            self._table_rows = []
        elif tag == 'code':
            self._in_code = False
        elif tag in ('strong', 'b'):
            self._in_strong = False
        elif tag in ('em', 'i'):
            self._in_em = False
        elif tag == 'a':
            if self._cur_verse is not None:
                lbl = norm_space(''.join(self._cur_verse['label']))
                self.verse_refs.append({'verse': self._cur_verse['verse'], 'label': lbl})
                self._cur_verse = None

    def handle_data(self, data):
        if self._cur_verse is not None:
            self._cur_verse['label'].append(data)
        self._append_text(data)


def parse_day_html(content_html):
    parser = DayHTMLParser()
    parser.feed(content_html or '')
    parser.close()

    plain_lines = []
    questions = []
    for b in parser.blocks:
        k = b['kind']
        if k == 'q':
            questions.append(b['text'])
            plain_lines.append(b['text'])
        elif k in ('ul', 'ol'):
            for it in b['items']:
                if it.get('is_q'):
                    questions.append(it['text'])
                plain_lines.append(it['text'])
        elif k == 'table':
            for row in b['rows']:
                plain_lines.append(' | '.join(c['text'] for c in row))
        else:
            if b.get('text'):
                plain_lines.append(b['text'])
    return {
        'blocks': parser.blocks,
        'questions': questions,
        'verse_refs': parser.verse_refs,
        'plain_text': '\n\n'.join(plain_lines),
        'tags_seen': sorted(parser.tags_seen),
    }


def blocks_to_markdown(blocks):
    lines = []
    for b in blocks:
        k = b['kind']
        if k == 'h':
            lvl = min(6, max(2, b.get('level', 3) + 1))
            lines.append(f"{'#' * lvl} {b['text']}")
        elif k == 'quote':
            q_lines = [f'> {ln}' if ln.strip() else '>' for ln in b['text'].split('\n')]
            lines.append('\n'.join(q_lines))
        elif k == 'q':
            lines.append(f"> **【思考题】** {b['text']}")
        elif k == 'ul':
            lines.append('\n'.join(f"- {it['md']}" for it in b['items']))
        elif k == 'ol':
            start_num = b.get('start', 1)
            lines.append('\n'.join(f"{i}. {it['md']}" for i, it in enumerate(b['items'], start_num)))
        elif k == 'table':
            rows = b['rows']
            if rows:
                ncols = max(len(r) for r in rows)
                def pad(r):
                    return [c['text'].replace('\n', ' ') for c in r] + [''] * (ncols - len(r))
                hdr = pad(rows[0])
                lines.append('| ' + ' | '.join(hdr) + ' |')
                lines.append('| ' + ' | '.join(['---'] * ncols) + ' |')
                for r in rows[1:]:
                    lines.append('| ' + ' | '.join(pad(r)) + ' |')
        elif k == 'img':
            lines.append(b['md'])
        elif k == 'hr':
            lines.append('---')
        else:
            lines.append(b.get('md') or b.get('text', ''))
    return '\n\n'.join(ln for ln in lines if ln.strip())


def extract_sab_meta(day_data):
    """从安息日下午（day 01）块中提取本周学课经文与存心节。"""
    readings = ''
    mem_text = ''
    blocks = day_data.get('blocks', [])
    for i, b in enumerate(blocks):
        if b['kind'] == 'h' and ('经文' in b['text'] or 'Read for This Week' in b['text']):
            if i + 1 < len(blocks) and blocks[i + 1]['kind'] in ('p', 'quote'):
                readings = blocks[i + 1]['text']
        if b['kind'] == 'quote' and ('存心节' in b['text'] or 'Memory Text' in b['text']):
            mem_text = re.sub(r'^(存心节|Memory Text)[:：\s]*', '', b['text']).strip()
    return readings, mem_text


def render_lesson_md(lesson, include_teacher=True):
    out = [
        f"# 第{lesson['no']}课：{lesson['title']}",
        f"- 日期：{lesson['start_date']} ～ {lesson['end_date']}",
    ]
    if lesson.get('readings'):
        out.append(f"- 阅读本周学课经文：{lesson['readings']}")
    if lesson.get('memory_text'):
        out.append(f"- 存心节：{lesson['memory_text']}")
    out.append('')

    for d in lesson['days']:
        if d['key'] == 'teacher' and not include_teacher:
            continue
        heading_prefix = f"{d['day_label']}（{d['date']}）" if d['date'] else d['day_label']
        if d['key'] == 'teacher':
            out.append('---')
            out.append(f"## 附录：{d['day_label']}（{d['date']}）")
        else:
            out.append(f"## {heading_prefix} · {d['title']}")
        out.append('')
        out.append(blocks_to_markdown(d['blocks']))
        out.append('')
    return '\n'.join(out).strip() + '\n'


def download_binary(url, dest, retries=3, timeout=25):
    dest.parent.mkdir(parents=True, exist_ok=True)
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                url,
                headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) EthanBayLessonFetcher/1.0'},
            )
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                dest.write_bytes(resp.read())
                return True
        except (urllib.error.URLError, TimeoutError) as e:
            last_err = e
            if attempt + 1 < retries:
                time.sleep(1.2 * (attempt + 1))
    print(f'      [警告] 图片下载失败 {url}: {last_err}', file=sys.stderr)
    return False


def fetch_quarterly(lang, quarter, out_dir, workers=6):
    out_path = Path(out_dir)
    raw_dir = out_path / 'raw'
    md_dir = out_path / 'markdown'
    img_dir = out_path / 'images'
    raw_dir.mkdir(parents=True, exist_ok=True)
    md_dir.mkdir(parents=True, exist_ok=True)
    img_dir.mkdir(parents=True, exist_ok=True)

    q_url = f'{API_BASE}/{lang}/quarterlies/{quarter}/index.json'
    print(f'[1/4] 获取季度总索引：{q_url}')
    q_raw = fetch_json(q_url)
    (raw_dir / 'quarterly.json').write_text(json.dumps(q_raw, ensure_ascii=False, indent=2), encoding='utf-8')

    q_meta = q_raw['quarterly']
    lessons_summary = q_raw['lessons']
    print(f"      季刊：{q_meta.get('title')}（{q_meta.get('human_date')}，{q_meta.get('start_date')} ~ {q_meta.get('end_date')}），共 {len(lessons_summary)} 课")

    # 2. 获取每课索引
    print(f'[2/4] 获取全部 {len(lessons_summary)} 课的目录索引...')
    lesson_indexes = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {
            ex.submit(fetch_json, ls['full_path'] + '/index.json'): ls['id']
            for ls in lessons_summary
        }
        for fut in concurrent.futures.as_completed(futs):
            lid = futs[fut]
            lesson_indexes[lid] = fut.result()

    # 3. 并发获取每一天正文
    day_tasks = []
    for ls in lessons_summary:
        lid = ls['id']
        linfo = lesson_indexes[lid]
        ldir = raw_dir / 'lessons' / lid
        ldir.mkdir(parents=True, exist_ok=True)
        (ldir / 'index.json').write_text(json.dumps(linfo, ensure_ascii=False, indent=2), encoding='utf-8')
        for d in linfo.get('days', []):
            day_tasks.append((lid, d['id'], d['full_read_path'] + '/index.json'))

    print(f'[3/4] 并发拉取 {len(day_tasks)} 篇每日原文（含教员良助）...')
    day_raws = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {
            ex.submit(fetch_json, url): (lid, did)
            for lid, did, url in day_tasks
        }
        done = 0
        for fut in concurrent.futures.as_completed(futs):
            key = futs[fut]
            day_raws[key] = fut.result()
            done += 1
            if done % 25 == 0 or done == len(day_tasks):
                print(f'      进度：{done}/{len(day_tasks)}')

    # 4. 结构化解析、下载文中配图与 Markdown 导出
    print('[4/4] 解析结构化数据、下载配图并生成可读 Markdown...')
    all_tags = set()
    images_downloaded = []
    structured_lessons = []

    if q_meta.get('cover'):
        cov_dest = img_dir / 'cover.png'
        if download_binary(q_meta['cover'], cov_dest):
            images_downloaded.append(str(cov_dest.relative_to(out_path)))

    for idx, ls in enumerate(lessons_summary, 1):
        lid = ls['id']
        linfo = lesson_indexes[lid]
        ldir = raw_dir / 'lessons' / lid
        days_out = []
        for dmeta in linfo.get('days', []):
            did = dmeta['id']
            draw = day_raws[(lid, did)]
            (ldir / f'{did}.json').write_text(json.dumps(draw, ensure_ascii=False, indent=2), encoding='utf-8')

            parsed = parse_day_html(draw.get('content', ''))
            all_tags.update(parsed['tags_seen'])
            for bi, blk in enumerate(parsed['blocks']):
                if blk['kind'] == 'img' and blk.get('src'):
                    ext = Path(blk['src'].split('?')[0]).suffix or '.png'
                    img_name = f'L{lid}-{did}-{bi}{ext}'
                    img_dest = img_dir / img_name
                    if download_binary(blk['src'], img_dest):
                        rel_img = f'../images/{img_name}'
                        blk['local_path'] = f'images/{img_name}'
                        blk['md'] = f"![{blk.get('alt') or img_name}]({rel_img})"
                        images_downloaded.append(f'images/{img_name}')
            dkey, dlabel = DAY_KEYS.get(did, (did, dmeta.get('title', did)))
            days_out.append({
                'id': did,
                'key': dkey,
                'day_label': dlabel,
                'date': draw.get('date') or dmeta.get('date', ''),
                'title': draw.get('title') or dmeta.get('title', ''),
                'html': draw.get('content', ''),
                'blocks': parsed['blocks'],
                'questions': parsed['questions'],
                'verse_refs': parsed['verse_refs'],
                'plain_text': parsed['plain_text'],
                'char_count': len(re.sub(r'\s+', '', parsed['plain_text'])),
                'bible_versions': [b.get('name') for b in draw.get('bible', [])],
            })

        readings, mem_text = ('', '')
        if days_out and days_out[0]['id'] == '01':
            readings, mem_text = extract_sab_meta(days_out[0])

        structured_lessons.append({
            'no': idx,
            'id': lid,
            'title': ls.get('title', ''),
            'start_date': ls.get('start_date', ''),
            'end_date': ls.get('end_date', ''),
            'readings': readings,
            'memory_text': mem_text,
            'pdfs': linfo.get('pdfs', []),
            'days': days_out,
        })

    structured = {
        'source_url': f'{WEB_BASE}/{lang}/{quarter}',
        'api_url': q_url,
        'lang': lang,
        'quarter': quarter,
        'quarterly': {
            'title': q_meta.get('title', ''),
            'human_date': q_meta.get('human_date', ''),
            'start_date': q_meta.get('start_date', ''),
            'end_date': q_meta.get('end_date', ''),
            'description': q_meta.get('description', ''),
            'introduction': q_meta.get('introduction', ''),
            'color_primary': q_meta.get('color_primary', ''),
            'color_primary_dark': q_meta.get('color_primary_dark', ''),
            'cover': q_meta.get('cover', ''),
        },
        'html_tags_seen': sorted(all_tags),
        'lessons': structured_lessons,
    }
    (out_path / 'structured.json').write_text(
        json.dumps(structured, ensure_ascii=False, indent=2), encoding='utf-8'
    )

    # 导出导言 Markdown
    intro_md = (
        f"# {q_meta.get('title', '')}（{q_meta.get('human_date', '')}）· 本季导言\n\n"
        f"- 来源：{WEB_BASE}/{lang}/{quarter}\n"
        f"- 季刊时间：{q_meta.get('start_date', '')} ～ {q_meta.get('end_date', '')}\n\n"
        f"{q_meta.get('introduction', '').strip()}\n"
    )
    (md_dir / '00-导言.md').write_text(intro_md, encoding='utf-8')

    # 导出分课 Markdown 与合集
    body_bundle = [intro_md]
    teacher_bundle = [f"# {q_meta.get('title', '')}（{q_meta.get('human_date', '')}）· 全季教员良助合集\n"]

    for ls in structured_lessons:
        fname = f"{ls['id']}-{sanitize_filename(ls['title'])}.md"
        (md_dir / fname).write_text(render_lesson_md(ls, include_teacher=True), encoding='utf-8')
        body_bundle.append(render_lesson_md(ls, include_teacher=False))
        tdays = [d for d in ls['days'] if d['key'] == 'teacher']
        if tdays:
            teacher_bundle.append(f"## 第{ls['no']}课：{ls['title']}（{ls['start_date']} ～ {ls['end_date']}）\n")
            teacher_bundle.append(blocks_to_markdown(tdays[0]['blocks']))
            teacher_bundle.append('')

    (md_dir / f"全季正文合集-{quarter}.md").write_text('\n\n---\n\n'.join(body_bundle), encoding='utf-8')
    (md_dir / f"全季教员良助合集-{quarter}.md").write_text('\n\n'.join(teacher_bundle).strip() + '\n', encoding='utf-8')

    # 打印统计校验报告
    total_body_chars = 0
    total_teacher_chars = 0
    empty_days = []
    print('\n=== 抓取与结构化检验报告 ===')
    print(f"输出目录：{out_path.resolve()}")
    print(f"导言字数：{len(re.sub(r'\\s+', '', q_meta.get('introduction', '')))} 字")
    print(f"发现的 HTML 标签：{sorted(all_tags)}")
    print(f"已下载配图（{len(images_downloaded)} 张）：{images_downloaded}")
    print('\n各课明细（编号 | 日期 | 标题 | 正文字数 | 教员良助字数 | 每日思考题数 sab..fri）：')
    for ls in structured_lessons:
        b_chars = sum(d['char_count'] for d in ls['days'] if d['key'] != 'teacher')
        t_chars = sum(d['char_count'] for d in ls['days'] if d['key'] == 'teacher')
        total_body_chars += b_chars
        total_teacher_chars += t_chars
        q_counts = [len(d['questions']) for d in ls['days'] if d['id'] in ('01', '02', '03', '04', '05', '06', '07')]
        for d in ls['days']:
            if d['char_count'] == 0:
                empty_days.append(f"L{ls['id']}-{d['id']}")
        print(f"  L{ls['id']} | {ls['start_date']}~{ls['end_date']} | {ls['title']} | 正文 {b_chars} 字 | 教员 {t_chars} 字 | 题数 {q_counts}")
    print(f'\n合计：13 课 × 7 天正文共 {total_body_chars:,} 字；教员良助共 {total_teacher_chars:,} 字；空页数：{len(empty_days)}')
    if empty_days:
        print('WARNING 空页：', empty_days)
        sys.exit(1)


def main():
    ap = argparse.ArgumentParser(description='抓取 Adventech 安息日学课文字内容')
    ap.add_argument('--lang', default='zh', help='语言代码，默认 zh（英文为 en）')
    ap.add_argument('--quarter', default='2027-01', help='季度编号，默认 2027-01')
    ap.add_argument('--out', default='', help='输出目录（默认 tools/q4/.work/ss-<quarter>[-<lang>]）')
    ap.add_argument('--workers', type=int, default=6, help='并发拉取线程数，默认 6')
    args = ap.parse_args()

    repo_root = Path(__file__).resolve().parent.parent
    if args.out:
        out_dir = Path(args.out)
    else:
        suffix = '' if args.lang == 'zh' else f'-{args.lang}'
        out_dir = repo_root / 'tools' / 'q4' / '.work' / f'ss-{args.quarter}{suffix}'

    fetch_quarterly(args.lang, args.quarter, out_dir, workers=args.workers)


if __name__ == '__main__':
    main()

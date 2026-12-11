#!/usr/bin/env python3
# build-texts-b12.py — 由本地课本原文生成书1/书2对话与课文数据(data/texts-b{1,2}-data.js + text-search-b{1,2}.js)
# 来源: 大学俄语2各课《课文_带重音》(课文,精校) + 《全课原文》РЕЧЕВЫЕ ОБРАЗЦЫ纯对话分组(对话,遇ГРАММАТИКА标题停收,中文讲解行剔除);
#       大学俄语1各课《全课原文》的Диалог/Текст标题分段(OCR初稿,段尾以Задание/标题为界,前缀杂字容忍)。
# 归一: 保留重音符号与ё(展示与书3一致), 去PDF页码标记注释行, 仅收标题分段(练习区/语音节/语法区不收)。
# 运行: python build-texts-b12.py   (依赖本机 D:/Deepseek work/Test/Working-2/ 下的原文目录)
import pathlib, re, json
ROOT = pathlib.Path(r'D:/Deepseek work/workplace/ru-zh-cards')
SRC = pathlib.Path(r'D:/Deepseek work/Test/Working-2/大学俄语2')
SRC1 = pathlib.Path(r'D:/Deepseek work/Test/Working-2/大学俄语1')
CN = ['第一课','第二课','第三课','第四课','第五课','第六课','第七课','第八课','第九课','第十课','第十一课','第十二课','第十三课','第十四课','第十五课','第十六课','第十七课','第十八课']
SUFFIX = ['иями','ями','ами','ией','иях','ях','ах','ов','ев','ий','ый','ой','ая','яя','ое','ее','ые','ие','ую','юю','ем','ом','ам','ям','ия','ию','ии','ей','а','я','о','е','ы','и','у','ю']
def stem(w):
    w = w.lower()
    for s in SUFFIX:
        if len(w) - len(s) >= 3 and w.endswith(s):
            return w[:-len(s)]
    return w
def ru_words(v):
    return re.findall(r'[А-Яа-яЁё-]+', v or '')
def cyr_count(s):
    return len(re.findall(r'[А-Яа-яЁё]', s or ''))
def clean_line(l):
    return re.sub(r'\s+', ' ', l).strip()

def b2_titles():
    titles = {}
    for n in range(1, 13):
        f = ROOT / 'data' / f'b2lesson{n}.js'
        if f.exists():
            m = re.search(r'"title"\s*:\s*"([^"]+)"', f.read_text(encoding='utf-8'))
            if m:
                t = m.group(1)
                # strip leading 第N课·
                t = re.sub(r'^第\s*\d+\s*课\s*·\s*', '', t)
                titles[f'第 {n} 课'] = t
    return titles

def b1_titles():
    titles = {}
    try:
        t = (ROOT / 'data/words-b1-data.js').read_text(encoding='utf-8')
        book = json.loads(t[t.index('=') + 1:].strip().rstrip(';'))
        for les in book.get('lessons', []):
            n = les.get('lesson') or les.get('n') or les.get('id')
            title = les.get('title') or ''
            if title:
                m = re.search(r'(\d+)', str(n))
                if m:
                    titles[f'第 {int(m.group(1))} 课'] = re.sub(r'^第\s*\d+\s*课\s*·\s*', '', title)
        print('b1 titles sample:', list(titles.items())[:3])
    except Exception as e:
        print('b1 titles load fail:', e)
    return {k: ('' if re.match(r'^第\s*\d+\s*课$', v or '') else v) for k, v in titles.items()}

def harvest_b2():
    titles = b2_titles()
    sections = []
    for n in range(1, 13):
        cn = CN[n - 1]
        unit = f'第 {n} 课'
        folder = SRC / cn
        # 课文 from 带重音
        tf = folder / f'{cn}课文_带重音.md'
        if tf.exists():
            lines = tf.read_text(encoding='utf-8').splitlines()
            title = ''
            body_lines = []
            for l in lines:
                ls = l.strip()
                if not title and ls.startswith('#'):
                    m = re.search(r'《([^》]+)》', ls)
                    title = m.group(1) if m else ls.lstrip('# ').strip()
                    continue
                if ls.startswith('#') or ls.startswith('>') or ls.startswith('<!--'):
                    continue
                body_lines.append(l.rstrip())
            paras, cur = [], []
            for l in body_lines:
                if l.strip():
                    cur.append(clean_line(l))
                elif cur:
                    paras.append(' '.join(cur)); cur = []
            if cur:
                paras.append(' '.join(cur))
            text = '\n\n'.join(paras)
            if cyr_count(text) >= 40:
                sections.append({'id': f'b2-l{n}t1', 'lesson': n, 'unit': unit, 'kind': '课文', 'number': '课文 1',
                                 'title': title or titles.get(unit, ''), 'text': text})
        # 对话 from 全课原文 РЕЧЕВЫЕ ОБРАЗЦЫ groups
        af = folder / f'{cn}全课原文.md'
        if af.exists():
            lines = af.read_text(encoding='utf-8').splitlines()
            start = next((i for i, l in enumerate(lines) if 'РЕЧЕВЫЕ ОБРАЗЦЫ' in l.upper()), None)
            if start is not None:
                groups = []  # (title, [lines])
                cur = None
                mode_grammar = False
                i = start + 1
                while i < len(lines):
                    ls = lines[i].strip()
                    if ls.startswith('<!--'):
                        i += 1; continue
                    cleaned = ls.lstrip('«»"©®№Ш—- ')
                    if cleaned.startswith('ГРАММАТИКА'):
                        mode_grammar = True
                        cur = None
                        i += 1; continue
                    if re.match(r'^(Текст\b|Комментарий)', cleaned) or 'Задание' in ls[:12]:
                        cur = None
                        i += 1; continue
                    gm = re.match(r'^(\d+)\.\s+(.+)$', ls)
                    if gm and len(ls) < 90 and cyr_count(ls) >= 3:
                        title = gm.group(2).strip()
                        # join wrapped title if unbalanced paren
                        while title.count('(') > title.count(')') and i + 1 < len(lines):
                            i += 1
                            title += ' ' + lines[i].strip()
                        if mode_grammar:
                            cur = None
                        else:
                            cur = (title, [])
                            groups.append(cur)
                        i += 1; continue
                    if cur is not None and ls:
                        cjk_n = len(re.findall(r'[\u3400-\u9fff]', ls))
                        cyr_n = cyr_count(ls)
                        if cyr_n >= 2 and cjk_n < cyr_n:
                            cur[1].append(ls)
                    i += 1
                k = 0
                for (gt, glines) in groups:
                    if len(glines) < 2:
                        continue
                    _all = '\n'.join(glines)
                    _cjk = len(re.findall(r'[\u3400-\u9fff]', _all))
                    _cyr = cyr_count(_all)
                    if _cyr < 40 or (_cjk + _cyr) > 0 and _cjk / (_cjk + _cyr) > 0.25:
                        continue
                    k += 1
                    sections.append({'id': f'b2-l{n}d{k}', 'lesson': n, 'unit': unit, 'kind': '对话',
                                     'number': f'对话 {k}', 'title': gt, 'text': '\n'.join(glines)})
        print(f'b2 L{n} sections so far:', len(sections))
    return sections, titles

END_MARKERS = ('Комментарий', 'Задание', 'НОВЫЕ СЛОВА', 'СЛОВА', 'Грамматика', 'Фонетика', 'Речевые', 'Синтаксис', 'Лексика')
def harvest_b1():
    titles = b1_titles()
    sections = []
    for n in range(1, 19):
        cn = CN[n - 1]
        unit = f'第 {n} 课'
        f = SRC1 / cn / f'{cn}全课原文.md'
        if not f.exists():
            print(f'b1 L{n} no file')
            continue
        lines = f.read_text(encoding='utf-8').splitlines()
        segs = []  # (kind, title, [lines])
        cur = None
        for raw in lines:
            ls = raw.strip()
            if ls.startswith('<!--'):
                continue
            cleaned = ls.lstrip('«»"©®№Ш—- ')
            m_start = re.match(r'^(Текст|Диалог)\b\s*(.*)$', cleaned)
            if m_start:
                kind = '课文' if m_start.group(1) == 'Текст' else '对话'
                rest = m_start.group(2).strip().strip('·:：- ')
                if rest.lower().startswith('课文'):
                    rest = rest[2:].strip()
                cur = [kind, rest, []]
                segs.append(cur)
                continue
            if cur is not None and ('Задание' in cleaned[:14] or any(cleaned.startswith(em) for em in END_MARKERS)):
                cur = None
                continue
            if cur is not None and ls and cyr_count(ls) >= 2 and len(re.findall(r'[A-Za-z]', ls)) < cyr_count(ls):
                cur[2].append(ls.rstrip('®©').strip())
        counts = {}
        for (kind, rest, blines) in segs:
            if kind == '课文':
                # join wrapped lines into paragraphs by blank-line groups already lost; use sentence grouping: join all with space, split sentences keep as one text with \n per sentence pair? texts.js paragraphs() joins all then splits sentences — store space-joined.
                text = ' '.join(blines)
            else:
                text = '\n'.join(blines)
            if cyr_count(text) < 15:
                continue
            counts[kind] = counts.get(kind, 0) + 1
            num = counts[kind]
            title = rest if (rest and cyr_count(rest) >= 3) else titles.get(unit, '')
            if kind == '课文' and not title:
                title = titles.get(unit, '')
            sections.append({'id': f'b1-l{n}{"t" if kind=="课文" else "d"}{num}', 'lesson': n, 'unit': unit,
                             'kind': kind, 'number': f'{kind} {num}', 'title': title, 'text': text})
        print(f'b1 L{n} segs:', counts)
    return sections, titles

def write_outputs(book, sections, titles):
    # search index
    idx_sections = []
    for s in sections:
        lemmas = sorted(set(stem(w) for w in ru_words(s['text'])))
        idx_sections.append({'id': s['id'], 'lemmas': lemmas, 'zh': []})
    data_js = f"window.RU_ZH_TEXTS_{book.upper()}_SECTIONS = " + json.dumps(sections, ensure_ascii=False) + ';\n'
    (ROOT / f'data/texts-{book}-data.js').write_text(data_js, encoding='utf-8')
    idx = {'sections': idx_sections, 'unitTitles': titles}
    idx_js = f"window.RU_ZH_TEXT_SEARCH_{book.upper()} = " + json.dumps(idx, ensure_ascii=False) + ';\n'
    (ROOT / f'data/text-search-{book}.js').write_text(idx_js, encoding='utf-8')
    print(book, 'sections', len(sections), 'bytes', len(data_js.encode()), len(idx_js.encode()))

b2s, b2t = harvest_b2()
write_outputs('b2', b2s, b2t)
print('B2 sample:', json.dumps(b2s[0], ensure_ascii=False)[:300] if b2s else 'NONE')
b1s, b1t = harvest_b1()
write_outputs('b1', b1s, b1t)
print('B1 sample:', json.dumps(b1s[0], ensure_ascii=False)[:300] if b1s else 'NONE')
print('HARVEST done')

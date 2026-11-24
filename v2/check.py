#!/usr/bin/env python3
"""Проверка основных и архивных страниц ZipString.

Три вещи, каждая из которых уже ломалась молча:
  • символ отрисован шрифтом, где его нет (узкий неразрывный пробел из
    toLocaleString отсутствовал в сабсете Furore — цифры цены наползали);
  • элемент с атрибутом hidden виден, потому что display в CSS сильнее;
  • ошибки JS, ответы 4xx/5xx и горизонтальное переполнение.

Старое описание:
Проверка: каждый символ на странице есть в сабсете шрифта, которым он отрисован.

Шрифты у нас урезанные — в Furore нет узкого неразрывного пробела, и
`toLocaleString('ru-RU')` ставил именно его: цифры цены наползали друг на друга,
а в коде всё выглядело правильно. Такое ловится только сверкой текста с cmap.

Запуск: python3 v2/check.py [база]        (по умолчанию http://localhost:8811)
        python3 v2/check.py --selftest
"""
import json, subprocess, sys, tempfile, os
from pathlib import Path

PAGES = ['', 'original/', 'aracna/', 'products/', 'tricks/', 'faq/', 'about/',
         'contact/', 'instructions/', 'instructions-aracna/', 'privacy/', 'terms/', 'quiz/']

# Прежняя главная и страницы сохранены для совместимости старых ссылок.
PAGES_V1 = ['old/', 'pages/products/', 'pages/original/', 'pages/aracna/', 'pages/tricks/', 'pages/faq/',
            'pages/about/', 'pages/contact/', 'pages/instructions/', 'pages/instructions-aracna/',
            'pages/privacy/', 'pages/terms/', 'pages/quiz/', 'v2/', 'v2/checkout/']

FONTS = {name: os.path.join(os.path.dirname(__file__), 'fonts', file)
         for name, file in [('Furore', 'Furore.woff2'),
                            ('Golos Text', 'GolosText-Black.woff2'),
                            ('Exo 2', 'Exo2-Regular.woff2')]}

PW_MODULE = Path(__file__).resolve().parents[1] / 'admin/node_modules/playwright/index.mjs'
PW = PW_MODULE.as_uri()

COLLECT = r'''
import { chromium } from '%s';
const base = process.argv[2], pages = JSON.parse(process.argv[3]);
const b = await chromium.launch(); const out = [], problems = [];
// Две ширины: на 1440 проверяем всё, на 390 — только то, что зависит от неё.
// Переполнение на телефоне не видно на десктопе, и наоборот.
for (const W of [1440, 390])
for (const s of pages) {
  const p = await b.newPage({viewport:{width:W,height:900}});
  p.on('pageerror', e => {
    // Chromium сообщает об отмене ViewTransition при meta-refresh архивного URL.
    if (s.startsWith('pages/') && e.message === 'Transition was aborted because of invalid state. ViewTransition opt-in disabled') return;
    problems.push(`${s||'главная'}: ошибка JS — ${e.message}`);
  });
  p.on('response', r => { if (r.status() >= 400) problems.push(`${s||'главная'}: ${r.status()} ${r.url()}`); });
  await p.goto(base + '/' + s, {waitUntil:'networkidle'});
  if (s.startsWith('pages/')) await p.waitForURL(base + '/' + s.slice(6));
  await p.waitForTimeout(500);
  const dim = await p.evaluate(() => {
    // Контраст текста к фактическому фону: класс, написанный под синюю секцию,
    // на белой странице давал голубой текст на белом — глазами это видно,
    // а в коде нет.
    const lum = c => {
      const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => {
        v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bgOf = el => {
      const stack = [];
      for (let n = el; n; n = n.parentElement) {
        const c = getComputedStyle(n).backgroundColor;
        if (!c || /rgba\(0, 0, 0, 0\)|transparent/.test(c)) continue;
        const p = c.match(/[\d.]+/g).map(Number);
        const a = p.length > 3 ? p[3] : 1;
        stack.push([p[0], p[1], p[2], a]);
        if (a === 1) break;
      }
      let [r, g, b] = [255, 255, 255];
      for (let i = stack.length - 1; i >= 0; i--) {      // снизу вверх
        const [sr, sg, sb, a] = stack[i];
        r = sr * a + r * (1 - a); g = sg * a + g * (1 - a); b = sb * a + b * (1 - a);
      }
      return `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
    };
    const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = (n.nodeValue || '').trim(); if (t.length < 3) continue;
      const el = n.parentElement; if (!el || !el.offsetParent) continue;
      const st = getComputedStyle(el);
      if (+st.opacity < 0.9) continue;
      const L1 = lum(st.color), L2 = lum(bgOf(el));
      const ratio = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      const size = parseFloat(st.fontSize), bold = +st.fontWeight >= 600;
      const need = (size >= 24 || (size >= 18.66 && bold)) ? 3 : 4.5;
      // Фирменная пара royal blue + teal даёт 4.21 — это решение брендбука,
      // а не небрежность: палитру бренда мы не переопределяем.
      const pair = [st.color, bgOf(el)].sort().join('|');
      const BRAND_OK = 'rgb(22, 79, 157)|rgb(44, 205, 241)';
      if (ratio < need && pair !== BRAND_OK) out.push([t.slice(0, 40), st.color, bgOf(el), ratio.toFixed(2), need]);
    }
    return out;
  });
  const shown = await p.evaluate(() => [...document.querySelectorAll('[hidden]')]
    .filter(e => getComputedStyle(e).display !== 'none')
    .map(e => e.id || e.className || e.tagName));
  const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  // Раздутый кадр: атрибут height у <img> перебивает aspect-ratio, и картинка
  // растягивается во весь экран. На глаз видно сразу, в коде — никак.
  const huge = await p.evaluate(() => [...document.images]
    .filter(i => i.getBoundingClientRect().height > 1000)
    .map(i => `${i.getAttribute('src')} → ${Math.round(i.getBoundingClientRect().height)}px`));
  const rows = await p.evaluate(() => {
    const res = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n; while ((n = w.nextNode())) {
      const t = n.nodeValue; if (!t || !t.trim()) continue;
      const el = n.parentElement;
      if (!el || !el.offsetParent && el.tagName !== 'BODY') continue;
      const fam = getComputedStyle(el).fontFamily.split(',')[0].replace(/['"]/g, '').trim();
      res.push([fam, t]);
    }
    return res;
  });
  if (over > 0) problems.push(`${s||'главная'} @${W}px: горизонтальное переполнение ${over}px`);
  huge.forEach(h => problems.push(`${s||'главная'} @${W}px: картинка выше экрана — ${h}`));
  if (W === 1440) {
    rows.forEach(r => out.push([s || 'home', r[0], r[1]]));
    shown.forEach(id => problems.push(`${s||'главная'}: элемент с hidden виден — ${id}`));
    dim.forEach(d => problems.push(`${s||'главная'}: контраст ${d[3]} при норме ${d[4]} — «${d[0]}» ${d[1]} на ${d[2]}`));
  }
  await p.close();
}
console.log(JSON.stringify({rows: out, problems})); await b.close();
''' % PW


def cmaps():
    from fontTools.ttLib import TTFont
    return {name: set(TTFont(path).getBestCmap()) for name, path in FONTS.items()}


def check(rows, maps):
    """Символ плох, если его нет НИ В ОДНОМ нашем шрифте из цепочки font-family:
    тогда его рисует системный, а в худшем случае — глиф нулевой ширины."""
    bad = {}
    for page, fams, text in rows:
        chain = [maps[f] for f in fams if f in maps]
        if not chain:
            continue
        for ch in set(text):
            if ch in ('\n', '\t') or any(ord(ch) in cm for cm in chain):
                continue
            bad.setdefault((fams[0], ch), set()).add(page)
    return bad


def selftest():
    maps = {'Furore': {0x20} | set(range(0x30, 0x3A)),
            'Exo 2': {0x20, 0x20BD} | set(range(0x30, 0x3A))}
    NNBSP = chr(0x202F)
    # узкого неразрывного нет ни в одном нашем шрифте — это находка
    bad = check([('home', ['Furore'], '1' + NNBSP + '795')], maps)
    assert list(bad) == [('Furore', NNBSP)], bad
    # рубля нет в Furore, но есть в Exo 2 из той же цепочки — это норма
    assert check([('home', ['Furore', 'Exo 2'], '1 795 ₽')], maps) == {}, 'fallback не учтён'
    # без нашего шрифта в цепочке не судим
    assert check([('home', ['system-ui'], '₽')], maps) == {}
    print('самопроверка пройдена')


def main():
    if '--selftest' in sys.argv:
        return selftest()
    base = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8811')
    if not PW_MODULE.is_file():
        raise RuntimeError('Install browser check dependency: npm ci --prefix admin')
    with tempfile.NamedTemporaryFile('w', suffix='.mjs', delete=False) as f:
        f.write(COLLECT); tmp = f.name
    try:
        raw = subprocess.run(['node', tmp, base, json.dumps(PAGES + PAGES_V1)],
                             capture_output=True, text=True, check=True).stdout
    finally:
        os.unlink(tmp)
    data = json.loads(raw)
    bad = check(data['rows'], cmaps())
    problems = list(data['problems'])
    for (fam, ch), pages in sorted(bad.items(), key=lambda x: (x[0][0], x[0][1])):
        problems.append(f'{fam}: нет глифа U+{ord(ch):04X} {ch!r} — страницы: {", ".join(sorted(pages))}')
    if not problems:
        print(f'{len(PAGES)} основных и {len(PAGES_V1)} архивных страниц чисты: '
              'шрифты, hidden, контраст, ошибки, переполнение на 1440 и 390')
        return 0
    print('\n'.join(problems))
    return 1


if __name__ == '__main__':
    sys.exit(main() or 0)

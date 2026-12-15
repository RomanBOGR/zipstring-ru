#!/usr/bin/env python3
"""Сборка главной и внутренних страниц ZipString в корне проекта.

Исходник главной — v2/index.html; общие шапка, футер и скрипты
внутренних страниц определены здесь. Запуск: python3 v2/build.py
"""
import os, re, html, json, hashlib
from pathlib import Path
from urllib.parse import quote

CSS_V, THREAD_V, MOTION_V, PAGE_V = 73, 18, 7, 11
PHOTO_V = 3
ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V2_DIR = os.path.dirname(os.path.abspath(__file__))
# размеры кадров — из файлов, чтобы в разметке не врали width/height
_PH = json.load(
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content', 'photo-sizes.json')))
PHOTO_AR = {k: f'{v[0]}/{v[1]}' for k, v in _PH.items()}
PHOTO_DIM = {k: f'width="{v[0]}" height="{v[1]}"' for k, v in json.load(
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content', 'photo-sizes.json'))).items()}

NAV = [('/products/', 'Продукты'), ('/tricks/', 'Трюки'),
       ('/instructions/', 'Инструкции'), ('/faq/', 'Вопросы'),
       ('/about/', 'О бренде'), ('/b2b/', 'Для бизнеса')]

SITE_URL = 'https://zipstring.ru'
ORG_ID = f'{SITE_URL}/#organization'


def schema_graph(canonical, title, desc, extra=None):
    page_url = f'{SITE_URL}/{canonical}/' if canonical else f'{SITE_URL}/'
    graph = [{
        '@type': 'Organization', '@id': ORG_ID, 'name': 'ООО «Бэйби Опт Груп»',
        'url': SITE_URL, 'logo': f'{SITE_URL}/v2/assets/logo-blue.svg',
        'brand': {'@type': 'Brand', 'name': 'ZipString'}
    }]
    if not canonical:
        graph.append({'@type': 'WebSite', '@id': f'{SITE_URL}/#website', 'url': SITE_URL,
                      'name': 'ZipString', 'publisher': {'@id': ORG_ID}, 'inLanguage': 'ru-RU'})
    else:
        graph.append({'@type': 'BreadcrumbList', 'itemListElement': [
            {'@type': 'ListItem', 'position': 1, 'name': 'Главная', 'item': SITE_URL},
            {'@type': 'ListItem', 'position': 2, 'name': title, 'item': page_url}
        ]})
    if extra:
        graph.extend(extra)
    return json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False).replace('<', '\\u003c')


def product_schema(product, canonical):
    return {'@type': 'Product', '@id': f'{SITE_URL}/{canonical}/#product', 'name': f"ZipString {product['name']}",
            'description': product['lead'], 'image': [f'{SITE_URL}{product["img"].split("?")[0]}'],
            'brand': {'@type': 'Brand', 'name': 'ZipString'}, 'category': 'Трюковая игрушка'}


def faq_schema():
    return {'@type': 'FAQPage', 'mainEntity': [
        {'@type': 'Question', 'name': question, 'acceptedAnswer': {'@type': 'Answer', 'text': answer}}
        for _section, items in FAQ for question, answer in items
    ]}


def howto_schema(model, items):
    return {'@type': 'HowTo', 'name': f'Как начать с {model}',
            'description': f'Инструкция ZipString {model}',
            'step': [{'@type': 'HowToStep', 'position': i, 'name': name, 'text': text}
                     for i, (name, text, *_rest) in enumerate(items, 1)]}


SHELL = '''<!DOCTYPE html>
<html lang="ru">
<head>
<script>document.documentElement.classList.add('js')</script>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:type" content="{og_type}">
<meta property="og:locale" content="ru_RU">
<meta property="og:image" content="{og_image}">
<meta property="og:url" content="https://zipstring.ru/{canonical}/">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{title}">
<meta name="twitter:description" content="{desc}">
<meta name="twitter:image" content="{og_image}">
<link rel="canonical" href="https://zipstring.ru/{canonical}/">
<script type="application/ld+json">{jsonld}</script>
<link rel="preload" as="font" type="font/woff2" href="/v2/fonts/GolosText-Black.woff2?v=2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="/v2/fonts/Exo2-Regular.woff2?v=2" crossorigin>
<link rel="stylesheet" href="/v2/style.css?v={css}">
</head>
<body>

<div class="topbar">Официальный дистрибьютор ZipString в России<span class="topbar-more"> <i>•</i> ТР ТС 008/2011 <i>•</i> Гарантия 1 год</span></div>

<header>
  <div class="wrap header-in">
    <a href="/" class="logo"><img src="/v2/assets/logo-blue.svg" alt="ZipString" width="528" height="188"></a>
    <nav id="nav">{nav}</nav>
    <a href="/products/" class="btn btn-teal hdr-buy">Модели</a>
    <button class="burger" type="button" aria-label="Меню" aria-expanded="false" aria-controls="nav">
      <span></span><span></span><span></span>
    </button>
  </div>
</header>

<main>
{body}
</main>

<footer>
  <div class="wrap">
    <div class="foot-top">
      <div class="foot-logo">
        <img src="/v2/assets/logo-light.svg" alt="ZipString" width="528" height="188">
        <p>Официальный дистрибьютор ZipString в России. Запусти нить — открой мир трюков.</p>
      </div>
      <div>
        <h5>Продукты</h5>
        <ul>
          <li><a href="/original/">Original</a></li>
          <li><a href="/aracna/">Aracna</a></li>
          <li><a href="/products/">Сравнить модели</a></li>
        </ul>
      </div>
      <div>
        <h5>Узнать</h5>
        <ul>
          <li><a href="/tricks/">Библиотека трюков</a></li>
          <li><a href="/instructions/">Инструкция Original</a></li>
          <li><a href="/instructions-aracna/">Инструкция Aracna</a></li>
          <li><a href="/quiz/">Тест на ZIP-стиль</a></li>
          <li><a href="/about/">О бренде</a></li>
        </ul>
      </div>
      <div>
        <h5>Поддержка</h5>
        <ul>
          <li><a href="/faq/">Вопросы и ответы</a></li>
          <li><a href="/contact/">Контакты</a></li>
          <li><a href="/terms/">Условия</a></li>
          <li><a href="/privacy/">Конфиденциальность</a></li>
        </ul>
      </div>
    </div>
    <div class="foot-legal">
      <p>ООО «Бэйби Опт Груп», ИНН 7801623948, КПП 780101001. 199397, Санкт-Петербург, ул. Нахимова, д. 5, корп. 1, лит. А, пом. 128.</p>
      <p>Поддержка: <a href="tel:88007072564">8 (800) 707-25-64</a> · <a href="mailto:service@babyoptgroup.ru">service@babyoptgroup.ru</a>. Изготовитель: ZipString LLC, Alpharetta GA, США.</p>
    </div>
    <div class="foot-bottom">
      <span>© 2026 ZipString. Официальный дистрибьютор в России.</span>
      <span>ZipString · Запускай. Удивляй.</span>
    </div>
  </div>
</footer>

<script src="/v2/page.js?v={page}" defer></script>
<script src="/v2/motion.js?v={motion}" defer></script>
</body>
</html>
'''


# ─── блоки ──────────────────────────────────────────────────────────────────

def page_hero(label, title, lead, extra='', cms_key=None):
    title_attr = f' data-cms-text="{cms_key}.title"' if cms_key else ''
    lead_attr = f' data-cms-text="{cms_key}.lead"' if cms_key else ''
    return f'''<section class="page-hero">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h1 class="h1"{title_attr}>{title}</h1>
    <p class="lead"{lead_attr}>{lead}</p>
    {extra}
  </div>
</section>'''


def prose(label, title, blocks, tone=''):
    inner = '\n      '.join(blocks)
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <div class="prose" data-reveal>
      {inner}
    </div>
  </div>
</section>'''


def steps(label, title, items, tone=''):
    li = '\n      '.join(
        f'<li><span class="step-n">{i+1}</span><div><h3>{t}</h3><p>{d}</p></div></li>'
        for i, (t, d) in enumerate(items))
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <ol class="steps" data-reveal-group>
      {li}
    </ol>
  </div>
</section>'''


def qa_block(label, title, items, tone='is-soft'):
    qs = '\n      '.join(
        f'<details class="qa"><summary>{q}</summary><p>{a}</p></details>' for q, a in items)
    return f'''<section class="sec {tone}" id="faq">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <div class="qa-list" data-reveal-group>
      {qs}
    </div>
  </div>
</section>'''


def trick_cards(items, levels=None):
    cards = []
    for slug, name in items:
        video = '/assets/video/tricks/' + quote(slug) + '.mp4'
        poster = '/assets/img/poster/tricks/' + quote(slug) + '.jpg'
        level = levels[slug] if levels is not None else None
        attr = f' data-level="{level}"' if level else ''
        badge = f'<small class="trick-level">{level.capitalize()}</small>' if level else ''
        cards.append(f'''<a class="trick" href="{video}" data-lightbox="{html.escape(name)}"{attr}
        style="background-image:url({poster})">
        <video muted loop playsinline preload="none" poster="{poster}" data-src="{video}"></video>
        <span>{html.escape(name)}</span>{badge}<i class="trick-go">Смотреть</i></a>''')
    return '\n      '.join(cards)


def tricks_grid(label, title, items, tone='is-teal', more=None, levels=None):
    cards = trick_cards(items, levels)
    head = f'<a href="{more[0]}" class="btn btn-white">{more[1]}</a>' if more else ''
    filters = '''<div class="trick-filters" role="group" aria-label="Сложность трюков">
      <button type="button" aria-pressed="true" data-level="all">Все</button>
      <button type="button" aria-pressed="false" data-level="начинающий">Начинающий</button>
      <button type="button" aria-pressed="false" data-level="средний">Средний</button>
      <button type="button" aria-pressed="false" data-level="продвинутый">Продвинутый</button>
    </div>''' if levels is not None else ''
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <div class="sec-head" data-reveal>
      <div><span class="eyebrow">{label}</span><h2 class="h2">{title}</h2></div>
      {head}
    </div>
    {filters}
    <div class="tricks-grid" data-reveal-group>
      {cards}
    </div>
  </div>
</section>'''


def cta(title, text, buttons):
    btns = '\n      '.join(
        f'<a href="{u}" class="btn {c}">{t}</a>' if u else
        f'<span class="btn {c} is-disabled">{t}</span>' for u, t, c in buttons)
    return f'''<section class="cta">
  <img class="cta-mark" src="/v2/assets/monogram-white.svg" alt="" aria-hidden="true" width="240" height="240">
  <div class="wrap">
    <span class="eyebrow">Запускай. Удивляй.</span>
    <h2 class="h2">{title}</h2>
    <p>{text}</p>
    <div class="cta-btns">
      {btns}
    </div>
  </div>
</section>'''



def reasons(label, title, items, tone='is-blue'):
    li = '\n      '.join(
        f'<li><i class="ico" style="--ico:url(/v2/assets/icons/{ic}.svg)"></i>'
        f'<span class="reason-n">{i+1:02d}</span><h3>{t}</h3><p>{d}</p></li>'
        for i, (t, d, ic) in enumerate(items))
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <ul class="reasons" data-reveal-group>
      {li}
    </ul>
  </div>
</section>'''


def rivals(label, title, lead, rows, note, tone=''):
    tr = '\n          '.join(
        f'<tr><td data-label="Что важно">{k}</td>'
        f'<td class="cmp-bad" data-label="Копия за 300–900 ₽">{bad}</td>'
        f'<td class="cmp-good" data-label="ZipString">{good}</td></tr>'
        for k, bad, good in rows)
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <p class="lead" data-reveal>{lead}</p>
    <div class="table-scroll" data-reveal>
      <table class="cmp cmp-cards">
        <thead><tr><th>Что важно</th><th>Копия за 300–900 ₽</th><th>ZipString</th></tr></thead>
        <tbody>
          {tr}
        </tbody>
      </table>
    </div>
    <p class="note">{note}</p>
  </div>
</section>'''


def press_quotes(label, title, items, tone='is-soft'):
    cards = '\n      '.join(
        f'<figure class="quote">'
        f'<img src="/v2/assets/photo/{pic}.webp?v={PHOTO_V}" data-cms-image="photo.{pic}" alt="{alt}" loading="lazy" {PHOTO_DIM[pic]}>'
        f'<blockquote>{q}</blockquote>'
        f'<figcaption>{who}{(" · " + note) if note else ""}</figcaption></figure>'
        for who, q, note, pic, alt in items)
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <div class="quotes" data-reveal-group>
      {cards}
    </div>
  </div>
</section>'''


def community(label, title, lead, items, tone='is-teal'):
    cards = '\n      '.join(
        f'<li><h3>{t}</h3><p>{d}</p></li>' for t, d in items)
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <p class="lead" data-reveal>{lead}</p>
    <ul class="club" data-reveal-group>
      {cards}
    </ul>
  </div>
</section>'''



def photo_split(label, title, text, pic, alt, tone='', flip=False):
    return f'''<section class="sec {tone}">
  <div class="wrap split{' is-flip' if flip else ''}">
    <div class="split-txt" data-reveal>
      <span class="eyebrow">{label}</span>
      <h2 class="h2">{title}</h2>
      <div class="prose">{text}</div>
    </div>
    <figure class="split-pic" data-reveal>
      <img src="/v2/assets/photo/{pic}.webp?v={PHOTO_V}" data-cms-image="photo.{pic}" alt="{alt}" loading="lazy" {PHOTO_DIM[pic]}>
    </figure>
  </div>
</section>'''


def gallery(label, title, items, tone='is-soft'):
    cells = '\n      '.join(
        f'<figure><a href="/v2/assets/photo/{pic}.webp?v={PHOTO_V}" target="_blank" rel="noopener" '
        f'aria-label="Открыть изображение: {alt}"><img src="/v2/assets/photo/{pic}.webp?v={PHOTO_V}" '
        f'data-cms-image="photo.{pic}" alt="{alt}" loading="lazy" {PHOTO_DIM[pic]} style="aspect-ratio:{PHOTO_AR[pic]}"></a>'
        f'<figcaption>{cap}</figcaption></figure>'
        for pic, alt, cap in items)
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <div class="gallery" data-reveal-group>
      {cells}
    </div>
  </div>
</section>'''



def product_video(label, title, video, poster, note=''):
    return f'''<section class="sec" id="in-action">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <div class="how-media" data-reveal>
      <video src="{video}" poster="{poster}" controls playsinline preload="none"></video>
    </div>
    {f'<p class="note">{note}</p>' if note else ''}
  </div>
</section>'''



def official_videos(items):
    cards = '\n      '.join(
        f'<figure><video src="/assets/video/{name}.mp4" poster="/assets/img/poster/{name}.jpg" '
        f'aria-label="{title}" controls playsinline preload="metadata"></video>'
        f'<figcaption>{title}</figcaption></figure>' for name, title in items)
    return f'''<section class="sec is-soft">
  <div class="wrap">
    <span class="eyebrow">Официальные материалы ZipString</span>
    <h2 class="h2" data-reveal>Ещё больше видео</h2>
    <div class="media-grid">{cards}</div>
  </div>
</section>'''


def reviews(label, title, items, note, tone='is-soft'):
    cards = '\n      '.join(
        f'<figure class="review"><div class="review-stars" aria-label="5 из 5">★★★★★</div>'
        f'<blockquote><b>{t}</b><p>{txt}</p></blockquote>'
        f'<figcaption>{who} · ZipString {model} · {date}</figcaption></figure>'
        for who, date, model, t, txt in items)
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <div class="reviews" data-reveal-group>
      {cards}
    </div>
    <p class="note">{note}</p>
  </div>
</section>'''


def render(path, title, desc, body, active='', og_image=None, schema_extra=None):
    nav = '\n      '.join(
        f'<a href="{u}"{active_attr}>{t}</a>'
        for u, t in NAV
        for active_attr in [' aria-current="true"' if u == active else ''])
    canonical = path.split('/')[0]
    out = SHELL.format(title=html.escape(title), desc=html.escape(desc), nav=nav, body=body,
                       canonical=canonical, og_type='website',
                       og_image=og_image or f'{SITE_URL}/assets/img/poster/hero-wide.jpg',
                       jsonld=schema_graph(canonical, title, desc, schema_extra),
                       css=CSS_V, motion=MOTION_V, page=PAGE_V)
    path = os.path.join(ROOT_DIR, path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as target:
        target.write(re.sub(r'(?m)^ +$', '', out))
    return path


def legacy_redirect(slug, destination=None):
    destination = destination or slug
    path = os.path.join(V2_DIR, slug, 'index.html')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as target:
        target.write(f'''<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="robots" content="noindex"><meta http-equiv="refresh" content="0; url=/{destination}/">
<title>ZipString — страница перенесена</title></head><body>
<a href="/{destination}/">Перейти на страницу ZipString</a></body></html>\n''')


# ─── данные ─────────────────────────────────────────────────────────────────

# Видео обнаруживаются по каталогу; названия и сложность живут в редакционных данных.
_TRICK_DIR = Path(ROOT_DIR) / 'assets/video/tricks'
with open(Path(V2_DIR) / 'content/tricks.json', encoding='utf-8') as source:
    _TRICK_META = json.load(source)
_TRICK_FILES = {p.stem for p in _TRICK_DIR.glob('*.mp4')}
if _TRICK_FILES != set(_TRICK_META):
    raise RuntimeError(f'Не классифицированы трюки: {_TRICK_FILES - set(_TRICK_META)}; '
                       f'лишние уровни: {set(_TRICK_META) - _TRICK_FILES}')
if any(not isinstance(meta.get('title'), str) or not meta['title'].strip() or
       meta.get('level') not in ('начинающий', 'средний', 'продвинутый')
       for meta in _TRICK_META.values()):
    raise RuntimeError('Некорректные данные трюков')
TRICKS = sorted(((slug, meta['title']) for slug, meta in _TRICK_META.items()),
                key=lambda item: item[1].casefold())
TRICK_NAMES = dict(TRICKS)
TRICK_LEVELS = {slug: meta['level'] for slug, meta in _TRICK_META.items()}
FEATURED_TRICKS = tuple(slug for slug, meta in sorted(_TRICK_META.items(),
                         key=lambda item: item[1].get('featured_order', 9999)) if meta.get('featured'))

PRODUCTS = {
    'original': dict(
        name='Original', price='Цена появится позже', status='Скоро в продаже',
        tagline='Модель, с которой начался ZipString',
        lead='Два синхронных мотора разгоняют закольцованную нить, и петля парит в воздухе, '
             'повторяя движение руки. Та самая модель, с которой ZipString увидел весь мир.',
        img='/v2/assets/product-original.webp?v=3',
        colors=[('#E71E25', 'Rockit Red', '/v2/assets/product-original.webp?v=3', '/v2/assets/photo/hand-red.webp?v=3'),
                ('#1E62AE', 'Bodacious Blue', '/v2/assets/product-original-blue.webp?v=3', '/v2/assets/photo/hand-blue.webp?v=3')],
        specs=[('Заряда хватает', '3–4 часа игры'), ('Полная зарядка', '1,5–2 часа, USB-C'),
               ('В комплекте', '3 нити разной длины, кабель, инструкция'), ('Цвета', 'красный и синий'),
               ('Возраст', 'с 4 лет, младше 8 — под присмотром'), ('Сертификация', 'ТР ТС 008/2011, ASTM, EN71'),
               ('Защита', 'датчик нагрузки останавливает моторы'), ('Питание', 'встроенный аккумулятор, без батареек'),
               ('Гарантия', '1 год от производственного брака'), ('Трюки', 'видео в библиотеке')],
        how=('Как это работает', 'Почему нить держится в воздухе', [
            ('Два мотора разгоняют петлю',
             'Внутри корпуса пара роликов с электроприводом. Они раскручивают замкнутую нить до скорости, '
             'на которой она перестаёт провисать.'),
            ('Воздух держит нить',
             'Сопротивление воздуха создаёт подъёмную силу — та же физика, что поднимает самолёт. '
             'Петля держит форму и следует за движением руки.'),
            ('Рука задаёт рисунок',
             'Нить повторяет движение кисти с задержкой. Отсюда трюки: ведёте руку — петля рисует фигуру в воздухе.'),
        ]),
        kit=['Устройство ZipString Original', '3 сменные нити разной длины (подходят и к Aracna)',
             'Кабель USB-C для зарядки', 'Инструкция на русском', 'QR-код на библиотеку трюков'],
        tricks=['лучник', 'портал', 'штопор', 'бесконечность'],
        gallery=[('hand-red', 'ZipString Original красного цвета в руке', 'Rockit Red'),
                 ('hand-blue', 'ZipString Original синего цвета в руке', 'Bodacious Blue')],
        infographics=[('original-info-1', 'Original с летающей нитью и примерами трюков', 'Нить оживает в воздухе'),
                      ('original-info-2', 'ZipString Original на шоу Shark Tank', 'ZipString на шоу Shark Tank'),
                      ('original-info-3', 'Примеры трюков с ZipString Original', 'Свой трюк найдётся для каждого'),
                      ('original-info-4', 'Ребёнок играет с ZipString Original', 'Игра, которую хочется показать друзьям'),
                      ('original-info-5', 'ZipString Original и летающая нить', 'Запускай и удивляй'),
                      ('original-info-6', 'Кнопка и разъём зарядки синего ZipString Original', 'Всё начинается с одного нажатия'),
                      ('original-info-7', 'Красный ZipString Original и нити разной длины', 'Меняй нить — пробуй новое')],
        official_videos=[('original-demo-1', 'Original на прогулке'),
                         ('original-demo-2', 'Трюк «Штопор»'),
                         ('original-demo-3', 'Трюк The Spray'),
                         ('original-demo-4', 'Трюк «Балерина»'),
                         ('original-demo-5', 'Трюк «Пони»'),
                         ('original-demo-6', 'Красный Original крупным планом'),
                         ('original-demo-7', 'Первое знакомство с Original'),
                         ('original-demo-8', 'Original на улице')],
        promo=[('В движении', 'Петля следует за рукой',
                '<p>Проведи рукой — и нить повторит движение в воздухе. Начни с простых фигур, '
                'а потом загляни в библиотеку трюков за новыми идеями.</p>',
                'original-action', 'ZipString Original красного цвета в движении', '', False)],
        video=('/assets/video/ru-about-original.mp4', '/assets/img/poster/ru-about-original.jpg',
               'Полминуты про то, как устроен Original и что он умеет.'),
        qa=[('Чем Original отличается от Aracna?',
             'Original — базовая механика: нить запускается и крутится, пока нажата кнопка. '
             'У Aracna есть возврат нити и в комплекте больше нитей, но заряда хватает примерно на час.'),
            ('Нить порвалась — что делать?',
             'Поставить новую из комплекта, это занимает меньше минуты. Нити Original и Aracna взаимозаменяемы.'),
            ('Сколько трюков реально освоить?',
             'Начните с инструкции и простых движений. Затем попробуйте ролики в библиотеке трюков.'),
            ('Как играть безопасно?',
             'Соблюдайте инструкцию: не наматывайте нить на пальцы и не направляйте устройство в лицо. '
             'Детям младше 8 лет нужен присмотр взрослых.'),
            ('Долго ли держит заряд?',
             '3–4 часа активной игры, полная зарядка занимает 1,5–2 часа по USB-C. Батареек не нужно.'),
            ('Можно ли играть на улице?',
             'Да, но избегайте ветра и влаги: ветер сбивает петлю с оси, а вода вредит механизму. '
             'Не давайте нити мести землю — так в ролики попадает грязь.'),
            ('Как проверить оригинальность?',
             'У официального дистрибьютора '
             'можно запросить документы о соответствии ТР ТС 008/2011; гарантия на устройство — 1 год.')],
    ),
    'aracna': dict(
        name='Aracna', price='Цена появится позже', status='Скоро в продаже',
        tagline='Запуск и возврат нити',
        lead='Aracna запускает нить и возвращает её обратно нажатием кнопки. '
             'Попробуйте движения с возвратом и трюки двумя руками.',
        img='/v2/assets/product-aracna.webp?v=3',
        colors=[('#4CC4F2', 'Aesthetic Aqua', '/v2/assets/product-aracna.webp?v=3')],
        specs=[('Особенность', 'запуск и автонамотка нити'), ('Заряда хватает', 'около часа игры'),
               ('Полная зарядка', '45 минут, USB-C'),
               ('В комплекте', '5 сменных нитей'),
               ('Длины нитей', '76, 168 и 229 см'),
               ('Возраст', 'с 4 лет, младше 8 — под присмотром'), ('Сертификация', 'ТР ТС 008/2011, ASTM, EN71')],
        kit=['Устройство ZipString Aracna с манжетой на запястье', '5 сменных нитей',
             'Нить 168 см уже заправлена в устройство', 'Кабель USB-C для зарядки',
             'Инструкция на русском', 'QR-код на библиотеку трюков'],
        tricks=['телепорт', 'турбокольцо', 'шаг-поворот', 'крутой вираж'],
        video=('/assets/video/ru-about-aracna.mp4', '/assets/img/poster/ru-about-aracna.jpg',
               'Запуск и возврат нити одним нажатием.'),
        gallery=[('pkg-aracna', 'Упаковка ZipString Aracna', 'Упаковка Aracna с информацией на русском')],
        infographics=[('aracna-info-1', 'Голубой ZipString Aracna и сменные нити', 'Нить для каждого нового трюка'),
                      ('aracna-info-2', 'Светящаяся нить рядом с ZipString Aracna', 'Нить в новом свете'),
                      ('aracna-info-3', 'Кнопки и индикаторы ZipString Aracna', 'Управляй движением нити'),
                      ('aracna-info-4', 'Запуск и возврат нити ZipString Aracna', 'Запускай и возвращай одним нажатием'),
                      ('aracna-info-5', 'Голубой ZipString Aracna в действии', 'Лови взгляды каждым движением'),
                      ('aracna-info-6', 'Нити и разъём зарядки ZipString Aracna', 'Заряди и возвращайся к игре')],
        official_videos=[('aracna-demo-1', 'Aracna в действии'),
                         ('aracna-demo-2', 'Игра двумя устройствами'),
                         ('aracna-demo-3', 'Манжета на запястье'),
                         ('aracna-portal', 'Портал и лучник'),
                         ('aracna-web-splat', 'Трюк Web Splat'),
                         ('aracna-blast', 'Трюк Blast'),
                         ('aracna-lasso', 'Трюк Lasso')],
        promo=[('Идея для подарка', 'Подари момент восхищения',
                '<p>Нить взлетает от одного нажатия, а дальше хочется показать её всем вокруг. '
                'ZipString Aracna — подарок, с которым можно сразу начать играть и пробовать трюки.</p>',
                'aracna-gift', 'Человек с голубым ZipString Aracna и летающей нитью', 'is-soft', False),
               ('Как играть', 'Запускай. Возвращай. Удивляй.',
                '<p>Нажми кнопку, чтобы запустить петлю в воздух. Нажми ещё раз — нить вернётся '
                'в устройство. Осваивай движения с возвратом и придумывай свои связки.</p>',
                'aracna-launch', 'Два кадра запуска и возврата нити ZipString Aracna', '', True)],
        how=('Как это работает', 'Технология двойной катушки', [
            ('Нажми и запусти', 'Первое нажатие выбрасывает нить вперёд — в воздухе она разворачивается в петлю.'),
            ('Верни обратно', 'Второе нажатие включает вторую катушку, и нить втягивается в корпус, не останавливая вращения.'),
            ('Работай двумя руками', 'Устройство симметрично, поэтому второй Aracna берётся в другую руку — отсюда парные трюки.'),
        ]),
        qa=[('Зачем нужен возврат нити?',
             'Он позволяет стрелять нитью вперёд и забирать её обратно, не выключая устройство — отсюда трюки, '
             'которых на Original не сделать, и игра двумя руками.'),
            ('Держит ли Aracna заряд так же долго?',
             'Нет, около часа против 3–4 у Original: вторая катушка тратит энергию. Зато заряжается за 45 минут.'),
            ('Нити подходят от Original?',
             'Да, нити двух моделей взаимозаменяемы.')],
    ),
}


REASONS = [
    ('Развивает координацию',
     'Пробуй новые движения, комбинируй трюки и отвлекись от экрана.', 'hand'),
    ('Для всей семьи',
     'С 4 лет, но обычно с 5 ребёнку проще управлять нитью. Младше 8 — под присмотром взрослых. '
     'Верхней границы нет: взрослые втягиваются не меньше детей.', 'family'),
    ('Без батареек',
     'Аккумулятор и зарядка по USB-C. Не нужно докупать элементы питания и думать, куда их деть.', 'usb'),
    ('Сертифицировано',
     'Сертификация по ТР ТС 008/2011 «О безопасности игрушек». Играйте по инструкции; до 8 лет — под присмотром взрослых.', 'shield'),
    ('Два цвета и упаковка Try Me',
     'Original — красный и синий, попробовать можно прямо в магазине, не вскрывая коробку.', 'box'),
    ('Библиотека трюков',
     'Подборка роликов: смотри движения, повторяй и придумывай свои связки.', 'tricks'),
    ('Проверено Shark Tank',
     'Основатели вышли к инвесторам в 14-м сезоне шоу и получили сделку. Дальше — миллионы проданных устройств.', 'star'),
    ('Российский склад',
     'Официальный дистрибьютор, отгрузка из Санкт-Петербурга, гарантия год и чек.', 'truck'),
]

RIVALS = [
    ('Нить', 'Путается и рвётся на второй день',
     'Патентованный шов, не путается; 3–5 сменных нитей в комплекте'),
    ('Трюки', 'Крутится по кругу, и это всё',
     'Больше сотни трюков, библиотека роликов и QR-код в коробке'),
    ('Питание', 'Батарейки, часто не в комплекте',
     'Аккумулятор, зарядка по USB-C'),
    ('Механика', 'Один мотор, шумит и быстро выходит из строя',
     'Два синхронных мотора — тихо и стабильно'),
    ('Инструкция', 'Чаще всего отсутствует',
     'Инструкция на русском и обучающие видео'),
    ('Гарантия', 'Продавец без документов',
     'Официальный дистрибьютор, гарантия год, сертификат ТР ТС 008/2011'),
]

# Пресса. Каждая строка держится на источнике, который можно открыть, —
# поэтому здесь факты, а не цитаты в кавычках: под Forbes и Good Morning America
# подтверждения не нашлось, и выдумывать их нельзя.
PRESS = [
    ('Shark Tank, 14-й сезон',
     'Остин Хиллам и Стивен Фацио вышли к инвесторам с ZipString и просили 100 000 долларов за 10 % компании.',
     'ABC', 'press-sharktank', 'Основатели ZipString на съёмочной площадке Shark Tank'),
    ('Toy of the Year',
     'ZipString Aracna номинирована на премию Toy of the Year — главную награду американской индустрии '
     'игрушек; ранее в финал выходила модель Luma.',
     'The Toy Foundation', 'press-toty', 'Знак «Toy of the Year»'),
    ('Good Housekeeping, Forbes, Good Morning America',
     'ZipString показывали в американских телешоу и писали о нём в деловой прессе. Институт Good Housekeeping '
     'тестировал игрушку в своём обзоре: «Мы бы не подумали, что кусок нити так впечатлит детей».',
     'по данным правообладателя', 'press-toyfair', 'Команда ZipString на выставке Toy Fair'),
    ('Georgia Tech',
     'Основатели — выпускники Georgia Tech; университет писал о том, как их студенческий проект вышел '
     'на крупнейшую в мире выставку игрушек.',
     'gatech.edu', 'press-nytf', 'Команда ZipString на выставке игрушек в Нью-Йорке'),
]

ZIPSTER = [
    ('Один на один',
     'Трюки и эксперименты где угодно: во дворе, в комнате, на берегу. Повод отложить телефон.'),
    ('С друзьями и семьёй',
     'Устройство передают из рук в руки — за пять минут вовлекается вся компания.'),
    ('Начни с простого',
     'Смотри короткую инструкцию, попробуй запустить петлю и постепенно осваивай новые движения.'),
    ('Челлендж',
     'Кто быстрее, кто придумает свой трюк — соревнуйтесь и снимайте.'),
]


# Настоящие отзывы с zipstring.com (виджет Loox), перевод и адаптация.
# Подписаны площадкой и датой; пометку «проверенная покупка» не ставим,
# пока нет выгрузки с наших карточек на маркетплейсах.
REVIEWS = [
    ('Эмили М.', '22.09.2026', 'Aracna', 'Затмил все подарки на дне рождения',
     'Принесли на день рождения племянника — он бросил новый велосипед и самокат, как только это достали. '
     'Играли часами, пока не разрядилось. Взрослым понравилось не меньше.'),
    ('Дэрил У.', '28.09.2026', 'Aracna', 'Ближе всего к настоящему паутиномёту',
     'Из всего, что я видел, это лучше всего повторяет эффект паутины. Устройство гоняет нить по большой '
     'петле — выглядит именно так, как хочется фанатам Человека-паука. А трюков столько, что одной цены они и стоят.'),
    ('Эрик К.', '24.09.2026', 'Aracna', 'Работает ровно так, как обещают',
     'Собрано добротно, заряжается по кабелю. От полного заряда вышел примерно час активной игры.'),
    ('Меган О.', '24.09.2026', 'Aracna', 'Распутывается и заправляется легко',
     'Нить распутывается без нервов, поставить новую просто. Всё понятно без инструкции, зарядка удобная.'),
    ('Джона Т.', '24.09.2026', 'Original', 'Разобрались за минуту',
     'Очень весело и собирается моментально. Ребёнок готов играть с этим до скончания времён.'),
    ('Ребекка П.', '22.09.2026', 'Aracna', 'Лучшая покупка для внука',
     'Он в восторге, и папа его тоже. Куча нормального, чистого веселья. Спасибо.'),
]


def product_page(slug, p):
    swatches = ''
    for i, (c, n, img, *photo) in enumerate(p['colors']):
        photo_attr = f' data-photo="{photo[0]}"' if photo else ''
        pressed = 'true' if i == 0 else 'false'
        swatches += (f'<button type="button" style="--c:{c}" aria-pressed="{pressed}" '
                     f'aria-label="{n}" data-img="{img}" data-name="{n}"{photo_attr}></button>')
    photo_src = p['colors'][0][3] if slug == 'original' else ''
    photo = (f'<img class="product-photo" data-cms-image="product.{slug}.hand" src="{photo_src}" '
             f'alt="ZipString Original красного цвета в руке" width="851" height="851">'
             if photo_src else '')
    specs = '\n        '.join(
        f'<div><dt data-cms-text="product.{slug}.spec{i}.label">{k}</dt>'
        f'<dd data-cms-text="product.{slug}.spec{i}.value">{v}</dd></div>'
        for i, (k, v) in enumerate(p['specs'])
    )
    kit = '\n        '.join(
        f'<li data-cms-text="product.{slug}.kit{i}">{item}</li>'
        for i, item in enumerate(p['kit'])
    )
    body = f'''<section class="product" data-cms-product="{slug}">
  <div class="wrap product-in">
    <div class="product-media" data-swatch-target>
      <img src="{p['img']}" data-cms-image="product.{slug}.main" alt="ZipString {p['name']}" width="1298" height="900">
      {photo}
    </div>
    <div class="product-info">
      <span class="pill pill-light" data-cms-text="product.{slug}.status">{p['status']}</span>
      <h1 class="h1" data-cms-text="product.{slug}.title">{p['name']}</h1>
      <p class="product-tagline" data-cms-text="product.{slug}.tagline">{p['tagline']}</p>
      <p class="lead" data-cms-text="product.{slug}.lead">{p['lead']}</p>
      <div class="product-price" data-cms-text="product.{slug}.price">{p['price']}</div>
      <div class="swatches" data-swatches>{swatches}<span class="swatch-name">{p['colors'][0][1]}</span></div>
      <div class="product-btns product-links" aria-label="Где купить">
        <a class="btn btn-outline" data-cms-product-link="product.{slug}.wildberries" href="https://www.wildberries.ru/">WB</a>
        <a class="btn btn-outline" data-cms-product-link="product.{slug}.ozon" href="https://www.ozon.ru/">Ozon</a>
        <a class="btn btn-teal" data-cms-product-link="product.{slug}.direct" href="/{slug}/">Купить на сайте</a>
      </div>
      <p class="product-note" data-cms-text="product.{slug}.warranty">Гарантия на устройство — 1 год.</p>
      <p class="product-note"><a href="/{'instructions-aracna' if slug == 'aracna' else 'instructions'}/">Видеоинструкция {p['name']} →</a></p>
    </div>
  </div>
</section>

<section class="sec">
  <div class="wrap two-col">
    <div data-reveal>
      <span class="eyebrow">Характеристики</span>
      <h2 class="h2">Что внутри</h2>
      <dl class="specs specs-lg">
        {specs}
      </dl>
    </div>
    <div data-reveal>
      <span class="eyebrow">Комплект</span>
      <h2 class="h2">Что в коробке</h2>
      <ul class="kit">
        {kit}
      </ul>
    </div>
  </div>
</section>

{tricks_grid('Трюки', 'Начни с этих', [(slug, TRICK_NAMES[slug]) for slug in p['tricks']], more=('/tricks/', 'Вся библиотека'))}

{product_video('В движении', 'Как это выглядит вживую', *p['video']) if p.get('video') else ''}
{''.join(photo_split(*item) for item in p.get('promo', []))}
{gallery('Как выглядит', 'Устройство в руке', p['gallery'], tone='is-soft') if p.get('gallery') else ''}
{gallery('Идеи для игры', 'Больше поводов удивлять', p['infographics'])}
{official_videos(p['official_videos'])}
{steps(*p['how'], tone='is-soft') if p.get('how') else ''}
{qa_block('Вопросы', 'О модели ' + p['name'], p['qa'])}

{cta('Запусти свою нить', 'ZipString скоро появится в продаже. А пока выбирай модель и осваивай трюки.',
     [(None, 'Скоро в продаже', 'btn-teal')])}'''
    product_title = f"ZipString {p['name']} — {p['tagline']}"
    return render(f'{slug}/index.html', product_title, p['lead'][:150], body, '/products/',
                  og_image=f'{SITE_URL}{p["img"].split("?")[0]}', schema_extra=[product_schema(p, slug)])


# Основа — официальный FAQ от 03.09.2026; практические советы сверены с инструкциями моделей.
FAQ = [
    ('Об устройстве', [
        ('Что такое ZipString?',
         'Трюковая игрушка с летающей нитью и новый для российского рынка формат игры: устройство запускает '
         'замкнутую петлю нити в воздух, а вы управляете ей движением руки.'),
        ('Как это работает?',
         'Внутри два ролика с электроприводом, которые с высокой скоростью вращают замкнутую петлю из '
         'специальной нити. Сопротивление воздуха создаёт подъёмную силу и удерживает нить в полёте.'),
        ('Как играть безопасно?',
         'Играйте по инструкции: не наматывайте нить на пальцы, не направляйте устройство в лицо. '
         'Детям младше 8 лет нужен присмотр взрослых.'),
        ('Если нить запуталась, что делать?',
         'Отпустите кнопку и выключите устройство. Осторожно распутайте нить, не тяните её через ролики силой. '
         'Если она повреждена — замените на запасную. При перегрузке датчик останавливает моторы; '
         'после устранения причины можно нажать кнопку снова. Если нить застряла внутри Aracna, '
         'не разбирайте корпус — обратитесь в поддержку.'),
        ('Чем отличаются Original и Aracna?',
         'Original вращает петлю, пока нажата кнопка: заряда хватает примерно на 3–4 часа, в комплекте 3 нити. '
         'Aracna запускает нить и возвращает её обратно: около часа игры, в комплекте 5 нитей. '
         'Обе модели заряжаются по USB-C; выбирайте по желаемому способу игры.'),
        ('Может ли петля лежать горизонтально?',
         'Нет. Под действием силы тяжести петля всегда встаёт вертикально, а сопротивление воздуха удерживает '
         'её в полёте. Именно поэтому трюки выглядят так, будто нить парит.'),
        ('Для какого возраста подходит?',
         'С 4 лет, но обычно с 5 ребёнку проще повторять движения и осваивать трюки. Детям младше 8 лет '
         'рекомендуется играть под присмотром взрослых. Верхней границы нет: покупатели показывали ZipString '
         'самой разной публике — от врачей и юристов до людей 92 лет.'),
        ('Сколько держит батарея?',
         'При обычной игре одного заряда хватает примерно на 3–4 часа. Aracna работает около часа: вторая '
         'катушка тратит больше энергии, зато заряжается всего за 45 минут.'),
        ('Как заряжать?',
         'Через разъём USB-C, кабель входит в комплект.'),
        ('Как ухаживать за устройством?',
         'Периодически убирайте пыль, мелкий мусор и шерсть животных, особенно рядом с роликами. '
         'Не давайте нити мести пол — так она прослужит дольше.'),
    ]),
    ('Нити и комплект', [
        ('Что входит в комплект?',
         'У Original: устройство, 3 сменные нити разной длины, кабель USB-C и инструкция. У Aracna: устройство, '
         '5 сменных нитей, кабель USB-C и инструкция. На упаковке есть QR-код '
         'со ссылкой на видеоуроки.'),
        ('Нить порвалась — что делать?',
         'Выключите устройство, аккуратно извлеките повреждённую нить и установите запасную из комплекта. '
         'Для Original и Aracna порядок установки различается — смотрите соответствующую видеоинструкцию.'),
        ('С какого трюка начать?',
         'Сначала посмотрите <a href="/instructions/">инструкцию Original</a> или '
         '<a href="/instructions-aracna/">инструкцию Aracna</a>. Попробуйте запустить ровную петлю, '
         'затем переходите к простым движениям из <a href="/tricks/">библиотеки трюков</a>. '
         'Лучше начать в помещении без ветра, чтобы нить не касалась пола.'),
        ('Можно ли использовать нити от другой модели?',
         'Да, нити Original и Aracna взаимозаменяемы.'),
        ('Можно ли сделать нить самостоятельно?',
         'Технически да, но непросто: нужно подобрать лёгкую нить подходящего диаметра, слегка распушить '
         'поверхность и почти незаметно соединить концы в замкнутую петлю. Фирменная нить сделана именно так.'),
        ('Как получить доступ к библиотеке трюков?',
         'QR-код есть в каждой упаковке, а вся библиотека открыта на сайте — раздел «Трюки».'),
        ('Сколько трюков можно выполнять?',
         'Смотрите ролики в библиотеке, комбинируйте движения и придумывайте собственные связки.'),
    ]),
    ('Покупка, доставка, гарантия', [
        ('Где купить оригинал?',
         'Original скоро появится в продаже. Актуальный статус и цену опубликуем на странице модели.'),
        ('Как проверить продавца?',
         'Когда начнутся продажи, ссылки на официальные магазины появятся на страницах моделей. '
         'Документы о соответствии можно запросить у поддержки.'),
        ('Какая гарантия?',
         'Год на устройство от производственного брака. Механические повреждения и попадание воды гарантией '
         'не покрываются.'),
        ('Можно ли вернуть товар?',
         'Условия возврата зависят от способа покупки и категории товара. После начала продаж '
         'они будут указаны на площадке покупки; по вопросам качества напишите в поддержку.'),
        ('Как проходит доставка?',
         'Условия доставки появятся вместе с началом продаж. Способ, стоимость и срок '
         'будут зависеть от города и выбранного способа получения.'),
        ('Есть ли сертификаты безопасности?',
         'Да: сертификат соответствия ТР ТС 008/2011 «О безопасности игрушек», а также американский ASTM F963 '
         'и европейский EN 71. Копии предоставляем по запросу.'),
    ]),
]

TIMELINE = [
    ('2020', 'Рождение идеи',
     'Остин Хиллам и Стивен Фацио, студенты Georgia Tech, собирают прототип как учебный проект: '
     'два маленьких мотора гоняют нить по бесконечной петле.'),
    ('2021 · февраль', 'Вирусный взрыв',
     'Ролик с ZipString попадает в TikTok и набирает сто миллионов просмотров за неделю.'),
    ('2021 · апрель', 'Kickstarter: 500 % цели',
     'Цель кампании — 50 тысяч долларов. За первые двое суток собрано 250 тысяч.'),
    ('2022', 'Shark Tank',
     'Выход на американское телевидение и сделка с инвесторами. Игрушка попадает на полки крупных сетей.'),
    ('2023', 'Luma и Dude Perfect',
     'Появляется модель со светодиодом, а ролик с Dude Perfect набирает 50 миллионов просмотров.'),
    ('2024', 'Миллион устройств',
     'Продан миллионный ZipString, запуск в сети Target — больше двух тысяч магазинов.'),
    ('2025', 'Aracna',
     'Выходит первый нитевой вебшутер с возвратом нити. Бренд развивается на международных рынках.'),
    ('2026', 'Признание индустрии и Россия',
     'Модель Luma — в финалистах Toy of the Year, более двух миллионов проданных устройств, '
     'официальный дистрибьютор в России.'),
]

STEPS_ORIGINAL = [
    ('Зарядка', 'Подключите кабель USB-C к устройству. Индикатор горит во время зарядки и гаснет, когда она закончена. '
                'Полный цикл — 1,5–2 часа.'),
    ('Установка нити', 'Возьмите нить из комплекта и вставьте петлю в слот сбоку. Слегка потяните: нить должна держаться '
                       'и свободно свисать вниз.'),
    ('Хват', 'Возьмите устройство в кулак — крепко, но без напряжения. Кнопка запуска должна оказаться под большим пальцем.'),
    ('Первый запуск', 'Опустите руку вниз, нажмите кнопку и плавно поднимайте руку. Нить взлетит и начнёт вращаться. '
                      'Наклоняйте кисть — петля будет менять угол.'),
    ('Смена нити', 'Выключите устройство, потяните нить из слота снизу и вставьте новую. Разные нити дают разный рисунок следа.'),
    ('Уход', 'Убирайте пыль и ворсинки с колёс щёточкой, не давайте нити касаться пола, храните устройство в чехле.'),
]

STEPS_ARACNA = [
    ('Зарядка', 'Подключите кабель USB-C к порту на корпусе. Полная зарядка занимает около 45 минут — быстрее, чем у Original.'),
    ('Установка нити', 'Aracna работает на двойной катушке. Вставьте петлю в приёмный слот по маркировке на корпусе — '
                       'нить встанет со щелчком.'),
    ('Хват', 'Держите Aracna как вебшутер: «дуло» вперёд, рукоять в кулаке. Кнопка запуска под указательным пальцем, '
             'кнопка возврата — под большим.'),
    ('Первый запуск', 'Направьте устройство вперёд, а не вверх, и нажмите запуск. Нить вылетит и начнёт вращаться в воздухе — '
                      'первый раз держите руку неподвижно.'),
    ('Возврат нити', 'Пока нить крутится, нажмите кнопку возврата: нить втянется обратно. Это и есть главный приём Aracna — '
                     'отрабатывайте его до автоматизма.'),
    ('Две руки', 'Возьмите по устройству в каждую руку и запускайте нити поочерёдно или одновременно, синхронизируя возврат.'),
    ('Уход', 'Не перегружайте катушку, храните устройство в кейсе. Если нить запуталась внутри — напишите в поддержку, '
             'не разбирайте корпус сами.'),
]


# ─── страницы ───────────────────────────────────────────────────────────────

def page_products():
    cards = []
    for slug, p in PRODUCTS.items():
        sw = ''.join(f'<span style="--c:{c}" title="{n}"></span>' for c, n, *_ in p['colors'])
        rows = '\n            '.join(f'<div><dt>{k}</dt><dd>{v}</dd></div>' for k, v in p['specs'][:3])
        cards.append(f'''<article class="card">
        <div class="card-media"><img src="{p['img']}" data-cms-image="products.{slug}.main" alt="ZipString {p['name']}" loading="lazy" width="1298" height="900"></div>
        <div class="card-body">
          <span class="pill pill-light">{p['status']}</span>
          <h2 class="card-name">{p['name']}</h2>
          <p class="card-hook">{p['tagline']}</p>
          <dl class="specs">
            {rows}
          </dl>
          <div class="swatches">{sw}</div>
          <div class="card-price">{p['price']}</div>
          <a href="/{slug}/" class="btn btn-blue">Подробнее</a>
        </div>
      </article>''')
    compare = '''<section class="sec is-soft">
  <div class="wrap">
    <span class="eyebrow">Сравнение</span>
    <h2 class="h2" data-reveal>Чем модели отличаются</h2>
    <div class="table-scroll" data-reveal>
      <table class="cmp">
        <thead><tr><th>Что сравниваем</th><th>Original</th><th>Aracna</th></tr></thead>
        <tbody>
          <tr><td>Цена</td><td>Появится позже</td><td>Появится позже</td></tr>
          <tr><td>Возврат нити</td><td>нет</td><td>есть, отдельной кнопкой</td></tr>
          <tr><td>Нитей в комплекте</td><td>3</td><td>5</td></tr>
          <tr><td>Заряда хватает</td><td>3–4 часа</td><td>около часа</td></tr>
          <tr><td>Полная зарядка</td><td>1,5–2 часа</td><td>45 минут</td></tr>
          <tr><td>Цвета</td><td>красный, синий</td><td>голубой</td></tr>
          <tr><td>Кому</td><td>первое устройство, долгая игра</td><td>тем, кто хочет трюки с возвратом и двумя руками</td></tr>
        </tbody>
      </table>
    </div>
    <p class="note">Нити обеих моделей взаимозаменяемы, библиотека трюков общая.</p>
  </div>
</section>'''
    body = page_hero('Линейка', 'Две модели', 'Обе запускают ту самую парящую петлю. Разница — в механике нити, '
                     'времени работы и комплекте.', cms_key='products') + f'''
<section class="sec">
  <div class="wrap">
    <div class="cards" data-reveal-group>
      {''.join(cards)}
    </div>
  </div>
</section>
{compare}
{reasons('Почему ZipString', 'Восемь причин выбрать оригинал', REASONS)}
{cta('Выбрал модель?', 'Original и Aracna скоро появятся в продаже. Следи за обновлениями на страницах моделей.',
     [(None, 'Скоро в продаже', 'btn-teal')])}'''
    return render('products/index.html', 'Продукты ZipString — Original и Aracna',
                  'Две модели ZipString: чем отличаются, что в комплекте, сколько стоят.', body, '/products/')


def page_tricks():
    body = page_hero('Библиотека', 'Трюки ZipString',
                     'Смотрите движения в роликах и повторяйте в своём темпе: начните с простого, '
                     'затем попробуйте новые связки.', cms_key='tricks') + f'''
{tricks_grid('Ролики', 'Смотри и повторяй', TRICKS, tone='is-teal', levels=TRICK_LEVELS)}
{reasons('Как учиться', 'Три правила, которые ускоряют', [
    ('Начинай с медленного',
     'Петля держится сама — руке не нужно спешить. Резкое движение сбивает нить с оси.', 'hand'),
    ('Смотри на петлю, а не на руку',
     'Нить повторяет движение с задержкой, поэтому вести её нужно с запасом.', 'tricks'),
    ('Меняй нить',
     'Свежая нить даёт ровный след. Затёртая рвётся и портит рисунок трюка.', 'box'),
], tone='is-soft')}
{cta('Повтори это сам', 'Устройство, три нити и кабель — всё, что нужно для первого трюка.',
     [('/products/', 'Выбрать модель', 'btn-teal'), ('/instructions/', 'Как начать', 'btn-white')])}'''
    return render('tricks/index.html', 'Библиотека трюков ZipString',
                  'Ролики трюков ZipString: от «Лука и стрелы» до «Ускорителя частиц».', body, '/tricks/')


def page_faq():
    secs = []
    for label, items in FAQ:
        qs = '\n      '.join(f'<details class="qa"><summary>{q}</summary><p>{a}</p></details>' for q, a in items)
        secs.append(f'''<section class="sec">
  <div class="wrap">
    <h2 class="h2" data-reveal>{label}</h2>
    <div class="qa-list" data-reveal-group>
      {qs}
    </div>
  </div>
</section>''')
    body = page_hero('Вопросы', 'Что спрашивают чаще всего',
                     'Коротко о безопасности, зарядке, нитях, доставке и гарантии.', cms_key='faq') + '\n'.join(secs) + cta(
        'Не нашли ответ?', 'Напишите в поддержку: поможем разобраться.',
        [('/contact/', 'Связаться', 'btn-teal'), ('/products/', 'К моделям', 'btn-white')])
    return render('faq/index.html', 'Вопросы и ответы — ZipString',
                  'Ответы на вопросы о ZipString: безопасность, заряд, нити, доставка, гарантия.', body, '/faq/',
                  schema_extra=[faq_schema()])


def page_about():
    tl = '\n      '.join(
        f'<li><span class="tl-year">{y}</span><div><h3>{t}</h3><p>{d}</p></div></li>' for y, t, d in TIMELINE)
    body = page_hero('О бренде', 'Учебный проект, который увидел весь мир',
                     'ZipString придумали два студента-инженера. Через год ролики с нитью собирали сотни миллионов '
                     'просмотров, а сегодня бренд представлен в разных странах.', cms_key='about') + f'''
<section class="sec">
  <div class="wrap">
    <span class="eyebrow">Хронология</span>
    <h2 class="h2" data-reveal>Как это было</h2>
    <ol class="timeline" data-reveal-group>
      {tl}
    </ol>
  </div>
</section>
<section class="sec is-soft">
  <div class="wrap">
    <span class="eyebrow">Цифры</span>
    <h2 class="h2" data-reveal>Коротко о бренде</h2>
    <div class="trust-grid" data-reveal-group>
      <div class="stat is-fill"><div class="stat-num">2 млн+</div><div class="stat-txt">устройств продано по миру</div></div>
      <div class="stat"><div class="stat-num">1 млрд</div><div class="stat-txt">просмотров роликов с ZipString</div></div>
      <div class="stat"><div class="stat-num">2</div><div class="stat-txt">модели представлены в России</div></div>
      <div class="stat"><div class="stat-num">1 год</div><div class="stat-txt">гарантия официального дистрибьютора</div></div>
    </div>
    <p class="press-label">О ZipString рассказывали:</p>
    <div class="press">
      <span class="pill pill-light">Shark Tank</span>
      <span class="pill pill-light">Good Morning America</span>
      <span class="pill pill-light">Forbes</span>
      <span class="pill pill-light">Good Housekeeping</span>
      <span class="pill pill-light">Toy of the Year · номинант</span>
    </div>
  </div>
</section>
{photo_split('Кто придумал', 'Двое студентов и учебный проект',
    '<p>Остин Хиллам и Стивен Фацио собрали первый ZipString в мастерской Georgia Tech. '
    'Идея была простая: два маленьких мотора разгоняют закольцованную нить, и петля держится в воздухе сама. '
    'Через год ролики с этой нитью собирали сотни миллионов просмотров.</p>',
    'founders-wide', 'Остин Хиллам и Стивен Фацио с устройствами ZipString', tone='is-soft')}
{gallery('Как это выглядело', 'Первые прототипы', [
    ('prototype-first', 'Первый прототип ZipString — корпус из белого пластика', 'Тот самый прототип из ролика, который разошёлся по TikTok'),
    ('prototype-early', 'Ранний прототип: моторы примотаны к корпусу', 'Моторы и катушки ещё примотаны стяжками'),
    ('prototype-board', 'Плата и два мотора раннего прототипа', 'Плата, два мотора и провода — вся начинка'),
], tone='')}
{press_quotes('Пресса и премии', 'Что о ZipString известно из открытых источников', PRESS, tone='')}
{cta('Попробуй сам', 'Официальный дистрибьютор в России: сертификат ТР ТС 008/2011, гарантия год.',
     [('/products/', 'Выбрать модель', 'btn-teal'), ('/tricks/', 'Смотреть трюки', 'btn-white')])}'''
    return render('about/index.html', 'О бренде ZipString — история',
                  'История ZipString: от студенческого прототипа до миллионов проданных устройств.', body, '/about/')


def page_contact():
    body = page_hero('Контакты', 'Связаться с нами',
                     'Поможем найти действующую карточку товара, ответим на вопросы о гарантии и оптовых поставках.', cms_key='contact') + '''
<section class="sec">
  <div class="wrap">
    <div class="contact-grid" data-reveal-group>
      <a class="contact-card" href="tel:88007072564"><span class="eyebrow">Телефон</span><b>8 (800) 707-25-64</b><i>Служба поддержки</i></a>
      <a class="contact-card" href="mailto:service@babyoptgroup.ru"><span class="eyebrow">Почта</span><b>service@babyoptgroup.ru</b><i>Поддержка, гарантия, возвраты</i></a>
      <a class="contact-card" href="https://vk.com/zipstring" target="_blank" rel="noopener noreferrer"><span class="eyebrow">ВКонтакте</span><b>ZipString</b><i>Новости бренда и трюки</i></a>
      <a class="contact-card" href="https://babyoptgroup.ru/newclient" target="_blank" rel="noopener noreferrer"><span class="eyebrow">Оптовым партнёрам</span><b>BabyOptGroup</b><i>Регистрация нового оптового клиента</i></a>
    </div>
  </div>
</section>
<section class="sec is-soft">
  <div class="wrap two-col">
    <div data-reveal>
      <span class="eyebrow">Кто продаёт</span>
      <h2 class="h2">Реквизиты</h2>
      <div class="prose">
        <p>ООО «Бэйби Опт Груп» — официальный дистрибьютор ZipString в России.</p>
        <p>ИНН 7801623948, КПП 780101001.<br>199397, Санкт-Петербург, ул. Нахимова, д. 5, корп. 1, лит. А, пом. 128.</p>
        <p>Изготовитель: ZipString LLC, Alpharetta, штат Джорджия, США.</p>
      </div>
    </div>
    <div data-reveal>
      <span class="eyebrow">Документы</span>
      <h2 class="h2">Что подтверждаем</h2>
      <ul class="kit">
        <li>Сертификат соответствия ТР ТС 008/2011 «О безопасности игрушек»</li>
        <li>Гарантия производителя 1 год на устройство</li>
      </ul>
    </div>
  </div>
</section>''' + cta('Остались вопросы по товару?', 'Сначала загляните в раздел вопросов — там собраны частые случаи.',
                    [('/faq/', 'Вопросы и ответы', 'btn-teal'), ('/products/', 'К моделям', 'btn-white')])
    return render('contact/index.html', 'Контакты — ZipString Россия',
                  'Телефон, почта и реквизиты официального дистрибьютора ZipString в России.', body, '')


def page_instructions(slug, model, lead, items, video, poster, tip):
    tabs = '<nav class="instruction-tabs" aria-label="Выберите модель">' + ''.join(
        f'<a href="/{path}/" {"aria-current=page" if path == slug else ""}>{name}</a>'
        for path, name in [('instructions', 'Original'), ('instructions-aracna', 'Aracna')]) + '</nav>'
    body = page_hero('Инструкция', f'Как начать с {model}', lead, tabs, cms_key=slug) + f'''
<section class="sec">
  <div class="wrap">
    <div class="how-media" data-reveal>
      <video src="{video}" poster="{poster}" controls playsinline preload="none"></video>
    </div>
  </div>
</section>
{steps('Шаг за шагом', 'Шесть минут до первого трюка', items)}
<section class="sec is-soft">
  <div class="wrap">
    <span class="eyebrow">Если что-то пошло не так</span>
    <h2 class="h2" data-reveal>Частые заминки</h2>
    <div class="qa-list" data-reveal-group>
      {tip}
    </div>
  </div>
</section>
{cta('Дальше — трюки', 'Когда первый запуск получается уверенно, открывайте библиотеку и собирайте связки.',
     [('/tricks/', 'Библиотека трюков', 'btn-teal'), ('/faq/', 'Вопросы и ответы', 'btn-white')])}'''
    return render(f'{slug}/index.html', f'Инструкция ZipString {model}',
                  lead[:150], body, '/instructions/', schema_extra=[howto_schema(model, items)])


TIPS_ORIGINAL = '''<details class="qa"><summary>Нить не взлетает</summary><p>Проверьте заряд и то, как вставлена петля: она должна сидеть в слоте до упора и свободно свисать. Поднимайте руку плавно — резкий рывок сбивает петлю.</p></details>
      <details class="qa"><summary>Устройство само выключается</summary><p>Сработала защита: нить за что-то зацепилась или намотала ворс. Выключите, освободите нить, очистите колёса щёточкой.</p></details>
      <details class="qa"><summary>След стал рваный</summary><p>Нить износилась. Поставьте новую из комплекта — рисунок трюка сразу станет ровным.</p></details>'''

TIPS_ARACNA = '''<details class="qa"><summary>Нить не возвращается</summary><p>Держите устройство «дулом» вперёд и нажимайте возврат, пока нить ещё вращается. Если остановилась — запустите заново и повторите.</p></details>
      <details class="qa"><summary>Катушка щёлкает</summary><p>Нить встала не по маркировке. Выключите устройство, выньте петлю и вставьте заново до щелчка.</p></details>
      <details class="qa"><summary>Нить запуталась внутри</summary><p>Не разбирайте корпус — напишите в поддержку, разберут по гарантии.</p></details>'''


def legal(slug, title, lead, blocks):
    inner = []
    for tag, text in blocks:
        if tag == 'h2':
            inner.append(f'<h2 class="h3">{text}</h2>')
        elif tag == 'li':
            inner.append(f'<li>{text}</li>')
        else:
            inner.append(f'<p>{text}</p>')
    # списки собираем в ul, чтобы не висели голыми li
    txt = '\n      '.join(inner)
    txt = re.sub(r'((?:<li>.*?</li>\s*)+)', lambda m: '<ul class="kit">' + m.group(1) + '</ul>', txt, flags=re.S)
    body = page_hero('Документы', title, lead) + f'''
<section class="sec">
  <div class="wrap">
    <div class="prose prose-legal" data-reveal>
      {txt}
    </div>
  </div>
</section>'''
    return render(f'{slug}/index.html', f'{title} — ZipString', lead, body, '')


def page_quiz():
    body = f'''<section class="page-hero quiz-hero">
  <div class="wrap">
    <span class="eyebrow">5 вопросов · 1 минута</span>
    <h1 class="h1">Твой ZIP-стиль и фирменный трюк</h1>
    <p class="lead">Ответь на пять вопросов — покажем стиль запуска и трюк, с которого стоит начать.</p>
  </div>
</section>

<section class="sec" id="quiz">
  <div class="wrap">
    <div class="quiz-screen is-active" id="quizIntro">
      <div class="quiz-card">
        <h2 class="h2">Готов?</h2>
        <p>Результат зависит от того, как ты берёшься за новое устройство. Отвечай честно — так интереснее.</p>
        <button class="btn btn-blue" type="button" id="quizStart">Начать тест</button>
        <noscript><p class="note">Для теста нужен JavaScript. А пока — <a href="/tricks/">библиотека трюков</a>.</p></noscript>
      </div>
    </div>

    <div class="quiz-screen" id="quizForm">
      <div class="quiz-card">
        <div class="quiz-top">
          <span class="quiz-step" id="quizStep">1 / 5</span>
          <button class="quiz-back" type="button" id="quizBack" hidden>Назад</button>
        </div>
        <div class="quiz-progress"><i id="quizBar"></i></div>
        <h2 class="h2 quiz-question" id="quizQuestion"></h2>
        <div class="quiz-options" id="quizOptions"></div>
      </div>
    </div>

    <div class="quiz-screen" id="quizResult">
      <div class="quiz-card quiz-card-result">
        <div>
          <span class="eyebrow">Твой стиль</span>
          <h2 class="h2" id="quizType"></h2>
          <p class="quiz-trick">Фирменный трюк: <b id="quizTrick"></b></p>
          <p class="quiz-note" id="quizNote"></p>
          <div class="product-btns">
            <button class="btn btn-outline" type="button" id="quizAgain">Пройти заново</button>
            <a class="btn btn-blue" href="/tricks/">Все трюки</a>
          </div>
        </div>
        <div class="quiz-media">
          <video id="quizVideo" muted loop playsinline preload="none"></video>
        </div>
      </div>
    </div>
  </div>
</section>

{cta('Запусти свою нить', 'Выбери модель, посмотри инструкцию и попробуй трюк из теста.',
     [('/products/', 'Выбрать модель', 'btn-teal'), ('/instructions/', 'Как начать', 'btn-white')])}'''
    out = render('quiz/index.html', 'Тест: твой ZIP-стиль и фирменный трюк',
                 'Пять вопросов — и мы покажем стиль запуска и трюк, с которого стоит начать.', body, '')
    # тест живёт на общем скрипте сайта
    with open(out, encoding='utf-8') as source:
        s = source.read().replace('<script src="/v2/page.js',
            '<script src="/js/quiz.js?v=20261014" defer></script>\n<script src="/v2/page.js')
    with open(out, 'w', encoding='utf-8') as target:
        target.write(s)
    return out


def annotate_auto_text_slots(html, page_key):
    from html.parser import HTMLParser

    allowed = {'h1', 'h2', 'h3', 'h4', 'p', 'li', 'figcaption', 'summary'}
    skip = {'script', 'style', 'svg', 'path', 'title', 'meta', 'option'}

    class Annotator(HTMLParser):
        def __init__(self):
            super().__init__(convert_charrefs=False)
            self.out = []
            self.stack = []
            self.root_counts = {}

        def _add_text(self, value):
            for node in self.stack:
                node['text'].append(value)

        def _path(self, tag, attrs):
            parent = self.stack[-1] if self.stack else None
            counts = parent['children'] if parent else self.root_counts
            index = counts.get(tag, 0)
            counts[tag] = index + 1
            attr_map = dict(attrs)
            identity = attr_map.get('id') or next(iter(attr_map.get('class', '').split()), '')
            return f"{parent['path'] if parent else ''}/{tag}:{identity or '-'}:{index}"

        def handle_starttag(self, tag, attrs):
            raw = self.get_starttag_text() or f'<{tag}>'
            self.out.append(raw)
            self.stack.append({'tag': tag.lower(), 'attrs': attrs, 'raw_index': len(self.out) - 1,
                               'path': self._path(tag.lower(), attrs), 'children': {}, 'text': [],
                               'explicit': any(k.lower() == 'data-cms-text' for k, _ in attrs),
                               'child_cms': False})

        def handle_startendtag(self, tag, attrs):
            self.out.append(self.get_starttag_text() or f'<{tag}/>' )

        def handle_endtag(self, tag):
            if not self.stack:
                self.out.append(f'</{tag}>')
                return
            node = self.stack.pop()
            plain = re.sub(r'\s+', ' ', ''.join(node['text'])).strip()
            words = re.findall(r'[\wА-Яа-яЁё]+', plain)
            attr_text = ' '.join(f'{k}={v}' for k, v in node['attrs'])
            is_cta = node['tag'] == 'a' and re.search(r'\b(?:btn|cta)\b', attr_text)
            can_annotate = (node['tag'] in allowed or is_cta) and node['tag'] not in skip
            if (can_annotate and not node['explicit'] and not node['child_cms'] and len(plain) >= 2 and words and
                    not (len(words) == 1 and node['tag'] not in {'h1', 'h2', 'h3', 'h4', 'figcaption', 'summary'})):
                digest = hashlib.sha1(f'{page_key}|{node["path"]}'.encode()).hexdigest()[:10]
                raw = self.out[node['raw_index']]
                insertion = f' data-cms-text="{page_key}.auto-{digest}"'
                self.out[node['raw_index']] = raw[:-2] + insertion + '/>' if raw.endswith('/>') else raw[:-1] + insertion + '>'
                if self.stack:
                    self.stack[-1]['child_cms'] = True
            elif node['explicit'] or node['child_cms']:
                if self.stack:
                    self.stack[-1]['child_cms'] = True
            self.out.append(f'</{tag}>')

        def handle_data(self, data):
            self.out.append(data)
            self._add_text(data)

        def handle_entityref(self, name):
            raw = f'&{name};'
            self.out.append(raw)
            self._add_text(raw)

        def handle_charref(self, name):
            raw = f'&#{name};'
            self.out.append(raw)
            self._add_text(raw)

        def handle_comment(self, data): self.out.append(f'<!--{data}-->')
        def handle_decl(self, decl): self.out.append(f'<!{decl}>')
        def unknown_decl(self, data): self.out.append(f'<![{data}]>')

    parser = Annotator()
    parser.feed(html)
    parser.close()
    return ''.join(parser.out)


def main():
    with open(os.path.join(V2_DIR, 'index.html'), encoding='utf-8') as source:
        home = source.read()
    marker = '<!-- Трюки подставляются при сборке из assets/video/tricks/ -->'
    assert home.count(marker) == 1
    home = home.replace(marker, trick_cards([(slug, TRICK_NAMES[slug]) for slug in FEATURED_TRICKS]))
    preview_meta = '<meta name="robots" content="noindex">\n<meta http-equiv="refresh" content="0; url=/">'
    assert home.count(preview_meta) == 1
    home = home.replace(preview_meta,
                        '<link rel="canonical" href="https://zipstring.ru/">', 1)
    home = re.sub(r'style\.css\?v=\d+', f'style.css?v={CSS_V}', home)
    home = re.sub(r'page\.js\?v=\d+', f'page.js?v={PAGE_V}', home)
    home = home.replace('  <link rel="stylesheet" href="/switch.css?v=1">\n', '')
    home = home.replace('  <script src="/switch.js?v=2" defer></script>\n', '')
    home = home.replace('<meta property="og:description"', '<meta property="og:type" content="website">\n<meta property="og:locale" content="ru_RU">\n<meta name="twitter:title" content="ZipString — трюковая игрушка с летающей нитью">\n<meta name="twitter:description" content="ZipString Original и Aracna — трюковая игрушка с летающей нитью. Узнайте, как она работает, и выберите модель у официального дистрибьютора.">\n<meta name="twitter:image" content="https://zipstring.ru/assets/img/poster/hero-wide.jpg">\n<meta property="og:description"', 1)
    home = home.replace('</head>', '<script type="application/ld+json">' + schema_graph('', 'ZipString — трюковая игрушка с летающей нитью', 'ZipString Original и Aracna — трюковая игрушка с летающей нитью. Узнайте, как она работает, и выберите модель у официального дистрибьютора.') + '</script>\n</head>', 1)
    with open(os.path.join(ROOT_DIR, 'index.html'), 'w', encoding='utf-8') as target:
        target.write(home)

    made = [os.path.join(ROOT_DIR, 'index.html')]
    for slug, p in PRODUCTS.items():
        made.append(product_page(slug, p))
    made += [page_products(), page_tricks(), page_faq(), page_about(), page_contact(), page_quiz()]
    made.append(page_instructions(
        'instructions', 'Original',
        'Зарядить, поставить нить, правильно взять устройство — и первый трюк получится с первой попытки.',
        STEPS_ORIGINAL, '/assets/video/ru-instructions-original.mp4',
        '/assets/img/poster/ru-instructions-original.jpg', TIPS_ORIGINAL))
    made.append(page_instructions(
        'instructions-aracna', 'Aracna',
        'У Aracna своя механика: нить не только вылетает, но и возвращается. Разбираем по шагам.',
        STEPS_ARACNA, '/assets/video/ru-instructions-aracna.mp4',
        '/assets/img/poster/ru-instructions-aracna.jpg', TIPS_ARACNA))

    import json
    for slug, title, lead in [('privacy', 'Политика конфиденциальности', 'Как мы обрабатываем и защищаем персональные данные.'),
                              ('terms', 'Пользовательское соглашение', 'Условия использования сайта ZipString.')]:
        # тексты живут в репозитории: раньше лежали в /tmp и пропадали между запусками
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                               'content', f'{slug}.json'), encoding='utf-8') as source:
            blocks = json.load(source)
        blocks = [b for b in blocks if b[1] not in (title, lead)]
        made.append(legal(slug, title, lead, blocks))

    for page in made[1:]:
        legacy_redirect(os.path.basename(os.path.dirname(page)))
    legacy_redirect('checkout', 'products')

    for page in made:
        page_key = 'home' if page == os.path.join(ROOT_DIR, 'index.html') else os.path.basename(os.path.dirname(page))
        with open(page, encoding='utf-8') as source:
            html = source.read()
        with open(page, 'w', encoding='utf-8') as target:
            target.write(annotate_auto_text_slots(html, page_key))

    urls = ['https://zipstring.ru' + ('/' if m == os.path.join(ROOT_DIR, 'index.html')
                                      else '/' + os.path.relpath(os.path.dirname(m), ROOT_DIR) + '/')
            for m in made]
    urls.append('https://zipstring.ru/b2b/')
    sitemap = ('<?xml version="1.0" encoding="UTF-8"?>\n'
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
               ''.join(f'  <url><loc>{url}</loc></url>\n' for url in urls) + '</urlset>\n')
    with open(os.path.join(ROOT_DIR, 'sitemap.xml'), 'w', encoding='utf-8') as target:
        target.write(sitemap)
    for m in made:
        print('собрано', m)


if __name__ == '__main__':
    main()

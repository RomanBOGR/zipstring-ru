#!/usr/bin/env python3
"""Сборка внутренних страниц версии по брендбуку.

Главная (index.html) написана руками, остальные страницы собираются здесь:
шапка, футер и служебные скрипты одни на всех, иначе они разъезжаются после
первой же правки. Запуск: python3 build.py
"""
import os, re, html, json

CSS_V, THREAD_V, MOTION_V, PAGE_V = 63, 18, 6, 7
PHOTO_V = 3
# размеры кадров — из файлов, чтобы в разметке не врали width/height
_PH = json.load(
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content', 'photo-sizes.json')))
PHOTO_AR = {k: f'{v[0]}/{v[1]}' for k, v in _PH.items()}
PHOTO_DIM = {k: f'width="{v[0]}" height="{v[1]}"' for k, v in json.load(
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'content', 'photo-sizes.json'))).items()}

NAV = [('/v2/products/', 'Продукты'), ('/v2/tricks/', 'Трюки'),
       ('/v2/instructions/', 'Инструкции'), ('/v2/faq/', 'Вопросы'),
       ('/v2/about/', 'О бренде')]

SHELL = '''<!DOCTYPE html>
<html lang="ru">
<head>
<script>document.documentElement.classList.add('js')</script>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="robots" content="noindex">
<link rel="preload" as="font" type="font/woff2" href="/v2/fonts/GolosText-Black.woff2?v=2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="/v2/fonts/Exo2-Regular.woff2?v=2" crossorigin>
<link rel="stylesheet" href="/v2/style.css?v={css}">
<link rel="stylesheet" href="/switch.css?v=1">
</head>
<body>

<div class="topbar">Официальный дистрибьютор ZipString в России<span class="topbar-more"> <i>•</i> ТР ТС 008/2011 <i>•</i> Гарантия 1 год</span></div>

<header>
  <div class="wrap header-in">
    <a href="/v2/" class="logo"><img src="/v2/assets/logo-blue.svg" alt="ZipString" width="528" height="188"></a>
    <nav id="nav">{nav}</nav>
    <a href="/v2/products/" class="btn btn-teal hdr-buy">Купить</a>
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
          <li><a href="/v2/original/">Original</a></li>
          <li><a href="/v2/aracna/">Aracna</a></li>
          <li><a href="/v2/products/">Сравнить модели</a></li>
          <li><a href="/v2/checkout/">Оформить заказ</a></li>
        </ul>
      </div>
      <div>
        <h5>Узнать</h5>
        <ul>
          <li><a href="/v2/tricks/">Библиотека трюков</a></li>
          <li><a href="/v2/instructions/">Инструкция Original</a></li>
          <li><a href="/v2/instructions-aracna/">Инструкция Aracna</a></li>
          <li><a href="/v2/quiz/">Тест на ZIP-стиль</a></li>
          <li><a href="/v2/about/">О бренде</a></li>
        </ul>
      </div>
      <div>
        <h5>Поддержка</h5>
        <ul>
          <li><a href="/v2/faq/">Вопросы и ответы</a></li>
          <li><a href="/v2/contact/">Контакты</a></li>
          <li><a href="/v2/terms/">Условия</a></li>
          <li><a href="/v2/privacy/">Конфиденциальность</a></li>
        </ul>
      </div>
    </div>
    <div class="foot-legal">
      <p>ООО «Бэйби Опт Груп», ИНН 7801623948, КПП 780101001. 199397, Санкт-Петербург, ул. Нахимова, д. 5, корп. 1, лит. А, пом. 128.</p>
      <p>Поддержка: <a href="tel:88007072564">8 (800) 707-25-64</a> · <a href="mailto:service@babyoptgroup.ru">service@babyoptgroup.ru</a>. Изготовитель: ZipString LLC, Alpharetta GA, США.</p>
    </div>
    <div class="foot-bottom">
      <span>© 2026 ZipString. Официальный дистрибьютор в России.</span>
      <span>Версия сайта в фирменном стиле бренда</span>
    </div>
  </div>
</footer>

<script src="/v2/page.js?v={page}" defer></script>
<script src="/v2/motion.js?v={motion}" defer></script>
<script src="/switch.js?v=2" defer></script>
</body>
</html>
'''


# ─── блоки ──────────────────────────────────────────────────────────────────

def page_hero(label, title, lead, extra=''):
    return f'''<section class="page-hero">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h1 class="h1">{title}</h1>
    <p class="lead">{lead}</p>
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


def tricks_grid(label, title, items, tone='is-teal', more=None):
    cards = '\n      '.join(
        f'''<a class="trick" href="/assets/video/{slug}.mp4" data-lightbox="{name}"
        style="background-image:url(/assets/img/poster/{slug}.jpg)">
        <video muted loop playsinline preload="none" poster="/assets/img/poster/{slug}.jpg" data-src="/assets/video/{slug}.mp4"></video>
        <span>{name}</span><i class="trick-go">Смотреть</i></a>''' for slug, name in items)
    head = f'<a href="{more[0]}" class="btn btn-white">{more[1]}</a>' if more else ''
    return f'''<section class="sec {tone}">
  <div class="wrap">
    <div class="sec-head" data-reveal>
      <div><span class="eyebrow">{label}</span><h2 class="h2">{title}</h2></div>
      {head}
    </div>
    <div class="tricks-grid" data-reveal-group>
      {cards}
    </div>
  </div>
</section>'''


def cta(title, text, buttons):
    btns = '\n      '.join(f'<a href="{u}" class="btn {c}">{t}</a>' for u, t, c in buttons)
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
        f'<img src="/v2/assets/photo/{pic}.webp?v={PHOTO_V}" alt="{alt}" loading="lazy" {PHOTO_DIM[pic]}>'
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


def contact_form():
    return '''<section class="sec" id="form">
  <div class="wrap narrow">
    <span class="eyebrow">Написать нам</span>
    <h2 class="h2" data-reveal>Форма обратной связи</h2>
    <form class="form" id="contactForm" data-reveal novalidate>
      <label>Имя<input type="text" name="name" required autocomplete="name"></label>
      <label>Почта<input type="email" name="email" required autocomplete="email"></label>
      <label>Тема
        <select name="subject">
          <option>Вопрос о товаре</option>
          <option>Оптовые закупки</option>
          <option>Возврат или гарантия</option>
          <option>Другое</option>
        </select>
      </label>
      <label>Сообщение<textarea name="message" rows="5" required></textarea></label>
      <button type="submit" class="btn btn-blue">Отправить</button>
      <p class="form-ok" hidden>Сообщение отправлено. Ответим в течение суток.</p>
      <p class="form-err" hidden>Не удалось отправить. Напишите напрямую: <a href="mailto:info@zipstring.ru">info@zipstring.ru</a></p>
    </form>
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
      <img src="/v2/assets/photo/{pic}.webp?v={PHOTO_V}" alt="{alt}" loading="lazy" {PHOTO_DIM[pic]}>
    </figure>
  </div>
</section>'''


def gallery(label, title, items, tone='is-soft'):
    cells = '\n      '.join(
        f'<figure><img src="/v2/assets/photo/{pic}.webp?v={PHOTO_V}" alt="{alt}" loading="lazy" '
        f'{PHOTO_DIM[pic]} style="aspect-ratio:{PHOTO_AR[pic]}">'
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
    return f'''<section class="sec">
  <div class="wrap">
    <span class="eyebrow">{label}</span>
    <h2 class="h2" data-reveal>{title}</h2>
    <div class="how-media" data-reveal>
      <video src="{video}" poster="{poster}" controls playsinline preload="none"></video>
    </div>
    {f'<p class="note">{note}</p>' if note else ''}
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


def render(path, title, desc, body, active=''):
    nav = '\n      '.join(
        f'<a href="{u}"{" aria-current=\"true\"" if u == active else ""}>{t}</a>' for u, t in NAV)
    out = SHELL.format(title=html.escape(title), desc=html.escape(desc), nav=nav, body=body,
                       css=CSS_V, motion=MOTION_V, page=PAGE_V)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'w').write(out)
    return path


# ─── данные ─────────────────────────────────────────────────────────────────

TRICKS = [
    ('trick-01', 'Лучник'), ('trick-02', 'Скрипка'), ('trick-03', 'Вихрь'),
    ('trick-04', 'Брызги'), ('trick-05', 'Штопор'), ('trick-06', 'Подъёмник'),
    ('trick-07', 'Гимнастика'), ('trick-08', 'Портал'),
    ('trick-09', 'Ускоритель частиц'), ('trick-10', 'Балерина'),
]

PRODUCTS = {
    'original': dict(
        name='Original', price='от 1 795 ₽', status='В продаже',
        tagline='Классика, с которой началась революция',
        lead='Два синхронных мотора разгоняют закольцованную нить, и петля парит в воздухе, '
             'повторяя движение руки. Та самая модель, с которой ZipString увидел весь мир.',
        img='/v2/assets/product-original.webp?v=3',
        colors=[('#E71E25', 'Rockit Red', '/v2/assets/product-original.webp?v=3'),
                ('#1E62AE', 'Bodacious Blue', '/v2/assets/product-original-blue.webp?v=3')],
        specs=[('Заряда хватает', '3–4 часа игры'), ('Полная зарядка', '1,5–2 часа, USB-C'),
               ('В комплекте', '3 нити разной длины, кабель, инструкция'), ('Цвета', 'красный и синий'),
               ('Возраст', 'с 4 лет, младше 8 — под присмотром'), ('Сертификация', 'ТР ТС 008/2011, ASTM, EN71'),
               ('Защита', 'датчик нагрузки останавливает моторы'), ('Питание', 'встроенный аккумулятор, без батареек'),
               ('Гарантия', '1 год от производственного брака'), ('Трюков в библиотеке', 'больше сотни')],
        how=('Как это работает', 'Почему нить держится в воздухе', [
            ('Два мотора разгоняют петлю',
             'Внутри корпуса пара роликов с электроприводом. Они раскручивают замкнутую нить до скорости, '
             'на которой она перестаёт провисать.'),
            ('Воздух держит нить',
             'Сопротивление воздуха создаёт подъёмную силу — та же физика, что поднимает самолёт. '
             'Поэтому петля всегда встаёт вертикально, а не заваливается.'),
            ('Рука задаёт рисунок',
             'Нить повторяет движение кисти с задержкой. Отсюда трюки: ведёте руку — петля рисует фигуру в воздухе.'),
        ]),
        kit=['Устройство ZipString Original', '3 сменные нити разной длины (подходят и к Aracna)',
             'Кабель USB-C для зарядки', 'Инструкция на русском', 'QR-код на библиотеку трюков'],
        tricks=[('trick-01', 'Лучник'), ('trick-03', 'Вихрь'), ('trick-04', 'Брызги'), ('trick-08', 'Портал')],
        gallery=[('hand-red', 'ZipString Original красного цвета в руке', 'Rockit Red'),
                 ('hand-blue', 'ZipString Original синего цвета в руке', 'Bodacious Blue')],
        video=('/assets/video/ru-about-original.mp4', '/assets/img/poster/ru-about-original.jpg',
               'Полминуты про то, как устроен Original и что он умеет.'),
        qa=[('Чем Original отличается от Aracna?',
             'Original — базовая механика: нить запускается и крутится, пока нажата кнопка. '
             'У Aracna есть возврат нити и в комплекте больше нитей, но заряда хватает примерно на час.'),
            ('Нить порвалась — что делать?',
             'Поставить новую из комплекта, это занимает меньше минуты. Нити Original и Aracna взаимозаменяемы.'),
            ('Сколько трюков реально освоить?',
             'Первый получается за пару минут. В библиотеке больше сотни роликов — от «Вихря» до «Ускорителя частиц».'),
            ('Нить не поранит?',
             'Нет. Летящую нить можно трогать руками прямо во время работы. Если она за что-то зацепится, '
             'датчик нагрузки остановит моторы сам.'),
            ('Долго ли держит заряд?',
             '3–4 часа активной игры, полная зарядка занимает 1,5–2 часа по USB-C. Батареек не нужно.'),
            ('Можно ли играть на улице?',
             'Да, но избегайте ветра и влаги: ветер сбивает петлю с оси, а вода вредит механизму. '
             'Не давайте нити мести землю — так в ролики попадает грязь.'),
            ('Чем Original лучше копий с маркетплейса?',
             'Фирменная нить с патентованным швом не путается, два синхронных мотора работают тихо, '
             'есть сертификат ТР ТС 008/2011 и гарантия. Подробное сравнение — на странице «Продукты».')],
    ),
    'aracna': dict(
        name='Aracna', price='от 2 495 ₽', status='В продаже',
        tagline='Первый в мире нитевой вебшутер',
        lead='Единственная модель с возвратом нити: нажал — нить вылетела вперёд, нажал ещё раз — '
             'втянулась обратно. Механизм двойной катушки, которого нет больше ни у кого.',
        img='/v2/assets/product-aracna.webp?v=3',
        colors=[('#4CC4F2', 'Aesthetic Aqua', '/v2/assets/product-aracna.webp?v=3')],
        specs=[('Особенность', 'запуск и автонамотка нити'), ('Заряда хватает', 'около часа игры'),
               ('Полная зарядка', '45 минут, USB-C'),
               ('В комплекте', '5 нитей: 3 неоновые и 2 светящиеся'),
               ('Длины нитей', '76, 168 и 229 см'),
               ('Возраст', 'с 4 лет, младше 8 — под присмотром'), ('Сертификация', 'ТР ТС 008/2011, ASTM, EN71')],
        kit=['Устройство ZipString Aracna с манжетой на запястье', '5 сменных нитей: 3 неоновые и 2 светящиеся в темноте',
             'Нить 168 см уже заправлена в устройство', 'Кабель USB-C для зарядки',
             'Инструкция на русском', 'QR-код на библиотеку трюков'],
        tricks=[('trick-07', 'Гимнастика'), ('trick-09', 'Ускоритель частиц'), ('trick-05', 'Штопор'), ('trick-10', 'Балерина')],
        video=('/assets/video/ru-about-aracna.mp4', '/assets/img/poster/ru-about-aracna.jpg',
               'Запуск паутины, возврат нити одним нажатием и свечение в темноте.'),
        gallery=[('pkg-aracna', 'Упаковка ZipString Aracna', 'Упаковка Aracna: пять нитей и все характеристики на русском'),
                 ('night-loop', 'Светящаяся нить ZipString в темноте', 'Две нити из пяти светятся в темноте')],
        how=('Как это работает', 'Технология двойной катушки', [
            ('Нажми и запусти', 'Первое нажатие выбрасывает нить вперёд — в воздухе она разворачивается в петлю.'),
            ('Верни обратно', 'Второе нажатие включает вторую катушку, и нить втягивается в корпус, не останавливая вращения.'),
            ('Работай двумя руками', 'Устройство симметрично, поэтому второй Aracna берётся в другую руку — отсюда парные трюки.'),
        ]),
        qa=[('Какие нити светятся в темноте?',
             'Две из пяти: короткая 79 см и средняя 168 см. Их достаточно подержать на свету, и в темноте '
             'петля светится сама — отдельной подсветки в устройстве нет.'),
            ('Зачем нужен возврат нити?',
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
     'Больше сотни трюков тренируют мелкую моторику и глазомер — руки заняты, экран не нужен.', 'hand'),
    ('Для всей семьи',
     'С 4 лет, но обычно с 5 ребёнку проще управлять нитью. Младше 8 — под присмотром взрослых. '
     'Верхней границы нет: взрослые втягиваются не меньше детей.', 'family'),
    ('Без батареек',
     'Аккумулятор и зарядка по USB-C. Не нужно докупать элементы питания и думать, куда их деть.', 'usb'),
    ('Сертифицировано',
     'ТР ТС 008/2011 «О безопасности игрушек», ASTM F963 и EN 71. Нить не режет и не обжигает.', 'shield'),
    ('Два цвета и упаковка Try Me',
     'Original — красный и синий, попробовать можно прямо в магазине, не вскрывая коробку.', 'box'),
    ('Библиотека трюков',
     'Больше сотни роликов с разбором по уровням, от первого запуска до «Ускорителя частиц».', 'tricks'),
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
    ('Получается сразу',
     'Первый трюк выходит с первой попытки. Учиться неделями, чтобы увидеть эффект, не нужно.'),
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
    swatches = ''.join(
        f'<button type="button" style="--c:{c}" aria-pressed="{"true" if i == 0 else "false"}" '
        f'aria-label="{n}" data-img="{img}" data-name="{n}"></button>'
        for i, (c, n, img) in enumerate(p['colors']))
    specs = '\n        '.join(f'<div><dt>{k}</dt><dd>{v}</dd></div>' for k, v in p['specs'])
    kit = '\n        '.join(f'<li>{i}</li>' for i in p['kit'])
    body = f'''<section class="product">
  <div class="wrap product-in">
    <div class="product-media" data-swatch-target>
      <img src="{p['img']}" alt="ZipString {p['name']}" width="1298" height="900">
    </div>
    <div class="product-info">
      <span class="pill pill-light">{p['status']}</span>
      <h1 class="h1">{p['name']}</h1>
      <p class="product-tagline">{p['tagline']}</p>
      <p class="lead">{p['lead']}</p>
      <div class="product-price">{p['price']}</div>
      <div class="swatches" data-swatches>{swatches}<span class="swatch-name">{p['colors'][0][1]}</span></div>
      <div class="product-btns">
        <a href="/v2/checkout/?model={slug}" class="btn btn-blue">Оформить заказ</a>
        <a href="/v2/tricks/" class="btn btn-outline">Смотреть трюки</a>
      </div>
      <p class="product-note">Отгрузка с российского склада · гарантия 1 год · сертификат ТР ТС 008/2011</p>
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

{tricks_grid('Трюки', 'Начни с этих', p['tricks'], more=('/v2/tricks/', 'Вся библиотека'))}

{product_video('В движении', 'Как это выглядит вживую', *p['video']) if p.get('video') else ''}
{gallery('Как выглядит', 'Устройство в руке', p['gallery'], tone='is-soft') if p.get('gallery') else ''}
{steps(*p['how'], tone='is-soft') if p.get('how') else ''}
{qa_block('Вопросы', 'О модели ' + p['name'], p['qa'])}

{cta('Запусти свою нить', p['name'] + ' — ' + p['price'] + '. Отгрузка с российского склада, гарантия год.',
     [('/v2/checkout/?model=' + slug, 'Оформить заказ', 'btn-teal'), ('/v2/products/', 'Сравнить модели', 'btn-white')])}'''
    return render(f'{slug}/index.html', f'ZipString {p["name"]} — {p["tagline"]}',
                  p['lead'][:150], body, '/v2/products/')


# Формулировки — из официального документа «FAQ ZipString в ред. от 03.09.2026»
FAQ = [
    ('Об устройстве', [
        ('Что такое ZipString?',
         'Трюковая игрушка с летающей нитью и новый для российского рынка формат игры: устройство запускает '
         'замкнутую петлю нити в воздух, а вы управляете ей движением руки.'),
        ('Как это работает?',
         'Внутри два ролика с электроприводом, которые с высокой скоростью вращают замкнутую петлю из '
         'специальной нити. Сопротивление воздуха создаёт подъёмную силу и удерживает нить в полёте.'),
        ('Нить безопасна на ощупь?',
         'Да. Летящую нить можно спокойно трогать руками во время работы устройства — она не режет и не обжигает.'),
        ('Что происходит при запутывании нити?',
         'Встроенный датчик всё время следит за нагрузкой на нить. Если она превышает допустимую, моторы '
         'мгновенно отключаются, а кнопка сбрасывается. Чтобы продолжить, отпустите кнопку и нажмите снова.'),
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
        ('Безопасен ли ZipString?',
         'Да, при соблюдении инструкции. Нить можно трогать, при запутывании устройство отключается само. '
         'Не направляйте игрушку в лицо и глаза и не переворачивайте её во время работы.'),
    ]),
    ('Нити и комплект', [
        ('Что входит в комплект?',
         'У Original: устройство, 3 сменные нити разной длины, кабель USB-C и инструкция. У Aracna: устройство, '
         '5 нитей — 3 неоновые и 2 светящиеся в темноте, кабель USB-C и инструкция. На упаковке есть QR-код '
         'со ссылкой на видеоуроки.'),
        ('Нить порвалась — что делать?',
         'Поставить новую из комплекта: замена занимает меньше минуты.'),
        ('Можно ли использовать нити от другой модели?',
         'Да, нити Original и Aracna взаимозаменяемы.'),
        ('Какие нити светятся в темноте?',
         'Две из пяти в комплекте Aracna. Их достаточно подержать на свету, и в темноте петля светится сама — '
         'отдельной подсветки в устройстве нет.'),
        ('Можно ли сделать нить самостоятельно?',
         'Технически да, но непросто: нужно подобрать лёгкую нить подходящего диаметра, слегка распушить '
         'поверхность и почти незаметно соединить концы в замкнутую петлю. Фирменная нить сделана именно так.'),
        ('Как получить доступ к библиотеке трюков?',
         'QR-код есть в каждой упаковке, а вся библиотека открыта на сайте — раздел «Трюки».'),
        ('Сколько трюков можно выполнять?',
         'В библиотеке больше сотни роликов, и это не предел: трюки комбинируются, из них собираются связки '
         'и придумываются свои.'),
    ]),
    ('Покупка, доставка, гарантия', [
        ('Где купить оригинал?',
         'У официального дистрибьютора: отгрузка идёт с российского склада, в комплекте сертификат '
         'ТР ТС 008/2011 и гарантия. Контакты — на странице «Контакты».'),
        ('Существуют ли подделки?',
         'Да, на рынке встречаются копии, хотя разработки бренда защищены патентами. Подделки не проходят '
         'фирменный контроль качества, не отвечают стандартам производства и не покрываются гарантией. '
         'У оригинала голографическая наклейка, QR-код на упаковке и фирменная нить с патентованным швом.'),
        ('Какая гарантия?',
         'Год на устройство от производственного брака. Механические повреждения и попадание воды гарантией '
         'не покрываются.'),
        ('Можно ли вернуть товар?',
         'Товар надлежащего качества можно вернуть в течение 7 дней после получения — статья 26.1 закона '
         'о защите прав потребителей.'),
        ('Как проходит доставка?',
         'Отгрузка с российского склада в Санкт-Петербурге. Способ и стоимость выбираются при оформлении '
         'заказа: пункт выдачи, курьер или почта.'),
        ('Сколько ждать заказ?',
         'По Санкт-Петербургу и Москве обычно 1–3 дня, по остальной России 3–10 дней в зависимости от региона.'),
        ('Есть ли сертификаты безопасности?',
         'Да: сертификат соответствия ТР ТС 008/2011 «О безопасности игрушек», а также американский ASTM F963 '
         'и европейский EN 71. Копии предоставляем по запросу.'),
    ]),
    ('Вопросы на подумать', [
        ('Что будет, если запустить ZipString в вакууме?',
         'Ничего не полетит. Без сопротивления воздуха нить просто упадёт: именно воздух создаёт подъёмную силу.'),
        ('А в невесомости?',
         'Петля будет ориентироваться по положению устройства и сможет вращаться не только вертикально.'),
        ('А если нет ни воздуха, ни гравитации?',
         'Если нить уже набрала рабочую скорость, петля сохранит идеально круглую форму — внешние силы '
         'на неё действовать не будут.'),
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
     'Выходит первый нитевой вебшутер с возвратом нити. Бренд продаётся в 30 странах.'),
    ('2026', 'Признание индустрии и Россия',
     'Модель Luma — в финалистах Toy of the Year, три миллиона проданных устройств, '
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
        sw = ''.join(f'<span style="--c:{c}" title="{n}"></span>' for c, n, _ in p['colors'])
        rows = '\n            '.join(f'<div><dt>{k}</dt><dd>{v}</dd></div>' for k, v in p['specs'][:3])
        cards.append(f'''<article class="card">
        <div class="card-media"><img src="{p['img']}" alt="ZipString {p['name']}" loading="lazy" width="1298" height="900"></div>
        <div class="card-body">
          <span class="pill pill-light">{p['status']}</span>
          <h2 class="card-name">{p['name']}</h2>
          <p class="card-hook">{p['tagline']}</p>
          <dl class="specs">
            {rows}
          </dl>
          <div class="swatches">{sw}</div>
          <div class="card-price">{p['price']}</div>
          <a href="/v2/{slug}/" class="btn btn-blue">Подробнее</a>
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
          <tr><td>Цена</td><td>от 1 795 ₽</td><td>от 2 495 ₽</td></tr>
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
                     'времени работы и комплекте.') + f'''
<section class="sec">
  <div class="wrap">
    <div class="cards" data-reveal-group>
      {''.join(cards)}
    </div>
  </div>
</section>
{compare}
{reasons('Почему ZipString', 'Восемь причин выбрать оригинал', REASONS)}
{rivals('Оригинал и копии', 'Чем ZipString отличается от дешёвых аналогов', 'На маркетплейсах много копий за 300–900 ₽. Разница видна на второй день игры.', RIVALS, 'Копия дешевле в момент покупки. Дороже она обходится потом — когда нить рвётся, а механизм заклинивает.', tone='is-teal')}
{reviews('Отзывы', 'Что пишут покупатели', REVIEWS, 'Отзывы с сайта производителя zipstring.com, перевод наш. Русских отзывов пока нет — появятся, когда наберутся на маркетплейсах.')}
{cta('Выбрал модель?', 'Обе продаются у официального дистрибьютора: сертификат ТР ТС, гарантия год, отгрузка с российского склада.',
     [('/v2/checkout/', 'Оформить заказ', 'btn-teal'), ('/v2/tricks/', 'Смотреть трюки', 'btn-white')])}'''
    return render('products/index.html', 'Продукты ZipString — Original и Aracna',
                  'Две модели ZipString: чем отличаются, что в комплекте, сколько стоят.', body, '/v2/products/')


def page_tricks():
    body = page_hero('Библиотека', 'Больше сотни трюков',
                     'Первый получается за пару минут: достаточно поднять руку. Дальше — «Вихрь», «Портал», '
                     '«Ускоритель частиц» и остальные.') + f'''
{tricks_grid('Ролики', 'Смотри и повторяй', TRICKS, tone='is-teal')}
{reasons('Как учиться', 'Три правила, которые ускоряют', [
    ('Начинай с медленного',
     'Петля держится сама — руке не нужно спешить. Резкое движение сбивает нить с оси.', 'hand'),
    ('Смотри на петлю, а не на руку',
     'Нить повторяет движение с задержкой, поэтому вести её нужно с запасом.', 'tricks'),
    ('Меняй нить',
     'Свежая нить даёт ровный след. Затёртая рвётся и портит рисунок трюка.', 'box'),
], tone='is-soft')}
{cta('Повтори это сам', 'Устройство, три нити и кабель — всё, что нужно для первого трюка.',
     [('/v2/products/', 'Выбрать модель', 'btn-teal'), ('/v2/instructions/', 'Как начать', 'btn-white')])}'''
    return render('tricks/index.html', 'Библиотека трюков ZipString',
                  'Ролики трюков ZipString: от «Лука и стрелы» до «Ускорителя частиц».', body, '/v2/tricks/')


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
                     'Коротко о безопасности, зарядке, нитях, доставке и гарантии.') + '\n'.join(secs) + cta(
        'Не нашли ответ?', 'Напишите нам — отвечаем в течение суток.',
        [('/v2/contact/', 'Связаться', 'btn-teal'), ('/v2/products/', 'К моделям', 'btn-white')])
    return render('faq/index.html', 'Вопросы и ответы — ZipString',
                  'Ответы на вопросы о ZipString: безопасность, заряд, нити, доставка, гарантия.', body, '/v2/faq/')


def page_about():
    tl = '\n      '.join(
        f'<li><span class="tl-year">{y}</span><div><h3>{t}</h3><p>{d}</p></div></li>' for y, t, d in TIMELINE)
    body = page_hero('О бренде', 'Учебный проект, который увидел весь мир',
                     'ZipString придумали два студента-инженера. Через год ролики с нитью собирали сотни миллионов '
                     'просмотров, а сегодня устройство продаётся в тридцати странах.') + f'''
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
      <div class="stat is-fill"><div class="stat-num">3 млн+</div><div class="stat-txt">устройств продано по миру</div></div>
      <div class="stat"><div class="stat-num">1 млрд</div><div class="stat-txt">просмотров роликов с ZipString</div></div>
      <div class="stat"><div class="stat-num">40+</div><div class="stat-txt">стран, где продаётся бренд</div></div>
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
     [('/v2/products/', 'Выбрать модель', 'btn-teal'), ('/v2/tricks/', 'Смотреть трюки', 'btn-white')])}'''
    return render('about/index.html', 'О бренде ZipString — история',
                  'История ZipString: от студенческого прототипа до трёх миллионов проданных устройств.', body, '/v2/about/')


def page_contact():
    body = page_hero('Контакты', 'Связаться с нами',
                     'Отвечаем в течение суток. Пишите по покупке, гарантии, ремонту и оптовым поставкам.') + '''
<section class="sec">
  <div class="wrap">
    <div class="contact-grid" data-reveal-group>
      <a class="contact-card" href="tel:88007072564"><span class="eyebrow">Телефон</span><b>8 (800) 707-25-64</b><i>Бесплатно по России, ежедневно 9:00–21:00 МСК</i></a>
      <a class="contact-card" href="mailto:service@babyoptgroup.ru"><span class="eyebrow">Почта</span><b>service@babyoptgroup.ru</b><i>Поддержка, гарантия, возвраты</i></a>
      <a class="contact-card" href="https://t.me/zipstring_ru"><span class="eyebrow">Telegram</span><b>@zipstring_ru</b><i>Быстрые ответы и новости бренда</i></a>
      <a class="contact-card" href="mailto:info@zipstring.ru"><span class="eyebrow">Общие вопросы</span><b>info@zipstring.ru</b><i>Всё, что не про гарантию и возвраты</i></a>
      <a class="contact-card" href="mailto:service@babyoptgroup.ru?subject=Оптовые%20закупки%20ZipString"><span class="eyebrow">Опт и дилерам</span><b>Оптовые закупки</b><i>Минимальный заказ от 20 единиц — напишем условия</i></a>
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
        <li>Возврат товара надлежащего качества в течение 7 дней (ст. 26.1 ЗоЗПП)</li>
      </ul>
    </div>
  </div>
</section>''' + contact_form() + cta('Остались вопросы по товару?', 'Сначала загляните в раздел вопросов — там собраны частые случаи.',
                    [('/v2/faq/', 'Вопросы и ответы', 'btn-teal'), ('/v2/products/', 'К моделям', 'btn-white')])
    return render('contact/index.html', 'Контакты — ZipString Россия',
                  'Телефон, почта и реквизиты официального дистрибьютора ZipString в России.', body, '')


def page_instructions(slug, model, lead, items, video, poster, tip):
    body = page_hero('Инструкция', f'Как начать с {model}', lead) + f'''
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
     [('/v2/tricks/', 'Библиотека трюков', 'btn-teal'), ('/v2/faq/', 'Вопросы и ответы', 'btn-white')])}'''
    return render(f'{slug}/index.html', f'Инструкция ZipString {model}',
                  lead[:150], body, '/v2/instructions/')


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


def page_checkout():
    body = '''<section class="page-hero co-hero">
  <div class="wrap">
    <span class="eyebrow">Оформление</span>
    <h1 class="h1">Заказ ZipString</h1>
    <p class="lead">Три шага: комплект, доставка, получатель. Оплата — при получении или по счёту, который пришлёт менеджер.</p>
  </div>
</section>

<section class="sec co" id="checkout">
  <div class="wrap">
    <div class="co-grid">
      <div class="co-main">
        <ol class="co-steps" id="coSteps">
          <li class="is-on" data-step="1"><b>1</b> Комплект</li>
          <li data-step="2"><b>2</b> Доставка</li>
          <li data-step="3"><b>3</b> Получатель</li>
        </ol>

        <!-- 1. комплект -->
        <div class="co-pane is-on" data-pane="1">
          <h2 class="h3">Что берём</h2>
          <div class="co-items" id="coItems"></div>
          <p class="note">Нити Original и Aracna взаимозаменяемы — комплект можно смешивать.</p>
        </div>

        <!-- 2. доставка -->
        <div class="co-pane" data-pane="2">
          <h2 class="h3">Куда везём</h2>
          <div class="co-ship" id="coShip"></div>
          <label class="co-field"><span>Город</span>
            <input type="text" id="coCity" autocomplete="address-level2" placeholder="Санкт-Петербург"></label>
          <label class="co-field" id="coAddrWrap"><span>Адрес или пункт выдачи</span>
            <input type="text" id="coAddr" autocomplete="street-address" placeholder="ул. Нахимова, 5, кв. 12"></label>
        </div>

        <!-- 3. получатель -->
        <div class="co-pane" data-pane="3">
          <h2 class="h3">Кому передать</h2>
          <label class="co-field"><span>Имя и фамилия</span>
            <input type="text" id="coName" autocomplete="name" placeholder="Роман Ковалёв"></label>
          <label class="co-field"><span>Телефон</span>
            <input type="tel" id="coPhone" autocomplete="tel" placeholder="+7 900 000-00-00"></label>
          <label class="co-field"><span>Почта</span>
            <input type="email" id="coMail" autocomplete="email" placeholder="you@mail.ru"></label>
          <label class="co-field"><span>Комментарий</span>
            <textarea id="coNote" rows="3" placeholder="Домофон, удобное время, подарочная упаковка"></textarea></label>
          <label class="co-check"><input type="checkbox" id="coAgree">
            <span>Согласен на обработку данных по <a href="/v2/privacy/">политике конфиденциальности</a></span></label>
        </div>

        <div class="co-nav">
          <button class="btn btn-outline" type="button" id="coBack" hidden>Назад</button>
          <button class="btn btn-blue" type="button" id="coNext">Дальше</button>
        </div>
        <p class="co-error" id="coError" hidden></p>
      </div>

      <aside class="co-sum">
        <h2 class="h3">Заказ</h2>
        <ul class="co-lines" id="coLines"></ul>
        <div class="co-row"><span>Доставка</span><b id="coShipCost">—</b></div>
        <div class="co-row co-total"><span>Итого</span><b id="coTotal">0 ₽</b></div>
        <p class="note">Оплата при получении или по счёту. Гарантия год, возврат 7 дней.</p>
      </aside>
    </div>

    <div class="co-done" id="coDone" hidden>
      <h2 class="h2">Заказ собран</h2>
      <p>Номер <b id="coNum"></b>. Дальше — отправьте его нам: менеджер подтвердит наличие, сроки и пришлёт счёт либо оформит оплату при получении.</p>
      <pre class="co-recap" id="coRecap"></pre>
      <div class="product-btns">
        <a class="btn btn-blue" id="coSend" href="#">Отправить письмом</a>
        <a class="btn btn-outline" href="tel:88007072564">Продиктовать по телефону</a>
      </div>
      <p class="note">Страница ничего никуда не отправляет сама: письмо открывается в вашей почте, и вы видите, что уходит.</p>
    </div>
  </div>
</section>'''
    out = render('checkout/index.html', 'Оформление заказа ZipString',
                 'Соберите комплект, выберите доставку и оставьте контакты — менеджер подтвердит заказ.', body, '/v2/products/')
    s = open('checkout/index.html').read().replace('<script src="/v2/page.js',
        '<script src="/v2/checkout.js?v=3" defer></script>\n<script src="/v2/page.js')
    open('checkout/index.html', 'w').write(s)
    return out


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
        <noscript><p class="note">Для теста нужен JavaScript. А пока — <a href="/v2/tricks/">библиотека трюков</a>.</p></noscript>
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
            <a class="btn btn-blue" href="/v2/tricks/">Все трюки</a>
          </div>
        </div>
        <div class="quiz-media">
          <video id="quizVideo" muted loop playsinline preload="none"></video>
        </div>
      </div>
    </div>
  </div>
</section>

{cta('Запусти свою нить', 'Трюк из теста получится с первой попытки — устройство делает половину работы за тебя.',
     [('/v2/products/', 'Выбрать модель', 'btn-teal'), ('/v2/instructions/', 'Как начать', 'btn-white')])}'''
    out = render('quiz/index.html', 'Тест: твой ZIP-стиль и фирменный трюк',
                 'Пять вопросов — и мы покажем стиль запуска и трюк, с которого стоит начать.', body, '')
    # тест живёт на общем скрипте сайта
    s = open('quiz/index.html').read().replace('<script src="/v2/page.js',
        '<script src="/js/quiz.js?v=20260918" defer></script>\n<script src="/v2/page.js')
    open('quiz/index.html', 'w').write(s)
    return out


def main():
    made = []
    for slug, p in PRODUCTS.items():
        made.append(product_page(slug, p))
    made += [page_products(), page_tricks(), page_faq(), page_about(), page_contact(), page_quiz(), page_checkout()]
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
                              ('terms', 'Пользовательское соглашение', 'Условия использования сайта и продажи товаров ZipString.')]:
        # тексты живут в репозитории: раньше лежали в /tmp и пропадали между запусками
        blocks = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                             'content', f'{slug}.json'), encoding='utf-8'))
        blocks = [b for b in blocks if b[1] not in (title, lead)]
        made.append(legal(slug, title, lead, blocks))

    for m in made:
        print('собрано', m)


if __name__ == '__main__':
    main()

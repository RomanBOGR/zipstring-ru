"""Проверки генерируемых страниц и редакционных данных."""
import json
import unittest
from pathlib import Path
from urllib.parse import quote

import build


class SiteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        build.main()

    def test_tricks_have_filterable_levels(self):
        page = (Path(build.ROOT_DIR) / 'tricks/index.html').read_text()
        self.assertEqual(page.count('class="trick"'), len(build.TRICKS))
        for slug, _ in build.TRICKS:
            self.assertIn('data-level="' + build.TRICK_LEVELS[slug] + '"', page)
        self.assertEqual(set(build.TRICK_LEVELS), {slug for slug, _ in build.TRICKS})
        self.assertIn('aria-pressed="true"', page)
        self.assertIn('Начинающий', page)
        self.assertIn('Средний', page)
        self.assertIn('Продвинутый', page)
        self.assertNotIn('data-level=', build.trick_cards(build.TRICKS[:1]))

    def test_new_tricks_have_videos_and_posters(self):
        videos = Path(build.ROOT_DIR) / 'assets/video/tricks'
        posters = Path(build.ROOT_DIR) / 'assets/img/poster/tricks'
        page = (Path(build.ROOT_DIR) / 'tricks/index.html').read_text()
        for slug in ('турбовеник', 'сезам-закройся', 'пульсар', 'нон-стоп', 'колебание', 'зип-лайн'):
            self.assertTrue((videos / f'{slug}.mp4').is_file(), slug)
            self.assertTrue((posters / f'{slug}.jpg').is_file(), slug)
            self.assertIn(slug, build.TRICK_LEVELS)
            self.assertIn(build.TRICK_LEVELS[slug], ('начинающий', 'средний', 'продвинутый'))
            self.assertIn(f'{quote(slug)}.mp4', page)
        self.assertEqual({p.stem for p in videos.glob('*.mp4')},
                         {p.stem for p in posters.glob('*.jpg')})

    def test_sales_are_not_open_yet(self):
        for slug in ('', 'products/', 'original/', 'aracna/', 'faq/', 'terms/'):
            page = (Path(build.ROOT_DIR) / slug / 'index.html').read_text()
            self.assertNotIn('https://www.wildberries.ru/seller/', page, slug)
            self.assertNotIn('https://www.ozon.ru/seller/', page, slug)
            self.assertNotIn('В продаже', page, slug)
            self.assertNotIn('Цена на маркетплейсе', page, slug)
            self.assertNotIn('Указана на площадке', page, slug)
            self.assertNotIn('Покупка товаров осуществляется на маркетплейсах', page, slug)
            if slug not in ('faq/', 'terms/'):
                self.assertIn('Скоро в продаже', page, slug)
        for slug in ('original/', 'aracna/'):
            page = (Path(build.ROOT_DIR) / slug / 'index.html').read_text()
            self.assertIn('<span class="btn', page)
            self.assertIn('Видеоинструкция', page)

    def test_pages_have_indexable_metadata_and_jsonld_graph(self):
        pages = {
            '': {'types': {'Organization', 'WebSite'}},
            'original/': {'types': {'Organization', 'Product'}},
            'aracna/': {'types': {'Organization', 'Product'}},
            'faq/': {'types': {'Organization', 'FAQPage'}},
            'instructions/': {'types': {'Organization', 'HowTo'}},
        }
        for slug, expected in pages.items():
            page = (Path(build.ROOT_DIR) / slug / 'index.html').read_text()
            self.assertNotIn('name="robots" content="noindex"', page, slug)
            self.assertEqual(page.count('application/ld+json'), 1, slug)
            graph = json.loads(page.split('<script type="application/ld+json">', 1)[1].split('</script>', 1)[0])
            self.assertEqual(graph['@context'], 'https://schema.org', slug)
            self.assertTrue(expected['types'].issubset({item['@type'] for item in graph['@graph']}), slug)
            self.assertIn('<meta property="og:type"', page, slug)
            self.assertIn('<meta property="og:locale" content="ru_RU"', page, slug)
            self.assertIn('<meta name="twitter:title"', page, slug)
            self.assertIn('<meta name="twitter:description"', page, slug)

    def test_product_video_has_direct_anchor(self):
        for slug in ('original', 'aracna'):
            page = (Path(build.ROOT_DIR) / slug / 'index.html').read_text()
            self.assertEqual(page.count('id="in-action"'), 1, slug)
            section = page.split('id="in-action"', 1)[1].split('</section>', 1)[0]
            self.assertIn('В движении', section, slug)
            self.assertIn('Как это выглядит вживую', section, slug)
            self.assertIn('<video ', section, slug)
        self.assertIn('#in-action { scroll-margin-top:', (Path(build.V2_DIR) / 'style.css').read_text())

    def test_original_card_has_color_photo(self):
        page = (Path(build.ROOT_DIR) / 'original/index.html').read_text()
        self.assertIn('data-photo="/v2/assets/photo/hand-blue.webp', page)
        self.assertIn('src="/v2/assets/photo/hand-red.webp', page)
        self.assertIn('alt="ZipString Original красного цвета в руке"', page)
        self.assertNotIn('data-photo=', (Path(build.ROOT_DIR) / 'aracna/index.html').read_text())

    def test_localized_product_photos(self):
        photos = Path(build.V2_DIR) / 'assets/photo'
        original = (Path(build.ROOT_DIR) / 'original/index.html').read_text()
        aracna = (Path(build.ROOT_DIR) / 'aracna/index.html').read_text()
        self.assertIn('Петля следует за рукой', original)
        self.assertIn('src="/v2/assets/photo/original-action.webp', original)
        self.assertIn('alt="ZipString Original красного цвета в движении"', original)
        self.assertIn('Подари момент восхищения', aracna)
        self.assertIn('src="/v2/assets/photo/aracna-gift.webp', aracna)
        self.assertIn('src="/v2/assets/photo/aracna-launch.webp', aracna)
        self.assertNotIn('GIVE THE GIFT', aracna)
        self.assertNotIn('90 Day money back', aracna)
        for name in ('original-action', 'aracna-gift', 'aracna-launch'):
            self.assertTrue((photos / f'{name}.webp').is_file())
            self.assertIn(name, build.PHOTO_DIM)

    def test_official_media_on_both_products(self):
        photos = Path(build.V2_DIR) / 'assets/photo'
        videos = Path(build.ROOT_DIR) / 'assets/video'
        for model, count in [('original', 7), ('aracna', 6)]:
            page = (Path(build.ROOT_DIR) / model / 'index.html').read_text()
            self.assertIn('Больше поводов удивлять', page)
            self.assertNotIn('англоязычн', page.lower())
            self.assertNotIn('Иллюстрации выпущены для международного сайта', page)
            for i in range(1, count + 1):
                photo = f'{model}-info-{i}'
                self.assertTrue((photos / f'{photo}.webp').is_file())
                self.assertIn(f'/v2/assets/photo/{photo}.webp', page)
                self.assertIn(photo, build.PHOTO_DIM)
            self.assertIn('Идеи для игры', page)
            self.assertIn('<div class="media-grid">', page)
            self.assertNotIn('<details class="media-more">', page)
            names = ([f'original-demo-{i}' for i in range(1, 9)] if model == 'original' else
                     ['aracna-demo-1', 'aracna-demo-2', 'aracna-demo-3', 'aracna-portal',
                      'aracna-web-splat', 'aracna-blast', 'aracna-lasso'])
            for name in names:
                self.assertTrue((videos / f'{name}.mp4').is_file())
                self.assertIn(f'/assets/video/{name}.mp4', page)
        self.assertNotIn('original-info-1', (Path(build.ROOT_DIR) / 'aracna/index.html').read_text())
        css = (Path(build.V2_DIR) / 'style.css').read_text()
        self.assertIn('.media-grid video { display: block; width: 100%; height: auto;', css)
        self.assertNotIn('.media-grid video { display: block; width: 100%; aspect-ratio: 16 / 9;', css)

    def test_faq_has_practical_guidance_without_duplicate_safety_question(self):
        page = (Path(build.ROOT_DIR) / 'faq/index.html').read_text()
        self.assertIn('Если нить запуталась', page)
        self.assertIn('С какого трюка начать', page)
        self.assertIn('Чем отличаются Original и Aracna', page)
        self.assertEqual(page.count('Какие правила безопасности соблюдать?'), 0)
        self.assertNotIn('Amazon', page)

    def test_both_instructions_are_reachable(self):
        for slug, model in [('instructions', 'Original'), ('instructions-aracna', 'Aracna')]:
            page = (Path(build.ROOT_DIR) / slug / 'index.html').read_text()
            self.assertIn('href="/instructions/"', page)
            self.assertIn('href="/instructions-aracna/"', page)
        for slug, path, model in [('original', 'instructions', 'Original'),
                                  ('aracna', 'instructions-aracna', 'Aracna')]:
            page = (Path(build.ROOT_DIR) / slug / 'index.html').read_text()
            self.assertRegex(page, rf'href="/{path}/"[^>]*>Видеоинструкция {model} →</a>')


if __name__ == '__main__':
    unittest.main()

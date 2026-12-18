'use strict';
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');

const SOURCE_DIRS = ['v2', 'assets/img', 'assets/video', 'css', 'js', 'zipstring-ds', 'old', 'pages', 'b2b', 'ver2'];
const SOURCE_FILES = ['favicon.svg', 'robots.txt', 'switch.css', 'switch.js'];
const PAGE_NAMES = ['', 'original', 'aracna', 'products', 'tricks', 'faq', 'about', 'contact', 'quiz', 'instructions', 'instructions-aracna', 'privacy', 'terms', 'b2b', 'ver2'];
const PAGE_FILES = PAGE_NAMES.map(name => name ? `${name}/index.html` : 'index.html');

function inside(parent, child) {
  const rel = path.relative(parent, child);
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
}

async function copySafe(from, to) {
  const stat = await fs.lstat(from);
  if (stat.isSymbolicLink()) throw new Error(`Unsafe source symlink: ${from}`);
  if (stat.isDirectory()) {
    await fs.mkdir(to, { recursive: true });
    for (const name of await fs.readdir(from)) await copySafe(path.join(from, name), path.join(to, name));
  } else if (stat.isFile()) {
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.copyFile(from, to);
  } else throw new Error('Unsafe source file');
}

function runBuild(root) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', ['-I', path.join(root, 'v2/build.py')], { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
    let errors = '';
    child.stderr.on('data', chunk => { errors += chunk.toString(); });
    child.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error(`Site build failed: ${errors.slice(0, 2000)}`)));
  });
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function isHttpsURL(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && Boolean(url.hostname); }
  catch { return false; }
}

function applyImages(html, content, options, found) {
  return html.replace(/<img\b[^>]*\bdata-cms-image="([a-z][\w.-]+)"[^>]*>/gi, (tag, key) => {
    found.add(key);
    let updated = Object.hasOwn(content, key) ? tag.replace(/\bsrc="[^"]*"/, `src="${escapeHtml(content[key])}"`) : tag;
    const option = options[key];
    if (!option) return updated;
    updated = updated.replace(/\balt="[^"]*"/, `alt="${escapeHtml(option.alt)}"`);
    const style = `object-fit:${option.fit};object-position:${option.focalX}% ${option.focalY}%`;
    return /\bstyle="/.test(updated) ? updated.replace(/\bstyle="([^"]*)"/, `style="$1;${style}"`) : updated.replace(/>$/, ` style="${style}">`);
  });
}

function applyText(html, content, found) {
  return html.replace(/<([a-z][\w-]*)\b([^>]*\bdata-cms-text="([a-z][\w.-]+)"[^>]*)>([\s\S]*?)<\/\1>/gi,
    (original, tag, attrs, key, originalText) => {
      found.add(key);
      if (!Object.hasOwn(content, key)) return original;
      const escaped = escapeHtml(content[key]);
      // Preserve single wrapped <a>...</a> (e.g. footer nav links) so editing text never strips href
      const wrappedLink = /^(\s*<a\b[^>]*>)([\s\S]*?)(<\/a>\s*)$/i.exec(originalText);
      if (wrappedLink) return `<${tag}${attrs}>${wrappedLink[1]}${escaped}${wrappedLink[3]}</${tag}>`;
      // Preserve leading icon element followed by <span>...</span> (e.g. feature cards)
      const iconSpan = /^(\s*<(?:i|svg|img)\b[^>]*>(?:[\s\S]*?<\/(?:i|svg)>)?\s*<span\b[^>]*>)([\s\S]*?)(<\/span>\s*)$/i.exec(originalText);
      if (iconSpan) return `<${tag}${attrs}>${iconSpan[1]}${escaped}${iconSpan[3]}</${tag}>`;
      return `<${tag}${attrs}>${escaped}</${tag}>`;
    });
}

function applyProductLinks(html, content) {
  return html.replace(/<a\b([^>]*\bdata-cms-product-link="([a-z][\w.-]+)"[^>]*)>([\s\S]*?)<\/a>/gi, (original, attrs, key, inner) => {
    const [, product, channel] = key.split('.');
    const url = content[product]?.links?.[channel];
    return url ? `<a${attrs.replace(/\bhref="[^"]*"/, `href="${escapeHtml(url)}"`)}>${inner}</a>` : '';
  });
}

function applySeo(html, content, pageKey, found) {
  if (!Object.hasOwn(content, pageKey)) return html;
  const seo = content[pageKey]; found.add(pageKey);
  const setMeta = (source, attribute, value) => source.replace(
    new RegExp(`(<meta[^>]*${attribute}[^>]*content=")[^"]*(")`, 'i'),
    `$1${escapeHtml(value)}$2`);
  let updated = html.replace(/<title>[^<]*<\/title>/i, `<title>${escapeHtml(seo.title)}</title>`);
  for (const [attribute, value] of [
    ['name="description"', seo.description],
    ['property="og:title"', seo.title],
    ['property="og:description"', seo.description],
    ['name="twitter:title"', seo.title],
    ['name="twitter:description"', seo.description],
    ...(seo.ogImage ? [['property="og:image"', seo.ogImage], ['name="twitter:image"', seo.ogImage]] : [])
  ]) updated = setMeta(updated, attribute, value);
  return updated;
}

async function buildSite({ sourceRoot, outputRoot, content = {}, mediaDir, allowPending = false }) {
  const root = path.resolve(sourceRoot), output = path.resolve(outputRoot);
  if (inside(root, output) || inside(output, root)) throw new Error('Output must be separate from source');
  await fs.mkdir(output, { recursive: true });
  if ((await fs.readdir(output)).length) throw new Error('Output directory must be empty');
  for (const name of SOURCE_DIRS) await copySafe(path.join(root, name), path.join(output, name));
  for (const name of SOURCE_FILES) await copySafe(path.join(root, name), path.join(output, name));
  const mediaIndex = mediaDir ? JSON.parse(await fs.readFile(path.join(mediaDir, '..', 'media-index.json'), 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '{"assets":{}}';
    throw error;
  })) : { assets: {} };
  if (!mediaIndex.assets || typeof mediaIndex.assets !== 'object') throw new Error('INVALID_CONTENT');
  const privateFile = async (name, relative) => {
    if (!/^[a-f0-9-]{36}\.(?:webp|png|jpe?g|mp4)$/.test(name)) throw new Error('INVALID_CONTENT');
    await copySafe(path.join(mediaDir, name), path.join(output, relative));
  };
  const pageText = content.pageText || {};
  if (!pageText || typeof pageText !== 'object' || Array.isArray(pageText) ||
      Object.values(pageText).some(value => typeof value !== 'string' || value.length > 2000 || /[<>]/.test(value))) {
    throw new Error('INVALID_CONTENT');
  }
  if (Object.keys(content).some(key => !['pageText', 'images', 'imageOptions', 'tricks', 'seo', 'products'].includes(key))) throw new Error('FIELD_NOT_EDITABLE');
  const products = content.products || {};
  if (!products || typeof products !== 'object' || Array.isArray(products) || Object.values(products).some(item =>
    !item || typeof item !== 'object' || !item.links || typeof item.links !== 'object' ||
    Object.values(item.links).some(url => typeof url !== 'string' || url.length > 500 || (url !== '' && !isHttpsURL(url))))) throw new Error('INVALID_CONTENT');
  const seo = content.seo || {};
  const seoInvalid = !seo || typeof seo !== 'object' || Array.isArray(seo) || Object.values(seo).some(item =>
    !item || typeof item !== 'object' || Array.isArray(item) ||
    typeof item.title !== 'string' || item.title.trim().length < 10 || item.title.length > 70 || /[<>]/.test(item.title) ||
    typeof item.description !== 'string' || item.description.trim().length < 50 || item.description.length > 170 || /[<>]/.test(item.description) ||
    (item.ogImage !== undefined && (typeof item.ogImage !== 'string' ||
      !/^\/(?:v2\/assets|assets\/(?:img|cms))\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g)(?:\?v=\d+)?$/.test(item.ogImage))));
  if (seoInvalid) throw new Error('INVALID_CONTENT');
  const imageOptions = content.imageOptions || {};
  if (!imageOptions || typeof imageOptions !== 'object' || Array.isArray(imageOptions) || Object.values(imageOptions).some(item =>
    !item || typeof item !== 'object' || !['cover', 'contain'].includes(item.fit || 'contain') ||
    !Number.isFinite(item.focalX) || item.focalX < 0 || item.focalX > 100 ||
    !Number.isFinite(item.focalY) || item.focalY < 0 || item.focalY > 100 ||
    typeof item.alt !== 'string' || !item.alt.trim() || item.alt.length > 200 || /[<>]/.test(item.alt))) throw new Error('INVALID_CONTENT');
  const images = content.images || {};
  if (!images || typeof images !== 'object' || Array.isArray(images) ||
      Object.values(images).some(src => typeof src !== 'string' ||
        !/^\/(?:v2\/assets|assets\/(?:img|cms))\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g)(?:\?v=\d+)?$/.test(src))) throw new Error('INVALID_CONTENT');
  for (const [slot, src] of Object.entries(images)) {
    if (src.startsWith('/assets/cms/')) {
      const name = src.slice('/assets/cms/'.length), item = mediaIndex.assets[name];
      if (!mediaDir || !item || item.kind !== 'image' || item.slot !== slot ||
          (item.status !== 'approved' && !(allowPending && item.status === 'pending'))) throw new Error('MEDIA_ASSET_NOT_APPROVED');
      await privateFile(name, `assets/cms/${name}`);
    }
    const asset = path.join(output, src.split('?')[0].slice(1));
    if (!inside(output, asset) || !(await fs.stat(asset).catch(() => null))?.isFile()) throw new Error('INVALID_CONTENT');
  }
  const trickFile = path.join(output, 'v2/content/tricks.json');
  const trickMeta = JSON.parse(await fs.readFile(trickFile, 'utf8'));
  const overrides = content.tricks || {};
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) throw new Error('INVALID_CONTENT');
  for (const [slug, change] of Object.entries(overrides)) {
    if (!change || typeof change !== 'object' || Array.isArray(change) ||
        Object.keys(change).some(key => !['title', 'level', 'featured'].includes(key)) ||
        (change.title !== undefined && (typeof change.title !== 'string' || !change.title.trim() || change.title.length > 120 || /[<>]/.test(change.title))) ||
        (change.level !== undefined && !['начинающий', 'средний', 'продвинутый'].includes(change.level)) ||
        (change.featured !== undefined && typeof change.featured !== 'boolean')) throw new Error('INVALID_CONTENT');
    if (!Object.hasOwn(trickMeta, slug)) {
      const item = Object.values(mediaIndex.assets).find(asset => asset.kind === 'video' && asset.slug === slug &&
        (asset.status === 'approved' || (allowPending && asset.status === 'pending')));
      if (!mediaDir || !item || !change.title || !change.level) throw new Error('MEDIA_ASSET_NOT_APPROVED');
      await privateFile(item.filename, `assets/video/tricks/${slug}.mp4`);
      await privateFile(item.posterFilename, `assets/img/poster/tricks/${slug}.jpg`);
    }
    trickMeta[slug] = { ...trickMeta[slug], ...change };
  }
  await fs.writeFile(trickFile, JSON.stringify(trickMeta));
  await runBuild(output);
  const found = new Set(), foundImages = new Set(), foundSeo = new Set(), files = new Map();
  for (const name of [...PAGE_FILES, 'sitemap.xml']) {
    const file = path.join(output, name);
    let data = await fs.readFile(file);
    if (name.endsWith('.html')) {
      const pageKey = name === 'index.html' ? 'home' : name.split('/')[0];
      const updated = applySeo(applyProductLinks(applyImages(applyText(data.toString(), pageText, found), images, imageOptions, foundImages), products), seo, pageKey, foundSeo);
      data = Buffer.from(updated);
      await fs.writeFile(file, data);
    }
    files.set(name, data);
  }
  if (Object.keys(pageText).some(key => !found.has(key)) ||
      Object.keys(images).some(key => !foundImages.has(key)) ||
      Object.keys(imageOptions).some(key => !foundImages.has(key)) ||
      Object.keys(seo).some(key => !foundSeo.has(key))) throw new Error('FIELD_NOT_EDITABLE');
  async function addFiles(dir, relative) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const name = path.posix.join(relative, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Unsafe generated symlink');
      if (entry.isDirectory()) await addFiles(path.join(dir, entry.name), name);
      else if (entry.isFile() && !files.has(name)) files.set(name, await fs.readFile(path.join(dir, entry.name)));
    }
  }
  await addFiles(output, '');
  return files;
}

module.exports = { buildSite, PAGE_FILES };

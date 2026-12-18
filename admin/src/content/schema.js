'use strict';

function plainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype;
}

function isHttpsURL(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && Boolean(url.hostname); }
  catch { return false; }
}

function validationError(code, field) {
  const error = new Error(code);
  error.code = code;
  if (field) error.details = { field };
  return error;
}

function validateContent(input, slots) {
  if (!plainObject(input)) throw validationError('INVALID_CONTENT', 'content');
  const unknown = Object.keys(input).find(key => !['pageText', 'images', 'imageOptions', 'tricks', 'seo', 'products'].includes(key));
  if (unknown) throw validationError('FIELD_NOT_EDITABLE', `content.${unknown}`);
  const value = { pageText: {}, images: {}, imageOptions: {}, tricks: {}, seo: {}, products: {} };
  for (const [field, allowed] of [['pageText', slots.text], ['images', slots.images], ['imageOptions', slots.images], ['tricks', slots.tricks], ['seo', slots.seo || new Set() ]]) {
    const entries = input[field] ?? {};
    if (!plainObject(entries)) throw validationError('INVALID_CONTENT', field);
    for (const [key, item] of Object.entries(entries)) {
      if (!allowed.has(key)) throw validationError('FIELD_NOT_EDITABLE', `${field}.${key}`);
      if (field === 'pageText') {
        if (typeof item !== 'string' || !item.trim() || item.length > 2000 || /[<>]/.test(item)) throw validationError('INVALID_CONTENT', `pageText.${key}`);
        value.pageText[key] = item;
      } else if (field === 'images') {
        if (typeof item !== 'string' || !/^\/(?:v2\/assets|assets\/(?:img|cms))\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g)(?:\?v=\d+)?$/.test(item)) throw validationError('INVALID_CONTENT', `images.${key}`);
        value.images[key] = item;
      } else if (field === 'imageOptions') {
        if (!plainObject(item) || Object.keys(item).some(k => !['fit', 'focalX', 'focalY', 'alt'].includes(k)) ||
            !['cover', 'contain'].includes(item.fit || 'contain') ||
            !Number.isFinite(item.focalX) || item.focalX < 0 || item.focalX > 100 ||
            !Number.isFinite(item.focalY) || item.focalY < 0 || item.focalY > 100 ||
            typeof item.alt !== 'string' || !item.alt.trim() || item.alt.length > 200 || /[<>]/.test(item.alt)) throw validationError('INVALID_CONTENT', `imageOptions.${key}`);
        value.imageOptions[key] = { fit: item.fit || 'contain', focalX: item.focalX, focalY: item.focalY, alt: item.alt.trim() };
      } else if (field === 'seo') {
        if (!plainObject(item) || Object.keys(item).some(k => !['title', 'description', 'ogImage'].includes(k)) ||
            typeof item.title !== 'string' || item.title.trim().length < 10 || item.title.length > 70 || /[<>]/.test(item.title) ||
            typeof item.description !== 'string' || item.description.trim().length < 50 || item.description.length > 170 || /[<>]/.test(item.description) ||
            (item.ogImage !== undefined && item.ogImage !== '' && (typeof item.ogImage !== 'string' ||
              !/^\/(?:v2\/assets|assets\/(?:img|cms))\/[a-zA-Z0-9/_-]+\.(?:webp|png|jpe?g)(?:\?v=\d+)?$/.test(item.ogImage)))) throw validationError('INVALID_CONTENT', `seo.${key}`);
        value.seo[key] = { title: item.title.trim(), description: item.description.trim(), ...(item.ogImage ? { ogImage: item.ogImage } : {}) };
      } else {
        if (!plainObject(item) || Object.keys(item).some(k => !['title', 'level', 'featured'].includes(k)) ||
            (item.title !== undefined && (typeof item.title !== 'string' || !item.title.trim() || item.title.length > 120 || /[<>]/.test(item.title))) ||
            (item.level !== undefined && !['начинающий', 'средний', 'продвинутый'].includes(item.level)) ||
            (item.featured !== undefined && typeof item.featured !== 'boolean')) throw validationError('INVALID_CONTENT', `tricks.${key}`);
        value.tricks[key] = { ...item };
      }
    }
  }
  const products = input.products ?? {};
  if (!plainObject(products)) throw validationError('INVALID_CONTENT', 'products');
  for (const [key, item] of Object.entries(products)) {
    if (!(slots.products || new Set()).has(key)) throw validationError('FIELD_NOT_EDITABLE', `products.${key}`);
    if (!plainObject(item) || Object.keys(item).some(k => k !== 'links') || !plainObject(item.links) ||
        Object.keys(item.links).some(k => !['wildberries', 'ozon', 'direct'].includes(k)) ||
        Object.values(item.links).some(url => typeof url !== 'string' || url.length > 500 || (url !== '' && !isHttpsURL(url)))) {
      throw validationError('INVALID_CONTENT', `products.${key}`);
    }
    value.products[key] = { links: { ...item.links } };
  }
  return { value };
}

module.exports = { validateContent };

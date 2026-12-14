'use strict';

function reconcileDraft(base, local, remote, choices = {}) {
  const merged = { pageText: { ...remote.pageText }, images: { ...remote.images }, imageOptions: { ...remote.imageOptions }, tricks: { ...remote.tricks }, seo: { ...remote.seo }, products: { ...remote.products } };
  const conflicts = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const apply = (kind, key, mine, previous, theirs, put) => {
    if (same(mine, previous)) return;
    const choice = choices[`${kind}:${key}`];
    if (!same(theirs, previous) && !same(theirs, mine) && !['mine', 'theirs'].includes(choice)) {
      conflicts.push({ kind, key, mine, theirs }); return;
    }
    if (choice !== 'theirs') put(mine);
  };
  for (const kind of ['pageText', 'images']) for (const [key, mine] of Object.entries(local[kind] || {})) {
    const previous = base[kind]?.[key], theirs = Object.hasOwn(remote[kind] || {}, key) ? remote[kind][key] : previous;
    apply(kind, key, mine, previous, theirs, value => { merged[kind][key] = value; });
  }
  for (const [key, options] of Object.entries(local.imageOptions || {})) for (const [field, mine] of Object.entries(options || {})) {
    const previous = base.imageOptions?.[key]?.[field], theirs = remote.imageOptions?.[key]?.[field] ?? previous;
    apply('imageOptions', `${key}.${field}`, mine, previous, theirs, value => {
      merged.imageOptions[key] = { ...base.imageOptions?.[key], ...merged.imageOptions[key], [field]: value };
    });
  }
  for (const [page, metadata] of Object.entries(local.seo || {})) for (const [field, mine] of Object.entries(metadata)) {
    const previous = base.seo?.[page]?.[field], theirs = remote.seo?.[page]?.[field] ?? previous;
    apply('seo', `${page}.${field}`, mine, previous, theirs, value => {
      merged.seo[page] = { ...base.seo?.[page], ...merged.seo[page], [field]: value };
    });
  }
  for (const [product, item] of Object.entries(local.products || {})) for (const [field, mine] of Object.entries(item.links || {})) {
    const previous = base.products?.[product]?.links?.[field], theirs = remote.products?.[product]?.links?.[field] ?? previous;
    apply('products', `${product}.links.${field}`, mine, previous, theirs, value => {
      merged.products[product] = { ...base.products?.[product], ...merged.products[product], links: { ...base.products?.[product]?.links, ...merged.products[product]?.links, [field]: value } };
    });
  }
  for (const [slug, trick] of Object.entries(local.tricks || {})) for (const [field, mine] of Object.entries(trick)) {
    const previous = base.tricks?.[slug]?.[field], theirs = remote.tricks?.[slug]?.[field] ?? previous;
    apply('tricks', `${slug}.${field}`, mine, previous, theirs, value => {
      merged.tricks[slug] = { ...base.tricks?.[slug], ...merged.tricks[slug], [field]: value };
    });
  }
  return { merged, conflicts };
}

if (typeof module !== 'undefined') module.exports = { reconcileDraft };

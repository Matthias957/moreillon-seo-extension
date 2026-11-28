// This function runs in the active tab. Keep its dependencies inside the function.
export function captureRelease() {
  const limit = 40_000;
  const compact = value => value.trim().replace(/\s+/g, ' ');
  const distinct = values => [...new Set(values)].sort();
  const elements = selector => [...document.querySelectorAll(selector)];
  const normalizeJson = value => {
    if (Array.isArray(value)) return value.map(normalizeJson);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, normalizeJson(value[key])]));
    }
    return value;
  };
  const origin = location.origin;
  const links = [];
  let linksOverflow = false;
  const seen = new Set();
  for (const anchor of document.querySelectorAll('main a[href], [role="main"] a[href]')) {
    try {
      const url = new URL(anchor.href);
      if (url.origin !== origin || !/^https?:$/.test(url.protocol)) continue;
      const destination = url.pathname + url.search;
      if (seen.has(destination)) continue;
      if (seen.size === 500) {
        linksOverflow = true;
        break;
      }
      seen.add(destination);
      links.push(destination);
    } catch {
      // A malformed link has no comparable destination.
    }
  }
  const schema = [];
  let schemaSize = 0;
  let schemaOverflow = false;
  for (const item of elements('script[type="application/ld+json"]')) {
    const source = item.textContent.trim();
    schemaSize += source.length;
    if (schemaSize > limit || schema.length >= 100) {
      schemaOverflow = true;
      break;
    }
    try {
      schema.push(JSON.stringify(normalizeJson(JSON.parse(source)), null, 2));
    } catch {
      schema.push(`[Invalid JSON-LD] ${source}`);
    }
  }
  const fields = {
    title: [document.title],
    robots: distinct(elements('meta[name="robots" i], meta[name="googlebot" i]')
      .map(meta => `${meta.name.toLowerCase()}: ${meta.content.toLowerCase().split(',').map(compact).sort().join(', ')}`)),
    canonical: distinct(elements('link[rel~="canonical" i]').map(link => link.href)),
    headings: elements('h1').map(heading => compact(heading.textContent)),
    schema: schema.sort(),
    links: document.querySelector('main, [role="main"]') ? links.sort() : null,
  };
  for (const [key, values] of Object.entries(fields)) {
    if (values && (values.length > 500 || values.reduce((sum, value) => sum + value.length, 0) > limit)) {
      fields[key] = null;
    }
  }
  if (schemaOverflow) fields.schema = null;
  if (linksOverflow) fields.links = null;
  return { url: origin + location.pathname, capturedAt: new Date().toISOString(), fields };
}

export const fields = {
  title: 'Sidtitel',
  robots: 'Robots-tagg',
  canonical: 'Canonical-adresser',
  headings: 'Huvudrubriker (H1)',
  schema: 'JSON-LD',
  links: 'Interna länkar i huvudinnehållet',
};

export function compareRelease(before, after) {
  return Object.entries(fields).flatMap(([key, label]) => {
    const oldValue = before.fields[key];
    const newValue = after.fields[key];
    if (oldValue == null || newValue == null) return [{label, unavailable: true}];
    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) return [];
    return [{label, before: oldValue, after: newValue}];
  });
}

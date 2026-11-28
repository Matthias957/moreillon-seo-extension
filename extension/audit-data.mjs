// Chrome serializes this function to run in the page's isolated world.
export function readPage() {
  const displayLimit = 500;
  const short = value => String(value ?? '').trim().slice(0, 4000);
  const text = value => short(value?.replace(/\s+/g, ' '));
  const list = (selector, map) => [...document.querySelectorAll(selector)].map(map);
  const relTokens = el => (el.getAttribute('rel') ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const resolve = value => {
    if (!value) return '';
    try {
      const target = new URL(value, document.baseURI);
      return /^https?:$/.test(target.protocol) ? short(target.href) : '';
    } catch {
      return '';
    }
  };
  const windowed = rows => ({total: rows.length, rows: rows.slice(0, displayLimit)});

  const metadata = list('meta[name], meta[property]', el => ({
    key: (el.getAttribute('name') ?? el.getAttribute('property')).trim().toLowerCase(),
    value: short(el.getAttribute('content')),
    inHead: document.head?.contains(el) ?? false,
  }));
  const values = key => metadata.filter(item => item.key === key);
  const titles = [...document.querySelectorAll('title')].filter(el => el.namespaceURI === document.documentElement.namespaceURI);
  const headings = list('h1,h2,h3,h4,h5,h6', el => ({
    level: Number(el.tagName[1]),
    text: text(el.textContent),
  }));
  const imageElements = [...document.images];
  const imageRows = imageElements.map(el => ({
    url: short(el.currentSrc || el.src || el.getAttribute('data-src')),
    alt: el.hasAttribute('alt') ? short(el.getAttribute('alt')) : null,
  }));
  const pageHost = location.hostname;
  const linkRows = list('a[href], area[href]', el => {
    const raw = short(el.getAttribute('href'));
    const url = raw.startsWith('#') ? '' : resolve(raw);
    const anchor = text(el.textContent) || text(el.getAttribute('aria-label')) ||
      text(el.getAttribute('title')) || [...el.querySelectorAll('img[alt]')].map(img => text(img.alt)).filter(Boolean).join(' ');
    return {
      url: url || raw,
      anchor: anchor || (el.tagName === 'AREA' ? text(el.getAttribute('alt')) : ''),
      kind: url ? (new URL(url).hostname === pageHost ? 'internal' : 'external') : 'other',
      rel: relTokens(el).slice(0, 20),
    };
  });
  const canonical = list('link[rel~="canonical" i]', el => {
    const raw = short(el.getAttribute('href'));
    return {raw, url: resolve(raw), inHead: document.head?.contains(el) ?? false};
  });
  const alternates = list('link[rel~="alternate" i][hreflang]', el => {
    const raw = short(el.getAttribute('href'));
    return {language: short(el.getAttribute('hreflang')), raw, url: resolve(raw)};
  });
  const schemaBlocks = [...document.querySelectorAll('script[type]')]
    .filter(el => el.type.split(';')[0].trim().toLowerCase() === 'application/ld+json');
  let remainingSchema = 160_000;
  const schema = schemaBlocks.slice(0, 100).map(el => {
    const raw = el.textContent.trim();
    if (raw.length > remainingSchema) return {state: 'limited', types: [], preview: ''};
    remainingSchema -= raw.length;
    const preview = raw.slice(0, 7000);
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return {state: 'shape', types: [], preview};
      const pending = [parsed];
      const types = new Set();
      while (pending.length) {
        const value = pending.pop();
        if (!value || typeof value !== 'object') continue;
        const typeValues = Array.isArray(value['@type']) ? value['@type'] : [value['@type']];
        for (const type of typeValues) if (typeof type === 'string' && type.trim()) types.add(short(type));
        for (const child of Object.values(value)) if (child && typeof child === 'object') pending.push(child);
      }
      return {state: types.size ? 'ok' : 'untyped', types: [...types].slice(0, 100), preview, truncated: raw.length > preview.length};
    } catch {
      return {state: 'syntax', types: [], preview, truncated: raw.length > preview.length};
    }
  });
  const microdata = [...new Set(list('[itemscope][itemtype]', el => short(el.getAttribute('itemtype'))))].filter(Boolean);
  const rdfa = [...new Set(list('[typeof]', el => short(el.getAttribute('typeof'))))].filter(Boolean);
  const social = metadata.filter(item => /^(og|twitter):/.test(item.key));

  return {
    url: short(location.href),
    origin: location.origin,
    lang: short(document.documentElement.lang),
    titles: titles.slice(0, 30).map(el => ({value: text(el.textContent), inHead: document.head?.contains(el) ?? false})),
    titleCount: titles.length,
    descriptions: values('description').slice(0, 30),
    descriptionCount: values('description').length,
    robots: metadata.filter(item => ['robots', 'googlebot', 'bingbot', 'googlebot-news'].includes(item.key)).slice(0, 50),
    canonical: canonical.slice(0, 50),
    canonicalCount: canonical.length,
    headings: {
      ...windowed(headings),
      counts: Array.from({length: 6}, (_, level) => headings.filter(item => item.level === level + 1).length),
      empty: headings.filter(item => !item.text).length,
      jumps: headings.filter((item, index) => index && item.level > headings[index - 1].level + 1).length,
    },
    images: {...windowed(imageRows), missing: imageRows.filter(image => image.alt === null).length, empty: imageRows.filter(image => image.alt === '').length},
    links: {
      ...windowed(linkRows),
      internal: linkRows.filter(link => link.kind === 'internal').length,
      external: linkRows.filter(link => link.kind === 'external').length,
      nofollow: linkRows.filter(link => link.rel.includes('nofollow')).length,
      noAnchor: linkRows.filter(link => !link.anchor).length,
    },
    schema: {rows: schema, total: schemaBlocks.length, microdata: microdata.slice(0, 100), rdfa: rdfa.slice(0, 100)},
    social: windowed(social),
    alternates: windowed(alternates),
  };
}

export function auditFindings(page) {
  const findings = [];
  const add = (section, title, description, severity = 'review') => findings.push({section, title, description, severity});
  if (!page.titles.some(item => item.value && item.inHead)) add('overview', 'Sidtitel saknas eller är tom', 'Lägg en beskrivande titel i sidans head.');
  if (page.titleCount > 1) add('overview', 'Flera title-taggar', 'Kontrollera vilken titel sidmallen ska ha.');
  if (!page.descriptions.some(item => item.value && item.inHead)) add('overview', 'Metabeskrivning saknas eller är tom', 'Skriv en kort beskrivning av sidans innehåll.');
  if (page.descriptionCount > 1) add('overview', 'Flera metabeskrivningar', 'Kontrollera vilka taggar sidmallen och SEO-tillägget skriver ut.');
  if (!page.canonicalCount) add('overview', 'Ingen canonical-tagg hittades', 'Granska om sidan bör ange vilken URL som är huvudversionen.');
  if (page.canonicalCount > 1) add('overview', 'Flera canonical-taggar', 'Kontrollera vilken URL som ska vara huvudversionen.');
  if (page.canonical.some(item => !item.url || !item.inHead)) add('overview', 'Canonical behöver granskas', 'En canonical saknar giltig HTTP(S)-adress eller ligger utanför sidans head.');
  const withoutHash = url => url.split('#')[0];
  if (page.canonical.some(item => item.url && withoutHash(item.url) !== withoutHash(page.url))) {
    add('overview', 'Canonical pekar på en annan URL', 'Kontrollera att det är avsiktligt.');
  }
  if (page.robots.some(item => /(?:^|[\s,])(?:noindex|none)(?=$|[\s,])/i.test(item.value))) {
    add('overview', 'En robots-tagg innehåller noindex eller none', 'Kontrollera att regeln är avsiktlig. Se taggens namn och innehåll under Sidinformation.');
  }
  if (!page.lang) add('overview', 'Sidans språk saknas i HTML', 'Ange ett språk på html-elementet, till exempel sv.');
  if (page.headings.counts[0] !== 1) add('headings', page.headings.counts[0] ? 'Flera H1-rubriker' : 'Ingen H1-rubrik', 'Granska vilken rubrik som beskriver sidans huvudämne.');
  if (page.headings.jumps) add('headings', 'Rubriknivåer hoppas över', 'Kontrollera ordningen, till exempel om en H3 följer direkt efter en H1.');
  if (page.headings.empty) add('headings', 'Tomma rubriker hittades', 'Kontrollera om de går att ta bort eller behöver text.');
  const malformed = page.schema.rows.filter(row => row.state === 'syntax' || row.state === 'shape').length;
  if (malformed) add('schema', `${malformed} JSON-LD-block med fel`, 'Öppna Schema för att se vilka block som behöver rättas.', 'error');
  if (page.schema.rows.some(row => row.state === 'untyped')) add('schema', 'JSON-LD utan @type', 'Granska vilka objekt det här blocket ska beskriva.');
  if (page.images.missing) add('images', `${page.images.missing} ${page.images.missing === 1 ? 'bild saknar' : 'bilder saknar'} alt-attribut`, 'Lägg till beskrivande alternativtext för bilder som förmedlar information.');
  if (page.links.noAnchor) add('links', `${page.links.noAnchor} ${page.links.noAnchor === 1 ? 'länk saknar' : 'länkar saknar'} tydlig länktext`, 'Kontrollera länkar med tom text eller bilder utan alternativtext.');
  return findings;
}

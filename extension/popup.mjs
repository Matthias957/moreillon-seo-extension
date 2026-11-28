import { auditFindings, readPage } from './audit-data.mjs';
import { inspectPage } from './active-page.mjs';

const panel = document.getElementById('audit-panel');
const releasePanel = document.getElementById('release-panel');
const status = document.getElementById('scan-status');
const url = document.getElementById('current-url');
const refresh = document.getElementById('refresh');
const nav = document.getElementById('sections');
const save = document.getElementById('save-audit');
let page;
let activeSection = 'overview';

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function definitions(entries) {
  const list = element('dl', undefined, 'definition');
  for (const [name, value] of entries) {
    const row = element('div');
    row.append(element('dt', name), element('dd', value || 'Saknas'));
    list.append(row);
  }
  return list;
}

function table(headers, rows) {
  const grid = element('table', undefined, 'inventory');
  const head = grid.createTHead().insertRow();
  for (const header of headers) {
    const cell = element('th', header);
    cell.scope = 'col';
    head.append(cell);
  }
  const body = grid.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    for (const value of values) row.insertCell().textContent = value;
  }
  return grid;
}

function counts(labels) {
  const summary = element('div', undefined, 'counts');
  for (const label of labels) summary.append(element('span', label));
  return summary;
}

function limitNotice(data) {
  return data.total > data.rows.length
    ? element('p', `Listan visar ${data.rows.length} av ${data.total} poster.`, 'muted')
    : '';
}

function pageFindings() {
  const findings = auditFindings(page);
  panel.append(element('h2', 'Att kontrollera'));
  if (!findings.length) {
    panel.append(element('p', 'Inget att kontrollera i de grundläggande testerna.'));
    return;
  }
  const list = element('ul', undefined, 'findings');
  for (const finding of findings) {
    const row = element('li');
    const text = element('div');
    text.append(element('h3', finding.title), element('p', finding.description));
    row.append(element('span', finding.severity === 'error' ? 'Fel' : 'Granska', 'cue'), text);
    if (finding.section !== 'overview') {
      const show = element('button', 'Visa', 'secondary');
      show.type = 'button';
      show.setAttribute('aria-label', `Visa: ${finding.title}`);
      show.addEventListener('click', () => selectSection(finding.section, true));
      row.append(show);
    }
    list.append(row);
  }
  panel.append(list);
}

function overview() {
  const metadata = items => items.map(item => {
    const value = item.value ? `${item.value} (${[...item.value].length} tecken)` : 'Tom';
    return item.inHead ? value : `${value} · utanför head`;
  }).join('\n');
  panel.append(element('h2', 'Sidinformation'), definitions([
    ['Sidtitel', metadata(page.titles)],
    ['Metabeskrivning', metadata(page.descriptions)],
    ['Canonical', page.canonical.map(item => item.url || item.raw || 'Tom adress').join('\n')],
    ['Robots-meta', page.robots.map(item => `${item.key}: ${item.value || 'Tom'}`).join('\n')],
    ['Sidans språk', page.lang],
  ]));
  const references = element('p', undefined, 'toolbar');
  for (const [name, pathname] of [['robots.txt','/robots.txt'], ['sitemap.xml','/sitemap.xml']]) {
    const link = element('a', name);
    link.href = new URL(pathname, page.origin).href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    references.append(link);
  }
  panel.append(references);
  pageFindings();
}

function headings() {
  const data = page.headings;
  panel.append(element('h2', 'Rubriker i sidans ordning'),
    counts(data.counts.map((count, index) => `H${index + 1} · ${count}`)),
    limitNotice(data));
  if (!data.total) {
    panel.append(element('p', 'Inga H1–H6-rubriker hittades.'));
    return;
  }
  const outline = element('ol', undefined, 'heading-outline');
  for (const {level, text} of data.rows) {
    const row = element('li');
    row.style.setProperty('--indent', level - 1);
    row.append(element('b', `H${level}`), element('span', text || '(Tom rubrik)'));
    outline.append(row);
  }
  panel.append(outline);
}

function schema() {
  const data = page.schema;
  panel.append(element('h2', 'Strukturerade data'),
    element('p', 'JSON-LD kontrolleras för syntax och visar hittade typer. Googles krav för utökade sökresultat kontrolleras separat.', 'muted'),
    counts([`${data.total} JSON-LD-block`, `${data.microdata.length} Microdata-typer`, `${data.rdfa.length} RDFa-typer`]),
    limitNotice(data));
  if (!data.total && !data.microdata.length && !data.rdfa.length) {
    panel.append(element('p', 'Ingen strukturerad data hittades.'));
  }
  const labels = {
    ok: 'Giltig JSON-syntax', syntax: 'Ogiltig JSON-syntax', shape: 'Förväntade ett JSON-objekt eller en lista',
    untyped: 'Giltig syntax, @type saknas', limited: 'Blocket är större än gränsen för granskning',
  };
  data.rows.forEach((row, index) => {
    const details = element('details');
    details.append(element('summary', `Block ${index + 1} · ${labels[row.state]}${row.types.length ? ` · ${row.types.join(', ')}` : ''}`));
    if (row.preview) details.append(element('pre', row.preview));
    if (row.truncated) details.append(element('p', 'Förhandsvisningen är förkortad.', 'muted'));
    panel.append(details);
  });
  if (data.microdata.length) panel.append(element('h3', 'Microdata'), element('p', data.microdata.join(', ')));
  if (data.rdfa.length) panel.append(element('h3', 'RDFa'), element('p', data.rdfa.join(', ')));
}

function filterList(data, options, headers, row) {
  const controls = element('div', undefined, 'toolbar');
  const label = element('label', 'Visa');
  const select = element('select');
  select.id = 'item-filter';
  label.htmlFor = select.id;
  options.forEach(([label], index) => {
    const option = element('option', label);
    option.value = String(index);
    select.append(option);
  });
  controls.append(label, select);
  const results = element('div');
  function draw() {
    const [, matches] = options[Number(select.value)];
    const rows = data.rows.filter(matches);
    results.replaceChildren(rows.length ? table(headers, rows.map(row)) : element('p', 'Inga träffar i listan.'));
  }
  select.addEventListener('change', draw);
  draw();
  panel.append(controls, limitNotice(data), results);
}

function links() {
  const data = page.links;
  panel.append(element('h2', 'Länkar'), counts([
    `${data.total} länkar`, `${data.internal} interna`, `${data.external} externa`, `${data.nofollow} nofollow`, `${data.noAnchor} utan länktext`,
  ]));
  filterList(data, [['Alla länkar', () => true], ['Interna', link => link.kind === 'internal'],
    ['Externa', link => link.kind === 'external'], ['Nofollow', link => link.rel.includes('nofollow')],
    ['Utan länktext', link => !link.anchor]],
  ['Länktext', 'Adress', 'Typ och rel'], item => [item.anchor || 'Saknas', item.url || 'Tom adress',
    [({internal: 'Intern', external: 'Extern', other: 'Övrig'})[item.kind], ...item.rel].join(' · ')]);
}

function images() {
  const data = page.images;
  panel.append(element('h2', 'Bilder'), counts([
    `${data.total} bilder`, `${data.missing} utan alt-attribut`, `${data.empty} med tom alt-text`,
  ]), element('p', 'Tom alt-text kan vara rätt för dekorativa bilder.', 'muted'));
  filterList(data, [['Alla bilder', () => true], ['Saknar alt-attribut', img => img.alt === null], ['Tom alt-text', img => img.alt === '']],
    ['Alt-text', 'Bildadress'], image => [image.alt === null ? 'Attribut saknas' : image.alt || '(Tom)', image.url || 'Saknas']);
}

function social() {
  panel.append(element('h2', 'Open Graph och X'));
  panel.append(page.social.total
    ? table(['Tagg', 'Värde'], page.social.rows.map(({key, value}) => [key, value || 'Tom']))
    : element('p', 'Inga Open Graph- eller X-taggar hittades.'));
  panel.append(limitNotice(page.social), element('h2', 'Språkversioner (hreflang)'));
  panel.append(page.alternates.total
    ? table(['Språk', 'Adress'], page.alternates.rows.map(({language, url, raw}) => [language || 'Saknas', url || raw || 'Saknas']))
    : element('p', 'Inga hreflang-taggar hittades.'));
  panel.append(limitNotice(page.alternates));
}

const sections = {overview, headings, schema, links, images, social};

function selectSection(section, focus = false) {
  activeSection = section;
  for (const button of nav.querySelectorAll('[data-section]')) {
    const selected = button.dataset.section === section;
    button.setAttribute('aria-pressed', String(selected));
    if (focus && selected) button.focus();
  }
  releasePanel.hidden = section !== 'release';
  panel.hidden = section === 'release';
  panel.replaceChildren();
  if (page && sections[section]) sections[section]();
}

async function scan() {
  page = undefined;
  save.disabled = true;
  refresh.disabled = true;
  nav.hidden = true;
  url.textContent = '';
  status.classList.remove('error');
  status.textContent = 'Läser den öppna sidan …';
  selectSection(activeSection);
  try {
    page = await inspectPage(readPage);
    url.textContent = page.url;
    status.textContent = '';
    save.disabled = false;
    nav.hidden = false;
    selectSection(activeSection);
  } catch (error) {
    status.classList.add('error');
    status.textContent = error.message;
    releasePanel.hidden = true;
  } finally {
    refresh.disabled = false;
  }
}

nav.addEventListener('click', event => {
  const button = event.target.closest('[data-section]');
  if (button) selectSection(button.dataset.section);
});
refresh.addEventListener('click', scan);
save.addEventListener('click', () => {
  if (!page) return;
  const summary = {
    url: page.url,
    savedAt: new Date().toISOString(),
    scope: 'Renderad HTML i den öppna fliken',
    findings: auditFindings(page),
    page,
  };
  const file = new Blob([JSON.stringify(summary, null, 2)], {type: 'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'moreillon-seo-rapport.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
});
await scan();

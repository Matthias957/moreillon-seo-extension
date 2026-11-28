import { captureRelease, compareRelease } from './release-data.mjs';
import { inspectPage } from './active-page.mjs';

const key = 'releaseBaseline';
const get = id => document.getElementById(`release-${id}`);
const status = get('status');
let baseline;
let report = null;

function refreshButtons(busy = false) {
  get('save').disabled = busy;
  get('compare').disabled = busy || !baseline;
  get('clear').disabled = busy || !baseline;
  get('save').textContent = baseline ? 'Ersätt sparad sida' : 'Spara före-versionen';
  get('baseline').textContent = baseline ? `Sparad sida: ${baseline.url}` : 'Du har ingen sparad sida än.';
}

function resetReport() {
  report = null;
  get('results').replaceChildren();
  get('export').hidden = true;
}

function run(action) {
  return async () => {
    refreshButtons(true);
    status.textContent = '';
    resetReport();
    try {
      await action();
    } catch (error) {
      status.textContent = `Kontrollen gick inte att slutföra. ${error.message}`;
    } finally {
      refreshButtons();
    }
  };
}

function output(values) {
  return values.filter(Boolean).join('\n\n') || 'Saknas';
}

function changeCard(change) {
  const card = document.createElement('article');
  card.className = 'release-change';
  const heading = document.createElement('h3');
  heading.textContent = change.label;
  card.append(heading);
  if (change.unavailable) {
    const note = document.createElement('p');
    note.textContent = 'Fältet kunde inte jämföras. Sidans huvudinnehåll saknar markering eller så överskred fältet gränsen för vad som sparas.';
    card.append(note);
    return card;
  }
  const pair = document.createElement('dl');
  pair.className = 'release-pair';
  for (const [label, values] of [['Före', change.before], ['Efter', change.after]]) {
    const group = document.createElement('div');
    const term = document.createElement('dt');
    term.textContent = label;
    const detail = document.createElement('dd');
    const value = document.createElement('pre');
    value.textContent = output(values);
    detail.append(value);
    group.append(term, detail);
    pair.append(group);
  }
  card.append(pair);
  return card;
}

get('save').addEventListener('click', run(async () => {
  const captureResult = await inspectPage(captureRelease);
  await chrome.storage.local.set({[key]: captureResult});
  baseline = captureResult;
  status.textContent = 'Före-versionen är sparad.';
}));

get('compare').addEventListener('click', run(async () => {
  const current = await inspectPage(captureRelease);
  const changes = compareRelease(baseline, current);
  const count = changes.filter(change => !change.unavailable).length;
  const unavailable = changes.length - count;
  status.textContent = `${count} fält ändrades${unavailable ? ` · ${unavailable} gick inte att jämföra` : ''}. Nuvarande sida: ${current.url}`;
  get('results').append(...changes.map(changeCard));
  report = {before: baseline, after: current, changes};
  get('export').hidden = false;
}));

get('clear').addEventListener('click', run(async () => {
  await chrome.storage.local.remove(key);
  baseline = undefined;
  status.textContent = 'Den sparade sidan har tagits bort.';
}));

get('export').addEventListener('click', () => {
  if (!report) return;
  const blob = new Blob([JSON.stringify(report, null, 2)], {type: 'application/json'});
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'moreillon-seo-jamforelse.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
});

try {
  baseline = (await chrome.storage.local.get(key))[key];
  refreshButtons();
} catch (error) {
  status.textContent = `Det gick inte att läsa webbläsarens lokala lagring. ${error.message}`;
}

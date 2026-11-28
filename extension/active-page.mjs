export async function inspectPage(collect) {
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  if (tab?.id == null || (tab.url && !/^https?:\/\//i.test(tab.url))) {
    throw new Error('Öppna en vanlig webbsida i webbläsaren och klicka på Moreillons ikon där.');
  }

  try {
    const [capture] = await chrome.scripting.executeScript({target: {tabId: tab.id}, func: collect});
    if (capture?.result) return capture.result;
  } catch (error) {
    console.debug('Moreillon: kunde inte läsa den öppna fliken', error.message);
  }
  throw new Error('Tillägget får inte läsa den här fliken. Öppna en vanlig webbsida och klicka på tilläggets ikon igen.');
}

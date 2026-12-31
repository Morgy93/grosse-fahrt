/**
 * Spielt den fertigen Bau in echten Browsern an, so wie es ein Mensch täte:
 * nur über das, was auf dem Bildschirm steht.
 *
 *   npm run build && node tools/e2e.ts [Fälle] [Adresse]
 *   node tools/e2e.ts webkit-handy,firefox https://…
 */
import { mkdirSync } from 'node:fs';
import { chromium, firefox, webkit, type BrowserContextOptions, type BrowserType, type Locator, type Page } from 'playwright-core';
import { preview } from 'vite';

const FAELLE: Record<string, { type: BrowserType; args?: string[]; view: BrowserContextOptions; nur?: string }> = {
  chromium: { type: chromium, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], view: { viewport: { width: 1440, height: 900 } } },
  'chromium-handy': { type: chromium, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], view: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, colorScheme: 'dark' } },
  firefox: { type: firefox, view: { viewport: { width: 1280, height: 800 }, colorScheme: 'dark' } },
  webkit: { type: webkit, view: { viewport: { width: 1366, height: 820 } } },
  'webkit-handy': { type: webkit, view: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
  // Wenig Höhe: Hier lag der Knopf zum Ablegen einmal außerhalb des Bildes.
  'firefox-laptop': { type: firefox, view: { viewport: { width: 1280, height: 600 } }, nur: 'Handel' },
  'webkit-quer': { type: webkit, view: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, nur: 'Handel' },
};
const OUT = 'tools/out';
/** Meldungen, für die das Spiel nichts kann. */
const HARMLOS = /WebGL warning|WebGL context was lost|GPU stall|bounce tracker|microtasks on this page|ResizeObserver loop/;

interface Blick {
  page: Page;
  note: (t: string) => void;
  need: (ok: boolean, what: string) => void;
  bild: (n: string) => Promise<unknown>;
  breit: (wo: string) => Promise<void>;
  knopf: (text: string | RegExp) => Locator;
  datum: () => Promise<string>;
  kasse: () => Promise<string>;
}

/** Von der Gründung über die ersten Monate bis zum geladenen Spielstand. */
async function reederei({ page, note, need, bild, breit, knopf, datum, kasse }: Blick): Promise<void> {
  need((await page.locator('h1').innerText()) === 'Große Fahrt', 'Titel fehlt');
  await page.waitForTimeout(700);
  await breit('Titel');
  await bild('1-titel');
  note('Titelbild steht');

  await knopf(/^Neue Reederei/).click();
  await breit('Gründung');
  await knopf('Reederei gründen').click();
  await knopf('An die Arbeit').click();
  await page.locator('.ziel').first().waitFor();
  note(`Gegründet, ${await datum()}, ${await kasse()}`);

  await page.locator('.ziel').first().click();
  const los = page.locator('[data-tour=ablegen]');
  need(await los.isEnabled(), 'Ablegen ist nicht möglich');
  await bild('2-order');
  const vorher = await datum();
  await los.click();
  await page.waitForFunction((d) => document.querySelector('.uhr time')?.textContent?.trim() !== d, vorher);
  note(`Abgelegt, die Zeit läuft: ${await datum()}`);

  const f = await spielen(page, 9);
  note(`${f.orders} weitere Fahrten und ${f.dialoge} Fenster, jetzt ${await datum()}, ${await kasse()}`);
  need(f.orders >= 3, 'Kaum Fahrten zustande gekommen');
  await bild('3-spaeter');

  let blaetter = 0;
  for (const blatt of ['Flotte', /markt$/i, 'Fracht', 'Kontor', 'Chronik']) {
    await aufraeumen(page);
    await page.getByRole('navigation', { name: 'Bereiche' }).filter({ visible: true }).getByRole('button', { name: blatt }).click();
    const tabs = page.getByRole('tab');
    const n = await tabs.count();
    for (let i = 0; i < Math.max(1, n); i++) {
      if (n) await tabs.nth(i).click();
      await page.waitForTimeout(50);
      await breit(`${blatt} ${i}`);
      blaetter++;
    }
  }
  await knopf('Zurück zur Karte').click();
  note(`${blaetter} Blätter durchgesehen`);

  const stand = await kasse();
  await knopf('Menü').click();
  await knopf('Zum Titelbild').click();
  await knopf(/^Weiterfahren/).click();
  await page.locator('.uhr time').waitFor();
  need((await kasse()) === stand, `Nach dem Laden ${await kasse()} statt ${stand}`);
  note('Gesichert und wieder geladen');
}

/** Ein Szenario mit fertiger Flotte, dazu der Blick auf See. */
async function szenario({ page, note, bild, breit, knopf, datum, kasse }: Blick): Promise<void> {
  await knopf(/^Szenarien/).click();
  await page.locator('[aria-expanded]').nth(3).click();
  await breit('Szenarien');
  await knopf('Antreten').click();
  await knopf('An die Arbeit').click();
  const s = await spielen(page, 7);
  note(`Szenario: ${s.orders} Fahrten, ${await datum()}, ${await kasse()}`);
  await bild('4-szenario');
  await aufraeumen(page);
  const bereich = (b: string): Promise<void> => page.getByRole('navigation', { name: 'Bereiche' }).filter({ visible: true }).getByRole('button', { name: b }).click();
  const unterwegs = page.locator('.bogen tr[role=button]').filter({ hasText: /Nach .+, noch/ });
  await bereich('Flotte');
  // Manchmal liegen gerade alle Schiffe im Hafen. Dann geht es noch einen Moment weiter.
  for (let i = 0; i < 8 && !(await unterwegs.count()); i++) {
    await bereich('Karte');
    await spielen(page, 1);
    await aufraeumen(page);
    await bereich('Flotte');
  }
  await unterwegs.first().click();
  await knopf('Auf See ansehen').click();
  await knopf('Zurück zur Karte').waitFor();
  await page.waitForTimeout(1500);
  await bild('5-auf-see');
  await knopf('Zurück zur Karte').click();
  note('Auf See gewesen');
}

/** Der Einstieg mit eigener Ware: einkaufen, hinfahren, verkaufen, nachschlagen. */
async function handel({ page, note, need, bild, breit, knopf, datum, kasse }: Blick): Promise<void> {
  await knopf(/^Auf eigene Rechnung/).click();
  await breit('Auf eigene Rechnung');
  await bild('6-einstieg');
  await knopf('Leinen los').click();
  await page.locator('dialog .haupt').click();
  const erste = page.locator('.kopfzeile').first();
  await erste.waitFor();
  await breit('Warenliste');
  const anfang = await kasse();
  if ((await erste.getAttribute('aria-expanded')) !== 'true') await erste.click();
  const los = page.locator('[data-tour=ablegen]');
  need(await los.isEnabled(), 'Mit eigener Ware ist kein Ablegen möglich');
  await page.waitForTimeout(400);
  await bild('7-einkauf');
  await los.click();
  await page.waitForFunction((k) => document.querySelector('.leiste .kasse')?.textContent?.trim() !== k, anfang);
  note(`Eingekauft und abgelegt, Kasse von ${anfang} auf ${await kasse()}`);

  const verkaufen = page.getByRole('button', { name: /^(Alles verkaufen|Verkaufen)/ }).first();
  const vor = page.getByRole('button', { name: 'Weiter bis zur nächsten Order' });
  for (let i = 0; i < 120 && !(await verkaufen.isVisible()); i++) {
    await aufraeumen(page, false);
    if ((await vor.getAttribute('aria-pressed')) !== 'true') await vor.click();
    await page.waitForTimeout(100);
  }
  await aufraeumen(page);
  await bild('8-verkauf');
  const leer = await kasse();
  await verkaufen.click();
  await page.waitForFunction((k) => document.querySelector('.leiste .kasse')?.textContent?.trim() !== k, leer);
  note(`Verkauft am ${await datum()}, Kasse von ${leer} auf ${await kasse()}`);

  await aufraeumen(page);
  await page.getByRole('navigation', { name: 'Bereiche' }).filter({ visible: true }).getByRole('button', { name: 'Chronik' }).click();
  await page.getByRole('tab', { name: 'Waren' }).click();
  for (const teil of ['Häfen', 'Schiffe', 'Waren']) {
    await page.getByRole('radio', { name: teil, exact: true }).click();
    await breit(`Verzeichnis ${teil}`);
    need((await page.locator('.bogen tbody tr, .bogen .schiffe li').count()) > 5, `Verzeichnis ${teil} ist leer`);
  }
  await page.locator('.bogen tbody button').first().click();
  await page.waitForTimeout(500);
  await breit('Warenkarte');
  await bild('9-warenkarte');
  note('Im Verzeichnis nachgeschlagen und auf der Karte gezeigt');
}

async function lauf(name: string, url: string): Promise<{ name: string; ok: boolean; log: string[] }> {
  const fall = FAELLE[name];
  const log: string[] = [];
  const mist: string[] = [];
  let ok = true;
  const browser = await fall.type.launch(fall.args ? { args: fall.args } : {});
  const begin = Date.now();
  const note = (t: string): void => void log.push(`${((Date.now() - begin) / 1000).toFixed(1).padStart(5)} s  ${t}`);
  const einer = async (was: string, teil: (b: Blick) => Promise<void>): Promise<void> => {
    const page = await (await browser.newContext(fall.view)).newPage();
    page.setDefaultTimeout(9000);
    page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && !HARMLOS.test(m.text()) && mist.push(`${m.type()}: ${m.text().slice(0, 240)}`));
    page.on('pageerror', (e) => !HARMLOS.test(e.message) && mist.push(`Ausnahme: ${e.message}`));
    page.on('response', (r) => r.status() >= 400 && mist.push(`${r.status()} ${r.url()}`));
    const need = (gut: boolean, what: string): void => {
      if (!gut) throw new Error(what);
    };
    const text = async (sel: string): Promise<string> => (await page.locator(sel).innerText()).trim();
    try {
      await page.goto(url);
      await page.locator('h1').waitFor();
      await teil({
        page, note, need,
        bild: (n) => page.screenshot({ path: `${OUT}/${name}-${n}.png` }),
        breit: async (wo) => {
          const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          need(over <= 1, `${wo}: Die Seite ist ${over} Punkte zu breit`);
        },
        knopf: (t) => page.getByRole('button', { name: t }),
        datum: () => text('.uhr time'),
        kasse: () => text('.leiste .kasse'),
      });
    } catch (e) {
      ok = false;
      note(`ABBRUCH ${was}: ${(e as Error).message.split('\n').slice(0, 3).join(' ')}`);
      await page.screenshot({ path: `${OUT}/${name}-fehler-${was}.png` }).catch(() => {});
    }
  };
  const teile = { Reederei: reederei, Szenario: szenario, Handel: handel };
  await Promise.all(Object.entries(teile).filter(([was]) => !fall.nur || fall.nur === was).map(([was, teil]) => einer(was, teil)));
  for (const m of [...new Set(mist)].slice(0, 12)) note(`KONSOLE ${m}`);
  await browser.close();
  return { name, ok: ok && !mist.length, log };
}

/** Hält die Zeit an und schließt alles, was sich vor die Karte geschoben hat. */
async function aufraeumen(page: Page, halt = true): Promise<number> {
  let n = 0;
  if (halt) await page.evaluate(() => document.querySelector<HTMLButtonElement>('.gang button')?.click());
  for (; n < 12; n++) {
    const done = await page.evaluate(() => {
      const d = [...document.querySelectorAll('dialog')].findLast((x) => x.open);
      if (!d) return true;
      const b = d.querySelector<HTMLButtonElement>('.knopf.haupt:not(:disabled)') ?? d.querySelector<HTMLButtonElement>('.eilig') ?? [...d.querySelectorAll('button')].find((x) => !x.disabled && x.getAttribute('aria-label') !== 'Schließen');
      b?.click();
      return false;
    });
    if (done) break;
    await page.waitForTimeout(90);
  }
  return n;
}

/** Fährt nach Almas Rat und spult dazwischen vor. */
async function spielen(page: Page, seconds: number): Promise<{ orders: number; dialoge: number }> {
  const end = Date.now() + seconds * 1000;
  let orders = 0;
  let dialoge = 0;
  while (Date.now() < end) {
    dialoge += await aufraeumen(page, false);
    const did = await page.evaluate(() => {
      // Eigene Ware, zu der die Kapitäne raten, muss am Ziel auch wieder von Bord.
      const verkauf = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => /^(Alles verkaufen|Auf Vertrag liefern)/.test(b.textContent ?? '') && !b.disabled);
      if (verkauf) {
        verkauf.click();
        return 'verkauft';
      }
      const los = document.querySelector<HTMLButtonElement>('[data-tour=ablegen]');
      if (los && !los.disabled) {
        los.click();
        return 'ab';
      }
      const rat = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'So machen wir es' && !b.disabled) ?? document.querySelector<HTMLButtonElement>('.ziel');
      if (los && rat) {
        rat.click();
        return 'rat';
      }
      const warten = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Warten');
      if (warten) {
        warten.click();
        return 'warten';
      }
      const vor = document.querySelector<HTMLButtonElement>('[aria-label="Weiter bis zur nächsten Order"]');
      if (vor && vor.getAttribute('aria-pressed') !== 'true') vor.click();
      return '';
    });
    if (did === 'ab') orders++;
    await page.waitForTimeout(110);
  }
  return { orders, dialoge };
}

mkdirSync(OUT, { recursive: true });
const wahl = process.argv[2]?.split(',') ?? Object.keys(FAELLE);
const fremd = process.argv[3];
const server = fremd ? null : await preview({ preview: { port: 4180 }, logLevel: 'warn' });
const url = fremd ?? server!.resolvedUrls!.local[0];
// Mehr als vier Browser zugleich bremsen sich so aus, dass schon das Titelbild zu lange braucht.
const alle: Awaited<ReturnType<typeof lauf>>[] = [];
const offen = wahl.map((n, i) => ({ n, i }));
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let x; (x = offen.shift()); ) alle[x.i] = await lauf(x.n, url);
}));
for (const r of alle) console.log(`\n${r.ok ? 'GUT   ' : 'FEHLER'} ${r.name}\n${r.log.join('\n')}`);
await server?.close();
process.exit(alle.every((r) => r.ok) ? 0 : 1);

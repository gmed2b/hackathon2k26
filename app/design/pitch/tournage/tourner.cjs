// Tournage de la démo de l'atelier : Playwright pilote l'atelier (copie isolée, port 5181), un faux curseur montre
// les gestes, le screencast CDP capture chaque image en 1920×1080. Sortie : images/ + images.json + reperes.json.
const { chromium } = require('/Users/med/Developer/university/hackathon2k26/app/front/node_modules/playwright');
const fs = require('fs');
const D = '/private/tmp/claude-501/s/480088509544/scratchpad/tournage/prise/';
fs.rmSync(D, { recursive: true, force: true }); fs.mkdirSync(D + 'images', { recursive: true });

const CURSEUR = `
(() => {
  const Z = 1.3333;
  const c = document.createElement('div'); c.id = '__curseur';
  c.innerHTML = '<svg width="26" height="32" viewBox="0 0 26 32"><path d="M2 2 L2 26 L8.5 20 L13 30 L17 28 L12.5 18.5 L21 18.5 Z" fill="#111" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';
  Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 2147483647, pointerEvents: 'none', transform: 'translate(-100px,-100px)', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,.35))' });
  const st = document.createElement('style');
  st.textContent = '@keyframes __onde{from{transform:translate(-50%,-50%) scale(.2);opacity:.9}to{transform:translate(-50%,-50%) scale(1);opacity:0}}' +
    '.__onde{position:fixed;width:56px;height:56px;border-radius:50%;background:rgba(255,237,0,.55);border:2px solid #252B6A;pointer-events:none;z-index:2147483646;animation:__onde .55s ease-out forwards}';
  const poser = () => { document.documentElement.appendChild(c); document.documentElement.appendChild(st); };
  if (document.body) poser(); else addEventListener('DOMContentLoaded', poser);
  addEventListener('mousemove', e => { c.style.transform = 'translate(' + (e.clientX / Z - 2) + 'px,' + (e.clientY / Z - 2) + 'px)'; }, true);
  addEventListener('mousedown', e => { const o = document.createElement('div'); o.className = '__onde'; o.style.left = e.clientX / Z + 'px'; o.style.top = e.clientY / Z + 'px'; document.documentElement.appendChild(o); setTimeout(() => o.remove(), 700); }, true);
})();`;

(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 } });
  // L'atelier est mis en page pour 1440 px : zoom CSS 4/3, rendu net en 1920×1080.
  await ctx.addInitScript(() => { const z = () => { document.documentElement.style.zoom = '1.3333'; }; if (document.documentElement) z(); document.addEventListener('DOMContentLoaded', z); });
  await ctx.addInitScript(CURSEUR);
  const p = await ctx.newPage();
  // Préparation hors champ : nom de l'auteur, puis la flotte chargée.
  await p.goto('http://localhost:5181/');
  await p.getByPlaceholder('à renseigner').fill('Mehdi');
  await p.waitForSelector('text=Mega Serena');
  await p.waitForTimeout(1200);

  const cdp = await ctx.newCDPSession(p);
  const images = []; let t0 = null;
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const t = metadata.timestamp; if (t0 === null) t0 = t;
    const nom = String(images.length).padStart(5, '0') + '.jpg';
    fs.writeFileSync(D + 'images/' + nom, Buffer.from(data, 'base64'));
    images.push({ nom, t: t - t0 });
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  });
  const debut = Date.now();
  const reperes = [];
  const repere = (nom) => { reperes.push({ nom, t: (Date.now() - debut) / 1000 }); console.log('▶', nom, ((Date.now() - debut) / 1000).toFixed(1)); };

  let pos = { x: 960, y: 800 };
  const aller = async (x, y, ms = 650) => {
    const n = Math.max(12, Math.round(ms / 16)); const a = { ...pos };
    for (let i = 1; i <= n; i++) { const k = i / n; const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; await p.mouse.move(a.x + (x - a.x) * e, a.y + (y - a.y) * e); await p.waitForTimeout(16); }
    pos = { x, y };
  };
  const centre = async (loc) => { await loc.scrollIntoViewIfNeeded(); const r = await loc.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  const cliquer = async (loc, ms) => { const [x, y] = await centre(loc); await aller(x, y, ms); await p.waitForTimeout(140); await p.mouse.down(); await p.waitForTimeout(70); await p.mouse.up(); await p.waitForTimeout(200); };
  const cliquerXY = async (x, y, ms) => { await aller(x, y, ms); await p.waitForTimeout(140); await p.mouse.down(); await p.waitForTimeout(70); await p.mouse.up(); await p.waitForTimeout(200); };
  const taper = async (texte, delai = 75) => { await p.keyboard.type(texte, { delay: delai }); };
  const pause = (s) => p.waitForTimeout(s * 1000);

  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  await p.mouse.move(pos.x, pos.y);
  try {
    // 1. La flotte
    repere('flotte'); await pause(2.2);
    await aller(1333, 373, 900); await pause(1.4);
    await cliquer(p.getByRole('button', { name: 'Ouvrir le plan' }).nth(1));
    await p.waitForSelector('.couche-unites [data-id]', { timeout: 20000 }); await pause(1.2);

    // 2. Un pont, une cabine
    repere('plan'); await cliquer(p.getByRole('option', { name: 'Pont 8' })); await pause(1.4);
    const recherche = p.getByPlaceholder('Cabine 7457, repère 7A, Dolce Vita…');
    await cliquer(recherche); await taper('8466'); await pause(0.7);
    await p.keyboard.press('Enter'); repere('cabine'); await pause(1.6);
    await aller(1627, 400, 800); await pause(1.0); await aller(1653, 787, 900); await pause(1.6);

    // 3. Un repère QR
    repere('qr'); await cliquer(p.getByText('Repère QR', { exact: true })); await pause(0.8);
    const coursive = await p.$eval('[data-id="MSE:unit:p8-coursive-babord-arriere"]', e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const cab = await p.$eval('[data-id="MSE:unit:cabine-8466"]', e => { const r = e.getBoundingClientRect(); return { x: r.x, w: r.width }; });
    await cliquerXY(cab.x + cab.w / 2, coursive.y + coursive.h / 2, 900); await pause(1.0);
    const code = p.locator('label:has-text("Code affiché") input');
    await cliquer(code); await p.keyboard.press('ControlOrMeta+a'); await taper('8J', 120); await pause(0.8);
    await cliquer(p.getByRole('button', { name: 'Créer' })); await pause(1.8);

    // 4. Les contrôles
    repere('controles'); await cliquer(p.getByRole('tab', { name: /Contrôles/ })); await pause(3.2);

    // 5. Publier
    repere('publier'); await cliquer(p.getByRole('tab', { name: 'Publier' })); await pause(2.4);
    await cliquer(p.getByPlaceholder('Ce qui change pour l’équipage et les passagers'));
    await taper('Nouveau repère QR 8J, coursive bâbord arrière du pont 8.', 45); await pause(0.6);
    await cliquer(p.getByRole('button', { name: /Publier la version/ })); repere('publie'); await pause(3.0);

    // 6. Exploitation : un ascenseur en panne
    repere('exploitation'); await cliquer(p.getByRole('tab', { name: 'Exploitation' })); await pause(1.2);
    const liaison = p.locator('label:has-text("Liaison") select');
    await aller(...(await centre(liaison)), 700); await liaison.selectOption({ label: 'Ascenseur milieu (rouge)' }); await pause(0.8);
    await cliquer(p.getByPlaceholder('Panne, maintenance…')); await taper('Panne'); await pause(0.5);
    await cliquer(p.getByRole('button', { name: 'Fermer aujourd’hui' })); repere('ferme'); await pause(2.2);
    await cliquer(p.getByRole('button', { name: 'Ouvrir l’itinéraire de test' })); await pause(1.0);

    // 7. L'itinéraire recalculé
    repere('itineraire');
    await cliquer(p.getByPlaceholder('Garage 5C-5D, repère 7A…')); await taper('7A'); await pause(0.3);
    await cliquer(p.getByPlaceholder('8466, Dolce Vita…')); await taper('8232'); await pause(0.3);
    await cliquer(p.getByText('Personne à mobilité réduite (sans marche)')); await pause(0.4);
    await cliquer(p.getByRole('button', { name: 'Calculer l’itinéraire' })); repere('trajet'); await pause(4.5);
    await aller(267, 747, 900); await pause(3.0);
    repere('fin');
  } catch (e) {
    console.log('ERREUR', e.message.split('\n')[0]);
    await p.screenshot({ path: D + 'erreur.png' });
  }
  await cdp.send('Page.stopScreencast');
  await p.waitForTimeout(300);
  fs.writeFileSync(D + 'images.json', JSON.stringify(images));
  fs.writeFileSync(D + 'reperes.json', JSON.stringify(reperes, null, 1));
  console.log('images', images.length, 'durée', images.at(-1)?.t.toFixed(1));
  await b.close();
})();

/**
 * Pipeline d'import des plans d'un navire.
 *
 *   npm run import:ship -- MSE
 *
 * Entrée  : data-sources/ships/<CODE>/manifest.json (+ SVG originaux, jamais modifiés)
 * Sorties : public/module/ships/<code>/*.svg       copies à l'identique (hash vérifié)
 *           src/data/ships/<code>/plan.generated.json  index des cabines (bbox, zone, côté…)
 *           docs/rapport-correspondances-<code>.md     rapprochement API ↔ plans
 *           artifacts/reports/correspondances-<code>.json
 *
 * Aucune correspondance n'est fabriquée : un numéro est rattaché à un plan
 * uniquement si `data-name` et le texte du groupe portent le même numéro.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import {
  apply, bboxOf, hasCurves, IDENTITY, multiply, parseTransform, pathPoints, rectPoints, round,
  type Matrix, type Point,
} from '../src/utils/svgGeometry.ts';
import { matchCabins, MATCH_LABELS } from '../src/utils/correspondence.ts';
import type { PlanCabin, PlanDeck, ShipPlanData, Side, Zone } from '../src/types/ship.ts';
import type { ReservationCabins } from '../src/types/api.ts';

type XmlElement = {
  tagName: string;
  getAttribute(name: string): string | null;
  childNodes: ArrayLike<XmlNode>;
  parentNode: XmlElement | null;
  textContent: string | null;
};
type XmlNode = XmlElement & { nodeType: number };

interface Manifest {
  code: string;
  name: string;
  background: string;
  decks: { number: number; file: string }[];
  signage: { source: string; knownDecks: number[]; cabinRanges: Record<string, [number, number]> };
  apiExample?: string;
}

const root = resolve(import.meta.dirname, '..');
const code = (process.argv[2] ?? 'MSE').toUpperCase();
const sourceDir = join(root, 'data-sources', 'ships', code);
const manifest: Manifest = JSON.parse(readFileSync(join(sourceDir, 'manifest.json'), 'utf8'));
const slug = code.toLowerCase();
// Ressources du module servies sous /module/ (l'ancien prototype garde public/ships/).
const publicDir = join(root, 'public', 'module', 'ships', slug);
const dataDir = join(root, 'src', 'data', 'ships', slug);
for (const dir of [publicDir, dataDir, join(root, 'docs'), join(root, 'artifacts', 'reports')]) mkdirSync(dir, { recursive: true });

const sha256 = (buffer: Buffer) => createHash('sha256').update(buffer).digest('hex');
const local = (el: XmlElement) => el.tagName.replace(/^.*:/, '');
const elements = (el: XmlElement) => Array.from(el.childNodes).filter((n): n is XmlNode => n.nodeType === 1);
const attr = (el: XmlElement, name: string) => el.getAttribute(name);
const label = (el: XmlElement) => attr(el, 'inkscape:label') ?? attr(el, 'data-name') ?? attr(el, 'id') ?? '';

function parse(file: string) {
  const buffer = readFileSync(file);
  const doc = new DOMParser().parseFromString(buffer.toString('utf8'), 'image/svg+xml');
  const svg = doc.documentElement as unknown as XmlElement;
  const viewBox = (attr(svg, 'viewBox') ?? '0 0 0 0').trim().split(/[\s,]+/).map(Number) as [number, number, number, number];
  return { buffer, svg, viewBox };
}

/** Matrice cumulée de l'élément jusqu'à la racine <svg> (exclue). */
function ctm(el: XmlElement): Matrix {
  const chain: XmlElement[] = [];
  for (let node: XmlElement | null = el; node && local(node) !== 'svg'; node = node.parentNode) chain.unshift(node);
  return chain.reduce<Matrix>((m, node) => multiply(m, parseTransform(attr(node, 'transform'))), IDENTITY);
}

/** Calque d'origine (AV / CE1 / AR…) : regroupement de dessin, conservé tel quel. */
function layerOf(el: XmlElement): string {
  for (let node: XmlElement | null = el; node && (node as XmlNode).nodeType === 1; node = node.parentNode) {
    const id = attr(node, 'id') ?? '';
    if (id === 'AV' || id === 'AR' || /^CE\d*$/.test(id)) return id;
  }
  return '';
}

/** Libellé du groupe parent (gauche / droite / centre…), conservé tel quel. */
function groupLabelOf(el: XmlElement): string {
  for (let node = el.parentNode; node && (node as XmlNode).nodeType === 1; node = node.parentNode) {
    const value = label(node).toLowerCase();
    if (/^(gauche|droite|centre)/.test(value)) return value;
  }
  return '';
}

/**
 * Zone longitudinale calculée géométriquement (tiers de la longueur du plan, proue en haut).
 * Les calques AV/CE1/AR se chevauchent en longueur : ils ne servent pas à cela.
 */
function zoneFromY(y: number, height: number): Zone {
  if (y < height / 3) return 'avant';
  if (y < (2 * height) / 3) return 'centre';
  return 'arriere';
}

/** Côté calculé géométriquement (tiers de la largeur du plan). */
function sideFromX(x: number, width: number): Side {
  if (x < width / 3) return 'gauche';
  if (x > (2 * width) / 3) return 'droite';
  return 'centre';
}

function walk(el: XmlElement, visit: (el: XmlElement) => void) {
  visit(el);
  for (const child of elements(el)) walk(child, visit);
}

function readDeck(deck: number, file: string): PlanDeck {
  const { buffer, svg, viewBox } = parse(file);
  const cabins: PlanCabin[] = [];
  const anomalies: string[] = [];
  const seen = new Set<string>();
  walk(svg, el => {
    if (local(el) !== 'g') return;
    const id = attr(el, 'data-name') ?? '';
    if (!/^\d+$/.test(id)) return;
    const children = elements(el);
    const text = children.filter(c => local(c) === 'text').map(c => (c.textContent ?? '').trim()).join('');
    if (text !== id) {
      anomalies.push(`Groupe data-name="${id}" : texte « ${text} » différent — ignoré.`);
      return;
    }
    if (seen.has(id)) {
      anomalies.push(`Numéro ${id} présent plusieurs fois — seule la première occurrence est indexée.`);
      return;
    }
    const shape = children.find(c => ['path', 'rect', 'polygon'].includes(local(c)));
    if (!shape) {
      anomalies.push(`Cabine ${id} sans forme vectorielle — ignorée.`);
      return;
    }
    let points: Point[];
    let porthole = false;
    if (local(shape) === 'rect') {
      points = rectPoints(Number(attr(shape, 'x') ?? 0), Number(attr(shape, 'y') ?? 0),
        Number(attr(shape, 'width') ?? 0), Number(attr(shape, 'height') ?? 0));
    } else if (local(shape) === 'path') {
      const d = attr(shape, 'd') ?? '';
      points = pathPoints(d);
      porthole = hasCurves(d);
    } else {
      const n = (attr(shape, 'points') ?? '').trim().split(/[\s,]+/).map(Number);
      points = [];
      for (let i = 0; i + 1 < n.length; i += 2) points.push([n[i], n[i + 1]]);
    }
    const matrix = ctm(shape);
    const box = bboxOf(points.map(p => apply(matrix, p)));
    seen.add(id);
    const center: [number, number] = [round(box.x + box.width / 2), round(box.y + box.height / 2)];
    cabins.push({
      id,
      zone: zoneFromY(center[1] - viewBox[1], viewBox[3]),
      side: sideFromX(center[0] - viewBox[0], viewBox[2]),
      layer: layerOf(el),
      groupLabel: groupLabelOf(el),
      bbox: [round(box.x), round(box.y), round(box.width), round(box.height)],
      center,
      portholeGlyph: porthole,
    });
  });
  cabins.sort((a, b) => a.id.localeCompare(b.id, 'fr', { numeric: true }));
  return {
    deck,
    source: { file: file.slice(sourceDir.length + 1).replace(/\\/g, '/'), sha256: sha256(buffer), bytes: buffer.length },
    viewBox,
    cabinCount: cabins.length,
    cabins,
    anomalies,
  };
}

function copyVerified(from: string, to: string) {
  copyFileSync(from, to);
  if (sha256(readFileSync(from)) !== sha256(readFileSync(to))) throw new Error(`Copie altérée : ${to}`);
}

// 1. Plans
const backgroundFile = join(sourceDir, manifest.background);
const background = parse(backgroundFile);
copyVerified(backgroundFile, join(publicDir, 'background.svg'));
const decks: Record<string, PlanDeck> = {};
for (const { number, file } of manifest.decks) {
  const path = join(sourceDir, file);
  decks[number] = readDeck(number, path);
  copyVerified(path, join(publicDir, `deck-${number}.svg`));
}

const data: ShipPlanData = {
  ship: manifest.code,
  shipName: manifest.name,
  generatedBy: 'scripts/import-ship.ts — ne pas modifier à la main',
  background: { file: manifest.background, sha256: sha256(background.buffer), viewBox: background.viewBox },
  decks,
};
writeFileSync(join(dataDir, 'plan.generated.json'), JSON.stringify(data, null, 1) + '\n');

// 1 bis. Éléments de circulation présents uniquement en commentaires XML (non affichés)
const commented = manifest.decks.map(({ number, file }) => {
  const text = readFileSync(join(sourceDir, file), 'utf8');
  const blocks = text.match(/<!--[\s\S]*?-->/g) ?? [];
  const active = text.replace(/<!--[\s\S]*?-->/g, '');
  const count = (re: RegExp, src: string[]) => src.reduce((n, b) => n + (b.match(re)?.length ?? 0), 0);
  return {
    deck: number,
    commentBlocks: blocks.length,
    stairsInComments: count(/id="escaliers[^"]*"/g, blocks),
    liftsInComments: count(/id="[^"]*lift[^"]*"/g, blocks),
    activeStairs: count(/id="escaliers[^"]*"/g, [active]),
    activeLifts: count(/id="[^"]*lift[^"]*"/g, [active]),
  };
});

// 2. Contrôles de cohérence avec la signalétique
const signageChecks = Object.values(decks).map(d => {
  const range = manifest.signage.cabinRanges[String(d.deck)];
  if (!range) return { deck: d.deck, range: null, outside: [] as string[] };
  const outside = d.cabins.filter(c => Number(c.id) < range[0] || Number(c.id) > range[1]).map(c => c.id);
  return { deck: d.deck, range, outside };
});

// 3. Rapprochement API ↔ plans
const planIndex = Object.fromEntries(Object.values(decks).map(d => [String(d.deck), d.cabins.map(c => c.id)]));
let apiSection = '_Aucun exemple d’API déclaré dans le manifeste._';
let matches: ReturnType<typeof matchCabins> = [];
if (manifest.apiExample && existsSync(join(sourceDir, manifest.apiExample))) {
  const example = JSON.parse(readFileSync(join(sourceDir, manifest.apiExample), 'utf8'));
  const reservation: ReservationCabins = example['1_consulter_les_cabines'].reponse;
  matches = matchCabins(reservation.cabinesDisponibles, planIndex);
  const exact = matches.filter(m => m.status === 'correspondance-exacte').length;
  apiSection = [
    `Source : \`${manifest.apiExample.replace('../../', 'data-sources/')}\` (données déclarées 100 % fictives par le fichier).`,
    '',
    `**${exact} / ${matches.length}** cabine(s) de l’exemple d’API correspondent exactement (pont + numéro) à une cabine des plans.`,
    '',
    '| Cabine API | Pont API | Statut | Numéro trouvé sur le plan du pont |',
    '|---|---|---|---|',
    ...matches.map(m => `| ${m.numero} | ${m.pont} | ${MATCH_LABELS[m.status]} | ${m.foundOnDecks.join(', ') || '—'} |`),
    '',
    'Conséquence produit : ces cabines restent sélectionnables dans la liste, avec la mention',
    '« emplacement absent des plans fournis ». Elles ne sont jamais positionnées sur un plan.',
  ].join('\n');
}

const lines = [
  `# Rapport de correspondances — ${manifest.name} (${manifest.code})`,
  '',
  `> Généré par \`scripts/import-ship.ts\`. Relancer \`npm run import:ship -- ${manifest.code}\` après toute mise à jour des sources.`,
  '',
  '## Plans analysés',
  '',
  '| Pont | Fichier source | viewBox | Cabines indexées | Avec pictogramme hublot | Sans pictogramme | Zones calculées avant/centre/arrière | SHA-256 (12) |',
  '|---|---|---|---|---|---|---|---|',
  ...Object.values(decks).map(d => {
    const zones = ['avant', 'centre', 'arriere'].map(z => d.cabins.filter(c => c.zone === z).length).join(' / ');
    const porthole = d.cabins.filter(c => c.portholeGlyph).length;
    return `| ${d.deck} | \`${d.source.file}\` | ${d.viewBox.join(' ')} | ${d.cabinCount} | ${porthole} | ${d.cabinCount - porthole} | ${zones} | \`${d.source.sha256.slice(0, 12)}\` |`;
  }),
  `| fond | \`${manifest.background}\` | ${background.viewBox.join(' ')} | — | — | — | — | \`${data.background.sha256.slice(0, 12)}\` |`,
  '',
  'Repère : le plan de pont (viewBox 0 0 330 1750) se superpose au fond (viewBox -45 -200 420 2018) sans transformation supplémentaire ; la proue est en haut (y faible).',
  '',
  'Zones : calculées par tiers de la longueur du plan (convention documentée). Les calques d’origine `AV`, `CE1`, `AR` sont conservés dans le champ `layer` mais se chevauchent en longueur (ex. pont 11 : toutes les cabines sont dans `CE1` alors qu’elles sont situées vers l’arrière).',
  '',
  '## Anomalies détectées dans les SVG',
  '',
  ...(Object.values(decks).some(d => d.anomalies.length)
    ? Object.values(decks).flatMap(d => d.anomalies.map(a => `- Pont ${d.deck} : ${a}`))
    : ['Aucune : chaque groupe `data-name` numérique contient une forme et un texte identique au numéro.']),
  '',
  '## Escaliers et ascenseurs',
  '',
  '| Pont | Blocs commentés | Tracés « escaliers » commentés | Tracés « lift » commentés | Escaliers actifs | Ascenseurs actifs |',
  '|---|---|---|---|---|---|',
  ...commented.map(c => `| ${c.deck} | ${c.commentBlocks} | ${c.stairsInComments} | ${c.liftsInComments} | ${c.activeStairs} | ${c.activeLifts} |`),
  '',
  'Les plans contiennent des tracés nommés `escaliers` et `lift` **uniquement à l’intérieur de commentaires XML** : ils ne sont pas affichés par le moteur GWT et ont manifestement été désactivés.',
  'Ils ne sont donc **pas exploités** (ni dessinés, ni utilisés pour un itinéraire ou le critère « proche des ascenseurs »). S’ils étaient confirmés à jour par Corsica Ferries, ils pourraient amorcer le graphe de navigation (`src/data/ships/<code>/navigation-graph.json`).',
  '',
  '## Cohérence avec la signalétique photographiée',
  '',
  ...signageChecks.map(s => s.range
    ? `- Pont ${s.deck} : plage affichée ${s.range[0]}–${s.range[1]} ; ${s.outside.length ? `${s.outside.length} numéro(s) hors plage : ${s.outside.join(', ')}` : 'tous les numéros du plan sont dans la plage'}.`
    : `- Pont ${s.deck} : aucune plage indiquée par la signalétique.`),
  `- Ponts connus par la signalétique : ${manifest.signage.knownDecks.join(', ')}. Ponts avec plan fourni : ${Object.keys(decks).join(', ')}.`,
  `- Ponts sans plan : ${manifest.signage.knownDecks.filter(d => !decks[d]).join(', ')} — affichés comme « plan non fourni », jamais reconstruits.`,
  '',
  '## Rapprochement avec l’exemple d’API',
  '',
  apiSection,
  '',
];
writeFileSync(join(root, 'docs', `rapport-correspondances-${slug}.md`), lines.join('\n'));
writeFileSync(join(root, 'artifacts', 'reports', `correspondances-${slug}.json`),
  JSON.stringify({ ship: manifest.code, decks: Object.values(decks).map(d => ({ deck: d.deck, cabins: d.cabinCount, anomalies: d.anomalies })), commentedCirculation: commented, signageChecks, apiMatches: matches }, null, 1) + '\n');

console.log(`✔ ${manifest.name} : ${Object.values(decks).map(d => `pont ${d.deck} = ${d.cabinCount} cabines`).join(', ')}`);
console.log(`✔ Correspondances API exactes : ${matches.filter(m => m.status === 'correspondance-exacte').length}/${matches.length}`);
console.log(`✔ Fichiers écrits dans ${dirname(join(publicDir, 'x'))} et ${dataDir}`);

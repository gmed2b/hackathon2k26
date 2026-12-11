import { describe, expect, it } from 'vitest';
import {
  avecFeature, cle, codeRepereSuivant, etatSource, identifiant, identifiantLibre, ID_VALIDE, indexer, prefixePont, rechercher,
  referencesA, sansFeature, trierPonts,
} from '../src/modele';
import type { Feature, ModeleBrut } from '../src/types';

describe('identifiants', () => {
  it('écrit les clés en minuscules avec des tirets, sans accents', () => {
    expect(cle('Hall milieu (escalier rouge)')).toBe('hall-milieu-escalier-rouge');
    expect(cle('Café « Sweet »')).toBe('cafe-sweet');
    expect(cle('  L’Étoile de mer ')).toBe('l-etoile-de-mer');
    expect(cle('7A')).toBe('7a');
  });

  it('suit CODE:type:clé, comme le schéma', () => {
    const id = identifiant('mse', 'unit', 'Cabine 7457');
    expect(id).toBe('MSE:unit:cabine-7457');
    expect(ID_VALIDE.test(id)).toBe(true);
    expect(identifiant('TST', 'repere', '')).toBe('TST:repere:repere');
  });

  it('évite un identifiant déjà pris', () => {
    const pris = new Set(['TST:unit:salle', 'TST:unit:salle-2']);
    expect(identifiantLibre('TST', 'unit', 'Salle', pris)).toBe('TST:unit:salle-3');
    expect(identifiantLibre('TST', 'unit', 'Bar', pris)).toBe('TST:unit:bar');
  });

  it('abrège les ponts comme les importeurs', () => {
    expect(prefixePont('MSE:level:pont-7')).toBe('p7');
    expect(prefixePont('FAC:level:R1')).toBe('r1');
  });

  it('propose le code du prochain repère d’un pont', () => {
    expect(codeRepereSuivant('7', ['7A', '7B', '7D'])).toBe('7C');
    expect(codeRepereSuivant('R+1', ['R1-A'])).toBe('R1-B');
    expect(codeRepereSuivant('10', [])).toBe('10A');
  });
});

const pont = (id: string, ordinal: number): Feature => ({
  type: 'Feature', id, feature_type: 'level', geometry: null,
  properties: { ordinal, name: { fr: `Pont ${ordinal}` }, short_name: { fr: String(ordinal) }, cf: { altitude_m: ordinal * 3 } },
});
const unite = (id: string, level: string, cf: Record<string, unknown>, name?: string): Feature => ({
  type: 'Feature', id, feature_type: 'unit',
  geometry: { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] },
  properties: { category: 'room', level_id: level, cf, ...(name ? { name: { fr: name } } : {}) },
});
const vide = { type: 'FeatureCollection' as const, features: [] as Feature[] };

function modele(): ModeleBrut {
  return {
    manifest: { format: 'cf-navire/1', imdf: '1.0.0', code: 'TST', nom: 'Test', type: 'navire', langue: 'fr', repere: { description: '', unite: 'm' } },
    venue: vide, level: { type: 'FeatureCollection', features: [pont('TST:level:pont-8', 8), pont('TST:level:pont-5', 5), pont('TST:level:pont-7', 7)] },
    unit: {
      type: 'FeatureCollection',
      features: [
        unite('TST:unit:cabine-7457', 'TST:level:pont-7', { type: 'cabine', numero: '7457' }, 'Cabine 7457'),
        unite('TST:unit:p7-hall', 'TST:level:pont-7', { type: 'hall' }, 'Hall milieu'),
        unite('TST:unit:p8-ascenseur', 'TST:level:pont-8', { type: 'ascenseur' }),
      ],
    },
    opening: {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', id: 'TST:opening:porte', feature_type: 'opening', geometry: { type: 'LineString', coordinates: [[0, 0], [1, 0]] },
        properties: { category: 'pedestrian', level_id: 'TST:level:pont-7', cf: { unites: ['TST:unit:cabine-7457', 'TST:unit:p7-hall'] } } }],
    },
    relationship: vide, amenity: vide,
    anchor: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'TST:anchor:dolce-vita', feature_type: 'anchor', geometry: { type: 'Point', coordinates: [0.5, 0.5] }, properties: { unit_id: 'TST:unit:p7-hall' } }] },
    occupant: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'TST:occupant:dolce-vita', feature_type: 'occupant', geometry: null, properties: { category: 'restaurant', name: { fr: 'Dolce Vita' }, anchor_id: 'TST:anchor:dolce-vita' } }] },
    section: vide,
    repere: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'TST:repere:7A', feature_type: 'repere', geometry: { type: 'Point', coordinates: [0.5, 0.2] }, properties: { type: 'qr', code: '7A', level_id: 'TST:level:pont-7', unit_id: 'TST:unit:p7-hall', contenu: 'cfnav://TST/repere/7A' } }] },
  };
}

describe('ponts et index', () => {
  it('trie les ponts du bas vers le haut (ordinal IMDF)', () => {
    expect(trierPonts(modele().level.features as never[]).map((p: Feature) => p.id)).toEqual(['TST:level:pont-5', 'TST:level:pont-7', 'TST:level:pont-8']);
  });

  it('range chaque élément sur son pont, ancres comprises', () => {
    const idx = indexer(modele());
    const p7 = idx.parPont.get('TST:level:pont-7')!;
    expect(p7.unit).toHaveLength(2);
    expect(p7.anchor.map(a => a.id)).toEqual(['TST:anchor:dolce-vita']);
    expect(idx.occupantDe.get('TST:anchor:dolce-vita')?.id).toBe('TST:occupant:dolce-vita');
    expect(idx.cabines.get('7457')?.id).toBe('TST:unit:cabine-7457');
  });

  it('remplace et retire une feature sans muter le modèle', () => {
    const m = modele();
    const f = { ...m.unit.features[1]!, properties: { ...m.unit.features[1]!.properties, name: { fr: 'Grand hall' } } };
    const suite = avecFeature(m, f);
    expect(suite.unit.features[1]!.properties.name.fr).toBe('Grand hall');
    expect(m.unit.features[1]!.properties.name.fr).toBe('Hall milieu');
    expect(sansFeature(suite, 'TST:unit:p7-hall').unit.features).toHaveLength(2);
  });

  it('trouve ce qui cite un espace', () => {
    const refs = referencesA(indexer(modele()), 'TST:unit:p7-hall').map(f => f.id).sort();
    expect(refs).toEqual(['TST:anchor:dolce-vita', 'TST:opening:porte', 'TST:repere:7A']);
  });
});

describe('recherche', () => {
  it('trouve une cabine, un repère, un lieu', () => {
    const idx = indexer(modele());
    expect(rechercher(idx, '7457')[0]).toMatchObject({ id: 'TST:unit:cabine-7457', reference: '7457' });
    expect(rechercher(idx, '7a')[0]).toMatchObject({ libelle: 'Repère 7A', reference: '7A' });
    expect(rechercher(idx, 'dolce')[0]).toMatchObject({ id: 'TST:anchor:dolce-vita', reference: 'TST:occupant:dolce-vita' });
    expect(rechercher(idx, 'hall')[0]?.id).toBe('TST:unit:p7-hall');
    expect(rechercher(idx, '')).toEqual([]);
  });
});

describe('provenance', () => {
  it('dit ce qui est fictif, estimé, vérifié', () => {
    expect(etatSource({ document: 'x', methode: 'fictive' }).niveau).toBe('fictif');
    expect(etatSource({ document: 'x', methode: 'estimee', verifie: true }).niveau).toBe('estime');
    expect(etatSource({ document: 'x', methode: 'releve', verifie: true }).niveau).toBe('verifie');
    expect(etatSource({ document: 'x', methode: 'ocr' }).niveau).toBe('a-verifier');
    expect(etatSource(null).niveau).toBe('inconnu');
  });
});

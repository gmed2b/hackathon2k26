import { describe, expect, it } from 'vitest';
import { findRoute } from '../../src/features/navigation/graph';
import { MSE_NAVIGATION_GRAPH } from '../../src/data/ships/mse/config';
import type { NavigationGraph } from '../../src/types/navigation';

/** Graphe FICTIF réservé aux tests de l'algorithme (jamais affiché dans l'application). */
const fixture: NavigationGraph = {
  ship: 'TEST', status: 'brouillon', source: 'test',
  nodes: [
    { id: 'a', deck: 7, x: 0, y: 0, kind: 'couloir' },
    { id: 'b', deck: 7, x: 10, y: 0, kind: 'couloir' },
    { id: 'c', deck: 7, x: 10, y: 10, kind: 'escalier' },
    { id: 'd', deck: 8, x: 10, y: 10, kind: 'escalier' },
    { id: 'e', deck: 7, x: 0, y: 10, kind: 'ascenseur' },
    { id: 'f', deck: 8, x: 0, y: 10, kind: 'ascenseur' },
  ],
  edges: [
    { from: 'a', to: 'b', kind: 'couloir', length: 10, stepFree: true },
    { from: 'b', to: 'c', kind: 'couloir', length: 10, stepFree: true },
    { from: 'c', to: 'd', kind: 'escalier', length: 30, stepFree: false },
    { from: 'a', to: 'e', kind: 'couloir', length: 10 },
    { from: 'e', to: 'f', kind: 'ascenseur', length: 30, stepFree: true },
  ],
};

describe('itinéraires', () => {
  it('refuse de calculer sans graphe de circulation (Mega Serena)', () => {
    const r = findRoute(MSE_NAVIGATION_GRAPH, 'x', 'y');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('graphe-manquant');
  });
  it('trouve le plus court chemin en suivant uniquement les arêtes du graphe', () => {
    const r = findRoute(fixture, 'a', 'd');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.steps.map(s => s.nodeId)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('en mode PMR, une arête d’accessibilité inconnue n’est jamais considérée accessible', () => {
    const r = findRoute(fixture, 'a', 'f', { stepFreeOnly: true });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('accessibilite-inconnue');
    const plain = findRoute(fixture, 'a', 'f');
    expect(plain.ok).toBe(true);
  });
  it('nœud inconnu', () => {
    const r = findRoute(fixture, 'a', 'zz');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe('noeud-inconnu');
  });
});

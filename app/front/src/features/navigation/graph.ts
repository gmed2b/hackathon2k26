import type { NavEdge, NavigationGraph, NavNode, RouteResult, RouteStep } from '../../types/navigation';

/**
 * Calcul d'itinéraire A* sur le graphe de circulation (Dijkstra si heuristique nulle).
 * - Le mode PMR n'emprunte que les arêtes explicitement `stepFree: true`.
 *   Une arête dont l'accessibilité est inconnue n'est JAMAIS considérée accessible.
 * - Aucun segment n'est créé hors du graphe : pas de ligne droite « à travers les murs ».
 */
export interface RouteOptions {
  stepFreeOnly?: boolean;
  /** Coût ajouté par changement de pont dans l'heuristique (unités du plan). */
  deckChangeCost?: number;
}

type Adjacency = Map<string, { to: string; edge: NavEdge }[]>;

function adjacency(graph: NavigationGraph, stepFreeOnly: boolean): Adjacency {
  const map: Adjacency = new Map(graph.nodes.map(n => [n.id, []]));
  for (const edge of graph.edges) {
    if (stepFreeOnly && edge.stepFree !== true) continue;
    map.get(edge.from)?.push({ to: edge.to, edge });
    if (edge.bidirectional !== false) map.get(edge.to)?.push({ to: edge.from, edge });
  }
  return map;
}

export function findRoute(graph: NavigationGraph, fromId: string, toId: string, options: RouteOptions = {}): RouteResult {
  if (graph.status === 'manquant' || !graph.nodes.length) {
    return { ok: false, reason: 'graphe-manquant', message: 'Les données de circulation (couloirs, escaliers, ascenseurs) ne sont pas fournies pour ce navire.' };
  }
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const start = nodes.get(fromId);
  const goal = nodes.get(toId);
  if (!start || !goal) return { ok: false, reason: 'noeud-inconnu', message: 'Point de départ ou destination absent du graphe.' };

  const stepFreeOnly = options.stepFreeOnly ?? false;
  const deckCost = options.deckChangeCost ?? 0;
  const h = (n: NavNode) => (n.deck === goal.deck ? Math.hypot(n.x - goal.x, n.y - goal.y) : Math.abs(n.deck - goal.deck) * deckCost);
  const adj = adjacency(graph, stepFreeOnly);

  const g = new Map<string, number>([[start.id, 0]]);
  const previous = new Map<string, { node: string; edge: NavEdge }>();
  const open = new Set([start.id]);
  const f = new Map<string, number>([[start.id, h(start)]]);

  while (open.size) {
    let current = '';
    let best = Infinity;
    for (const id of open) {
      const score = f.get(id) ?? Infinity;
      if (score < best) {
        best = score;
        current = id;
      }
    }
    if (current === goal.id) break;
    open.delete(current);
    for (const { to, edge } of adj.get(current) ?? []) {
      const tentative = (g.get(current) ?? Infinity) + edge.length;
      if (tentative < (g.get(to) ?? Infinity)) {
        previous.set(to, { node: current, edge });
        g.set(to, tentative);
        f.set(to, tentative + h(nodes.get(to)!));
        open.add(to);
      }
    }
  }

  if (!g.has(goal.id)) {
    if (stepFreeOnly) {
      const any = findRoute(graph, fromId, toId, { ...options, stepFreeOnly: false });
      if (any.ok) {
        return { ok: false, reason: 'accessibilite-inconnue', message: 'Un itinéraire existe, mais son accessibilité sans marche n’est pas confirmée par les données.' };
      }
    }
    return { ok: false, reason: 'aucun-chemin', message: 'Aucun chemin connu entre ces deux points.' };
  }

  const path: { node: NavNode; via?: NavEdge }[] = [];
  for (let id: string | undefined = goal.id; id; id = previous.get(id)?.node) {
    path.unshift({ node: nodes.get(id)!, via: previous.get(id)?.edge });
  }
  const steps: RouteStep[] = path.map(({ node, via }, index) => ({
    nodeId: node.id, deck: node.deck, x: node.x, y: node.y,
    instruction: instruction(node, via, index, path.length),
  }));
  return { ok: true, steps, length: g.get(goal.id)!, decks: [...new Set(path.map(p => p.node.deck))] };
}

function instruction(node: NavNode, via: NavEdge | undefined, index: number, total: number): string {
  if (index === 0) return `Départ : ${node.label ?? `pont ${node.deck}`}.`;
  if (index === total - 1) return `Arrivée : ${node.label ?? node.ref ?? 'destination'}.`;
  if (via?.kind === 'ascenseur') return `Prenez l’ascenseur jusqu’au pont ${node.deck}.`;
  if (via?.kind === 'escalier') return `Prenez l’escalier jusqu’au pont ${node.deck}.`;
  return `Continuez vers ${node.label ?? `le repère ${node.id}`}.`;
}

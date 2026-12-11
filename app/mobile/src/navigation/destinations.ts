import { trouverRepere } from './adaptateur';
import { distancesDepuis } from './itineraire';
import { niveauDe, type LieuPlan, type Plan } from './modele';

/** Un point de départ ou d'arrivée résolu sur le plan. */
export type Cible = {
  noeud: string;
  /** Ce qu'on dit au passager : « Cabine 7213 », « Votre voiture », « Dolce Vita ». */
  nom: string;
  /** Précision : « Garage 3A-3B », « Pont 9 », ou, dans le bâtiment de démonstration, la salle réelle qui joue ce rôle. */
  precision: string | null;
};

/** Ce que l'app sait du passager pour résoudre « cabine » et « voiture ». */
export type ContexteDestinations = {
  /** Numéro de la cabine réservée (« 8466 »). */
  cabine?: string | null;
  /** Zone du mémo parking (« 3A-3B »), si la voiture a été notée. */
  garageVoiture?: string | null;
};

const minuscule = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** Dans le bâtiment de démonstration, la salle réelle qui joue le lieu (« Démo : amphithéâtre »). */
function precisionDemo(plan: Plan, espaceNom: string | null | undefined): string | null {
  return plan.demo && espaceNom ? `Démo : ${minuscule(espaceNom)}` : null;
}

function cibleLieu(plan: Plan, l: LieuPlan): Cible {
  return { noeud: l.noeud, nom: l.nom, precision: precisionDemo(plan, l.espaceNom) ?? (plan.type === 'navire' ? niveauDe(plan, l.niveau).court : null) };
}

/** Catégories demandées par `type:` (« restaurant » compte aussi le self-service et les cafés). */
const TYPES: Record<string, string[]> = { restaurant: ['restaurant', 'self-service', 'cafe'] };

/**
 * Résout une destination ou un départ :
 * `cabine`, `cabine:8466`, `voiture`, `garage:3A-3B`, `lieu:dolce-vita`, `type:toilettes`, `repere:<QR ou id>`, `noeud:<id>`,
 * ou l'identifiant d'une feature du modèle (« FAC:section:garage-3A »). Renvoie plusieurs candidats pour `type:`
 * (le plus proche se choisit ensuite avec lePlusProche).
 */
export function resoudre(plan: Plan, cle: string, ctx: ContexteDestinations = {}): Cible[] {
  const i = cle.indexOf(':');
  const genre = i < 0 ? cle : cle.slice(0, i);
  const id = i < 0 ? '' : cle.slice(i + 1);

  switch (genre) {
    case 'noeud':
      return plan.noeuds.has(id) ? [{ noeud: id, nom: 'Votre position', precision: null }] : [];

    case 'repere': {
      const r = trouverRepere(plan, id);
      const noeud = r?.noeud && plan.noeuds.has(r.noeud) ? r.noeud : null;
      if (!r || !noeud) return [];
      const niveau = niveauDe(plan, r.niveau).nom;
      return [{ noeud, nom: 'Le panneau scanné', precision: r.nom ? `${r.nom}, ${niveau}` : niveau }];
    }

    case 'cabine': {
      const numero = id || ctx.cabine;
      const c = numero ? plan.cabines.get(numero) : undefined;
      if (!c) return [];
      return [{ noeud: c.noeud, nom: `Cabine ${c.numero}`, precision: precisionDemo(plan, c.nom) ?? niveauDe(plan, c.niveau).court }];
    }

    case 'voiture':
    case 'garage': {
      const garages = plan.lieux.filter((l) => l.categorie === 'garage');
      const zone = id || ctx.garageVoiture;
      // Dans le bâtiment de démonstration, la voiture est toujours au garage de la démo (la sortie de l'ascenseur du R+1).
      const g = garages.find((x) => x.id === zone || x.ref === zone) ?? (plan.demo && genre === 'voiture' ? garages[0] : undefined);
      if (!g) return [];
      const estLaVoiture = genre === 'voiture' || g.id === ctx.garageVoiture || plan.demo;
      return [{ noeud: g.noeud, nom: estLaVoiture ? 'Votre voiture' : g.nom, precision: estLaVoiture ? g.nom : null }];
    }

    case 'type': {
      const types = TYPES[id] ?? [id];
      return plan.lieux.filter((l) => types.includes(l.categorie)).map((l) => cibleLieu(plan, l));
    }

    case 'lieu': {
      const l = plan.lieux.find((x) => x.id === id || x.ref === id);
      return l ? [cibleLieu(plan, l)] : [];
    }
  }

  // Identifiant d'une feature du modèle, ou d'un nœud du graphe.
  const lieu = plan.lieux.find((l) => l.ref === cle);
  if (lieu) return [cibleLieu(plan, lieu)];
  const noeud = plan.points.get(cle) ?? (plan.noeuds.has(cle) ? cle : null);
  if (noeud) {
    const n = plan.noeuds.get(noeud)!;
    return [{ noeud, nom: n.nom ?? 'Ce lieu', precision: null }];
  }
  return [];
}

/** Parmi plusieurs candidats, celui qui est le plus court à rejoindre depuis le départ. */
export function lePlusProche(plan: Plan, depart: string, candidats: Cible[], pmr: boolean): Cible | null {
  if (candidats.length <= 1) return candidats[0] ?? null;
  const d = distancesDepuis(plan, depart, { pmr });
  let meilleur: Cible | null = null;
  let dm = Infinity;
  for (const c of candidats) {
    const x = d.get(c.noeud) ?? Infinity;
    if (x < dm) [meilleur, dm] = [c, x];
  }
  return meilleur;
}

/** Lieux proposés dans « D'où partez-vous ? » (ni cabines, ni garages), avec la clé à passer à resoudre(). */
export function lieuxDeDepart(plan: Plan): (Cible & { cle: string })[] {
  return plan.lieux
    .filter((l) => l.categorie !== 'garage')
    .map((l) => ({ ...cibleLieu(plan, l), cle: `lieu:${l.id}` }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || (a.precision ?? '').localeCompare(b.precision ?? '', 'fr', { numeric: true }));
}

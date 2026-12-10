import { calculerItineraire, noeudLePlusProche } from './itineraire';
import type { LieuPlan, Plan } from './modele';

/** Un point de départ ou d'arrivée résolu sur le plan. */
export type Cible = {
  noeud: string;
  /** Ce qu'on dit au passager : « Cabine 7213 », « Votre voiture », « Dolce Vita ». */
  nom: string;
  /** Précision : « Garage 3A-3B », ou, sur le plan de la fac, la salle réelle qui joue ce rôle. */
  precision: string | null;
};

/** Ce que l'app sait du passager pour résoudre « cabine » et « voiture ». */
export type ContexteDestinations = {
  /** Numéro de la cabine réservée (« 7243 »). */
  cabine?: string | null;
  /** Paire de zones du mémo parking (« 3A-3B »), si la voiture a été notée. */
  garageVoiture?: string | null;
  /** Lieux du navire (paquet), pour retrouver leur équivalent sur le plan de la fac. */
  lieuxNavire?: { id: string; nom: string; type: string | null }[];
};

/** Catégories de lieux du navire → catégories du plan de la fac (cf-plan/2, `lieux[].categorie`). */
const EQUIVALENTS_FAC: Record<string, string> = {
  restaurant: 'restaurant',
  'self-service': 'restaurant',
  cafe: 'restaurant',
  toilettes: 'sanitaires',
  bar: 'pont-exterieur',
};

const sansParentheses = (s: string) => s.replace(/\s*\(.*\)\s*$/, '');

/** Nom d'un lieu du plan de la fac : son rôle dans la démo (« Cabine 7213 »), la salle réelle en précision. */
function cibleFac(l: LieuPlan, nom?: string): Cible {
  return { noeud: l.noeud, nom: nom ?? (l.role ? sansParentheses(l.role) : l.nom), precision: l.role ? `Démo : ${l.nom.toLowerCase()}` : null };
}

function lieuNavire(plan: Plan, id: string): Cible | null {
  const l = plan.lieux.find((x) => x.id === id || x.id === `lieu:${id}`);
  return l ? { noeud: l.noeud, nom: l.nom, precision: null } : null;
}

/**
 * Résout une destination ou un départ :
 * `cabine`, `cabine:7243`, `voiture`, `garage:3A-3B`, `lieu:dolce-vita`, `type:toilettes`, `repere:QR-RDC-ENTREE`, `noeud:<id>`,
 * ou directement l'identifiant d'un lieu du plan. Renvoie plusieurs candidats pour `type:` (le plus proche se choisit ensuite).
 */
export function resoudre(plan: Plan, cle: string, ctx: ContexteDestinations = {}): Cible[] {
  const [genre, ...reste] = cle.split(':');
  const id = reste.join(':');

  if (genre === 'noeud') {
    return plan.noeuds.has(id) ? [{ noeud: id, nom: 'Votre position', precision: null }] : [];
  }

  if (genre === 'repere') {
    const r = plan.reperes.find((x) => x.id === id);
    if (!r) return [];
    const n = (r.noeud && plan.voisins.has(r.noeud) ? plan.noeuds.get(r.noeud) : null) ?? noeudLePlusProche(plan, r.niveau, r);
    return n ? [{ noeud: n.id, nom: 'Le panneau scanné', precision: id }] : [];
  }

  if (plan.source === 'fac') {
    const parCategorie = (cat: string) => plan.lieux.filter((l) => l.categorie === cat);
    if (genre === 'cabine') {
      const cabines = parCategorie('cabine');
      const l = cabines.find((c) => id && c.role?.includes(id)) ?? cabines[0];
      return l ? [cibleFac(l)] : [];
    }
    if (genre === 'voiture' || genre === 'garage') {
      const l = parCategorie('garage')[0];
      return l ? [cibleFac(l, 'Votre voiture')] : [];
    }
    if (genre === 'lieu' || genre === 'type') {
      const direct = plan.lieux.find((l) => l.id === id);
      if (direct) return [cibleFac(direct)];
      const navire = genre === 'lieu' ? ctx.lieuxNavire?.find((l) => l.id === id) : null;
      if (navire) {
        const parNom = plan.lieux.find((l) => l.role?.toLowerCase().includes(navire.nom.toLowerCase()));
        if (parNom) return [cibleFac(parNom)];
      }
      const cat = EQUIVALENTS_FAC[(genre === 'type' ? id : navire?.type) ?? ''];
      return cat ? parCategorie(cat).map((l) => cibleFac(l)) : [];
    }
    const direct = plan.lieux.find((l) => l.id === cle);
    return direct ? [cibleFac(direct)] : [];
  }

  // Navire
  if (genre === 'cabine') {
    const num = id || ctx.cabine;
    return num && plan.noeuds.has(`cabine:${num}`) ? [{ noeud: `cabine:${num}`, nom: `Cabine ${num}`, precision: null }] : [];
  }
  if (genre === 'voiture' || genre === 'garage') {
    const g = id || ctx.garageVoiture;
    if (!g || !plan.noeuds.has(`garage:${g}`)) return [];
    const estLaVoiture = !id || id === ctx.garageVoiture;
    return [{ noeud: `garage:${g}`, nom: estLaVoiture ? 'Votre voiture' : `Garage ${g}`, precision: estLaVoiture ? `Garage ${g}` : null }];
  }
  if (genre === 'type') {
    const types = id === 'restaurant' ? ['restaurant', 'self-service', 'cafe'] : [id];
    return plan.lieux.filter((l) => types.includes(l.categorie) && l.categorie !== 'cabine').map((l) => ({ noeud: l.noeud, nom: l.nom, precision: null }));
  }
  const l = lieuNavire(plan, genre === 'lieu' ? id : cle);
  return l ? [l] : [];
}

/** Parmi plusieurs candidats, celui qui est le plus court à rejoindre depuis le départ. */
export function lePlusProche(plan: Plan, depart: string, candidats: Cible[], pmr: boolean): Cible | null {
  let meilleur: Cible | null = null;
  let dm = Infinity;
  for (const c of candidats) {
    const it = calculerItineraire(plan, depart, c.noeud, { pmr });
    if (it && it.dureeS < dm) [meilleur, dm] = [c, it.dureeS];
  }
  return meilleur;
}

/** Lieux proposés dans « D'où partez-vous ? » (sans les cabines des autres passagers), avec la clé à passer à resoudre(). */
export function lieuxDeDepart(plan: Plan): (Cible & { cle: string })[] {
  return plan.lieux
    .filter((l) => l.categorie !== 'cabine' && l.categorie !== 'garage')
    .map((l) => ({ ...(plan.source === 'fac' ? cibleFac(l) : { noeud: l.noeud, nom: l.nom, precision: null }), cle: l.id }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

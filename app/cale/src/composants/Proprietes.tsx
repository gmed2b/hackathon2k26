/**
 * Panneau de propriétés : édite l'élément choisi sur le plan (ou celui qu'on vient de dessiner), l'enregistre
 * dans le brouillon (PUT …/features/{id}) et affiche les problèmes de schéma renvoyés. Supprimer, fermer
 * temporairement, éditer en JSON.
 */
import { useEffect, useMemo, useState } from 'react';
import { messageErreur, useNotifier } from '../commun';
import { dateCourte } from '../format';
import {
  avecLibelle, CATEGORIE_IMDF, CATEGORIES_AMENITY, CATEGORIES_CABINE, CATEGORIES_OCCUPANT, CATEGORIES_OPENING, CATEGORIES_RELATIONSHIP,
  CATEGORIES_SECTION, CATEGORIES_UNIT, cle, cleDe, identifiantLibre, nomDe, NOMS_TYPES, prefixePont, referencesA, sourceDe,
  texte, TRAVERSABLES, TYPES_ESPACE,
} from '../modele';
import { useNavire } from '../ecrans/contexte';
import type { Feature, Probleme, Source } from '../types';
import { BadgeSource, ChampCase, ChampChoix, ChampNombre, ChampTexte, EditeurSource } from './Champs';

export interface Edition {
  nouveau: boolean;
  feature: Feature;
  /** Pour un lieu : l'occupant de l'ancre. */
  lie?: Feature;
}

type Props = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const clone = <T,>(x: T): T => structuredClone(x);

const RESTRICTIONS = [
  { valeur: 'employeesonly', libelle: 'Réservé à l’équipage' },
  { valeur: 'restricted', libelle: 'Accès restreint' },
];

export function Proprietes({ edition, fermer, apresCreation }: { edition: Edition; fermer: () => void; apresCreation: (id: string) => void }) {
  const nav = useNavire();
  const notifier = useNotifier();
  const [f, setF] = useState<Feature>(() => clone(edition.feature));
  const [lie, setLie] = useState<Feature | undefined>(() => edition.lie && clone(edition.lie));
  const [modifie, setModifie] = useState(edition.nouveau);
  const [cleSaisie, setCleSaisie] = useState('');
  const [problemes, setProblemes] = useState<Probleme[] | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [json, setJson] = useState<string | null>(null);
  const [motif, setMotif] = useState('');

  // Le modèle a changé ailleurs (point déplacé…) : on reprend, si rien n'est en cours de saisie.
  useEffect(() => {
    if (modifie) return;
    setF(clone(edition.feature));
    setLie(edition.lie && clone(edition.lie));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edition.feature, edition.lie]);

  const maj = (fn: (p: Props, f: Feature) => void) => {
    setF(prev => {
      const s = clone(prev);
      fn(s.properties, s);
      return s;
    });
    setModifie(true);
  };
  const majLie = (fn: (p: Props) => void) => {
    setLie(prev => {
      if (!prev) return prev;
      const s = clone(prev);
      fn(s.properties);
      return s;
    });
    setModifie(true);
  };

  const type = f.feature_type;
  const estLieu = type === 'anchor' && !!lie;
  const titre = edition.nouveau
    ? `Nouveau : ${type === 'anchor' ? 'lieu' : NOMS_TYPES[type].toLowerCase()}`
    : estLieu
      ? texte(lie!.properties.name) ?? 'Lieu'
      : nomDe(edition.feature, nav.idx.parId);

  // --- identifiant d'une nouvelle feature ----------------------------------------------------------
  const suggestion = useMemo(() => {
    const p = f.properties;
    const prefixe = p.level_id ? prefixePont(p.level_id) : '';
    switch (type) {
      case 'unit':
        return p.cf?.numero ? `cabine-${p.cf.numero}` : `${prefixe}-${texte(p.name) ?? p.cf?.type ?? 'espace'}`;
      case 'opening':
        return (p.cf?.unites ?? []).map((u: string) => (u === 'exterieur' ? 'exterieur' : cleDe(u))).join('--');
      case 'repere':
        return p.code ?? 'repere';
      case 'anchor':
        return texte(lie?.properties.name) ?? 'lieu';
      case 'amenity': {
        const u = nav.idx.parId.get(p.unit_ids?.[0]);
        return `${texte(p.name) ?? p.category}-${u ? prefixePont(String(u.properties.level_id)) : ''}`;
      }
      default:
        return type;
    }
  }, [f, lie, type, nav.idx]);
  // Un repère garde son code comme clé, en majuscules, comme sur le Mega Serena (MSE:repere:7A).
  const idRepere = type === 'repere' && /^[A-Za-z0-9._-]+$/.test(String(f.properties.code ?? '')) ? `${nav.code}:repere:${f.properties.code}` : null;
  const idPropose = !edition.nouveau
    ? f.id
    : idRepere && !cleSaisie && !nav.idx.parId.has(idRepere)
      ? idRepere
      : identifiantLibre(nav.code, type, cleSaisie || suggestion, nav.idx.parId);

  // --- enregistrer -------------------------------------------------------------------------------
  const enregistrer = async () => {
    setEnvoi(true);
    setProblemes(null);
    try {
      if (edition.nouveau) {
        if (estLieu && !texte(lie!.properties.name)) throw new Error('Donnez un nom au lieu.');
        const feature = { ...clone(f), id: idPropose };
        if (feature.properties.name && !texte(feature.properties.name)) delete feature.properties.name;
        const tous: Probleme[] = [...(await nav.enregistrer(feature))];
        let choisi = feature.id;
        if (estLieu) {
          const occ = { ...clone(lie!), id: identifiantLibre(nav.code, 'occupant', cleSaisie || suggestion, nav.idx.parId) };
          occ.properties.anchor_id = feature.id;
          tous.push(...(await nav.enregistrer(occ)));
          choisi = occ.id;
        }
        setProblemes(tous);
        notifier(tous.length ? `Créé avec ${tous.length} problème(s) de schéma.` : `${feature.id} créé.`, tous.length ? 'erreur' : 'succes');
        apresCreation(choisi);
      } else {
        const tous: Probleme[] = [...(await nav.enregistrer(f))];
        if (lie && JSON.stringify(lie) !== JSON.stringify(edition.lie)) tous.push(...(await nav.enregistrer(lie)));
        setProblemes(tous);
        setModifie(false);
        notifier(tous.length ? `Enregistré, avec ${tous.length} problème(s) de schéma.` : 'Enregistré dans le brouillon.', tous.length ? 'erreur' : 'succes');
      }
    } catch (e) {
      notifier.erreur(e);
    } finally {
      setEnvoi(false);
    }
  };

  const supprimer = async () => {
    const refs = referencesA(nav.idx, f.id).filter(r => r.id !== lie?.id);
    const message =
      `Retirer « ${titre} » du brouillon ?` +
      (refs.length ? `\n\n${refs.length} élément(s) y font référence (${refs.slice(0, 4).map(r => nomDe(r)).join(', ')}${refs.length > 4 ? '…' : ''}) : les contrôles les signaleront.` : '') +
      '\n\nLa version publiée n’est pas touchée.';
    if (!window.confirm(message)) return;
    try {
      if (lie) await nav.supprimer(lie.id);
      await nav.supprimer(f.id);
      notifier('Retiré du brouillon.', 'succes');
      fermer();
    } catch (e) {
      notifier.erreur(e);
    }
  };

  // --- fermetures ---------------------------------------------------------------------------------
  const liaison = type === 'unit' ? nav.idx.liaisonDe.get(f.id) : undefined;
  const fermable = !edition.nouveau && (type === 'unit' || type === 'opening' || type === 'relationship');
  const fermeture = nav.fermetures.find(x => x.id === f.id) ?? (liaison ? nav.fermetures.find(x => x.id === liaison.id) : undefined);

  const problemesControles = (nav.controles?.problemes ?? []).filter(p => p.feature && (p.feature === f.id || p.feature === lie?.id));
  const source: Source | null = estLieu ? sourceDe(lie!) : type === 'repere' ? (f.properties.source ?? null) : sourceDe(f);

  return (
    <div className="proprietes">
      <header className="proprietes-entete">
        <div>
          <span className="surtitre">{edition.nouveau ? 'Création' : estLieu ? 'Lieu' : NOMS_TYPES[type]}</span>
          <h2>{titre}</h2>
          {!edition.nouveau && <code className="identifiant">{estLieu ? lie!.id : f.id}</code>}
        </div>
        <div className="proprietes-entete-droite">
          {type !== 'anchor' || estLieu ? <BadgeSource source={source} /> : null}
          <button className="bouton-icone" onClick={fermer} title="Fermer le panneau (Échap)" aria-label="Fermer le panneau">
            ×
          </button>
        </div>
      </header>

      {fermeture && (
        <div className="bandeau-ferme">
          <strong>Fermé{fermeture.id !== f.id ? ` (${nomDe(nav.idx.parId.get(fermeture.id)!)})` : ''}</strong>
          {fermeture.motif ? ` : ${fermeture.motif}` : ''}
          <small>
            {fermeture.auteur} · {dateCourte(fermeture.depuis)}
          </small>
          <button className="bouton bouton-petit" onClick={() => nav.rouvrir(fermeture.id).catch(notifier.erreur)}>
            Rouvrir
          </button>
        </div>
      )}

      {edition.nouveau && (
        <fieldset className="groupe">
          <legend>Identifiant</legend>
          <ChampTexte
            libelle="Clé"
            valeur={cleSaisie}
            placeholder={cle(suggestion)}
            changer={v => setCleSaisie(cle(v))}
            mono
            large
            aide={
              <>
                <code>{idPropose}</code> : il ne change plus ensuite.
              </>
            }
          />
        </fieldset>
      )}

      <div className="proprietes-corps">
        {type === 'unit' && <ChampsEspace p={f.properties} maj={maj} nouveau={edition.nouveau} />}
        {type === 'opening' && <ChampsPorte p={f.properties} maj={maj} />}
        {type === 'relationship' && <ChampsLiaison f={f} maj={maj} />}
        {type === 'repere' && <ChampsRepere p={f.properties} maj={maj} />}
        {type === 'section' && <ChampsZone p={f.properties} maj={maj} />}
        {type === 'amenity' && <ChampsEquipement p={f.properties} maj={maj} />}
        {type === 'level' && <ChampsPont p={f.properties} maj={maj} />}
        {estLieu && <ChampsLieu ancre={f.properties} occupant={lie!.properties} maj={maj} majLie={majLie} />}
        {edition.nouveau && type === 'anchor' && (
          <p className="aide">
            Un lieu (restaurant, bar, boutique) est un occupant posé sur une ancre. Pour des toilettes, un point
            d’information ou un défibrillateur, prenez plutôt l’outil « Équipement ».
          </p>
        )}
        {liaison && (
          <div className="encart">
            Fait partie de <button className="lien" onClick={() => nav.selectionner(liaison.id)}>{nomDe(liaison)}</button> (liaison
            verticale entre ponts).
          </div>
        )}

        {type !== 'anchor' && type !== 'level' && type !== 'repere' && !estLieu && (
          <EditeurSource source={f.properties.cf?.source} changer={s => maj(p => ((p.cf ??= {}).source = s))} />
        )}
        {type === 'repere' && <EditeurSource source={f.properties.source} changer={s => maj(p => (p.source = s))} />}
        {estLieu && <EditeurSource source={lie!.properties.cf?.source} changer={s => majLie(p => ((p.cf ??= {}).source = s))} />}
        {type === 'level' && <EditeurSource source={f.properties.cf?.source} changer={s => maj(p => (p.cf.source = s))} />}
      </div>

      {(problemes?.length || problemesControles.length) ? (
        <div className="problemes-feature">
          {problemes?.map((p, i) => (
            <div key={`s${i}`} className={`probleme probleme-${p.gravite}`}>
              <strong>Schéma</strong> {p.message}
            </div>
          ))}
          {problemesControles.map((p, i) => (
            <div key={`c${i}`} className={`probleme probleme-${p.gravite}`}>
              <strong>{p.gravite === 'erreur' ? 'Erreur' : p.gravite === 'alerte' ? 'Alerte' : 'Info'}</strong> {p.message}
            </div>
          ))}
          {!edition.nouveau && problemesControles.length > 0 && <small className="aide">Contrôles du dernier calcul ; relancés après chaque enregistrement.</small>}
        </div>
      ) : null}

      <div className="proprietes-actions">
        <button className="bouton bouton-principal" onClick={enregistrer} disabled={!modifie || envoi}>
          {envoi ? 'Enregistrement…' : edition.nouveau ? 'Créer' : 'Enregistrer'}
        </button>
        {modifie && !edition.nouveau && (
          <button
            className="bouton bouton-discret"
            onClick={() => {
              setF(clone(edition.feature));
              setLie(edition.lie && clone(edition.lie));
              setModifie(false);
              setProblemes(null);
            }}
          >
            Annuler
          </button>
        )}
        {edition.nouveau && (
          <button className="bouton bouton-discret" onClick={fermer}>
            Abandonner
          </button>
        )}
        {!edition.nouveau && type !== 'level' && (
          <button className="bouton bouton-danger" onClick={supprimer}>
            Supprimer
          </button>
        )}
      </div>

      {fermable && !fermeture && (
        <details className="groupe-repli">
          <summary>{liaison ? `Fermer ${liaison.properties.category === 'elevator' ? 'cet ascenseur' : 'cet escalier'} aujourd’hui` : type === 'relationship' ? 'Fermer aujourd’hui' : 'Fermer temporairement'}</summary>
          <p className="aide">
            Les itinéraires l’évitent tout de suite, sans republier le plan. {liaison ? 'Tous les ponts desservis sont concernés.' : ''}
          </p>
          <div className="ligne-champs">
            <input placeholder="Motif (ex. panne, travaux)" value={motif} onChange={e => setMotif(e.target.value)} />
            <button
              className="bouton bouton-danger"
              onClick={() =>
                nav
                  .fermer(liaison?.id ?? f.id, motif.trim())
                  .then(() => setMotif(''))
                  .catch(notifier.erreur)
              }
            >
              Fermer
            </button>
          </div>
          {liaison && (
            <button className="lien" onClick={() => nav.fermer(f.id, motif.trim()).catch(notifier.erreur)}>
              Ne fermer que cet espace (ce pont seulement)
            </button>
          )}
        </details>
      )}

      <details className="groupe-repli" onToggle={e => setJson((e.target as HTMLDetailsElement).open ? JSON.stringify(f, null, 1) : null)}>
        <summary>Modifier en JSON</summary>
        {json !== null && (
          <>
            <textarea className="mono editeur-json" rows={16} value={json} onChange={e => setJson(e.target.value)} spellCheck={false} />
            <button
              className="bouton bouton-petit"
              onClick={() => {
                try {
                  const suite = JSON.parse(json) as Feature;
                  if (!edition.nouveau && suite.id !== f.id) throw new Error('L’identifiant ne peut pas changer.');
                  if (suite.feature_type !== f.feature_type) throw new Error('Le type ne peut pas changer.');
                  setF(suite);
                  setModifie(true);
                  notifier('JSON appliqué : enregistrez pour l’écrire dans le brouillon.');
                } catch (e) {
                  notifier(`JSON invalide : ${messageErreur(e)}`, 'erreur');
                }
              }}
            >
              Appliquer
            </button>
          </>
        )}
      </details>
    </div>
  );
}

// --- champs par type ---------------------------------------------------------------------------------

type Maj = (fn: (p: Props, f: Feature) => void) => void;

function ChampNom({ p, maj, libelle = 'Nom (fr)', placeholder }: { p: Props; maj: Maj; libelle?: string; placeholder?: string }) {
  return <ChampTexte libelle={libelle} valeur={texte(p.name) ?? ''} placeholder={placeholder} changer={v => maj(q => {
    const l = avecLibelle(q.name, v);
    if (l) q.name = l;
    else delete q.name;
  })} large />;
}

function ChampFauteuil({ p, maj }: { p: Props; maj: Maj }) {
  const coche = Array.isArray(p.accessibility) && p.accessibility.includes('wheelchair');
  return (
    <ChampCase
      libelle="Accessible en fauteuil"
      valeur={coche}
      changer={v =>
        maj(q => {
          const liste: string[] = (q.accessibility ?? []).filter((x: string) => x !== 'wheelchair');
          if (v) liste.push('wheelchair');
          q.accessibility = liste.length ? liste : null;
        })
      }
    />
  );
}

function ChampRestriction({ p, maj }: { p: Props; maj: Maj }) {
  return (
    <ChampChoix
      libelle="Restriction"
      valeur={p.restriction ?? ''}
      vide="Aucune"
      options={RESTRICTIONS}
      changer={v => maj(q => (q.restriction = v || null))}
    />
  );
}

function ChampsEspace({ p, maj, nouveau }: { p: Props; maj: Maj; nouveau: boolean }) {
  const nav = useNavire();
  const cf = p.cf ?? {};
  const traversableDefaut = TRAVERSABLES.has(cf.type);
  const catalogue = cf.numero ? nav.brouillon.catalogue.cabines?.[cf.numero] : undefined;
  return (
    <>
      <div className="ligne-champs">
        <ChampChoix
          libelle="Type"
          valeur={cf.type}
          options={TYPES_ESPACE}
          changer={v =>
            maj(q => {
              // La catégorie IMDF suit le type, sauf si on l'avait choisie à la main.
              if (!q.category || q.category === CATEGORIE_IMDF[q.cf.type] || q.category === 'unspecified') q.category = CATEGORIE_IMDF[v] ?? 'unspecified';
              q.cf.type = v;
            })
          }
        />
        <ChampChoix libelle="Catégorie IMDF" valeur={p.category} options={CATEGORIES_UNIT} changer={v => maj(q => (q.category = v))} />
      </div>
      <ChampNom p={p} maj={maj} placeholder={cf.numero ? `Cabine ${cf.numero}` : undefined} />
      <div className="ligne-champs">
        <ChampTexte
          libelle="Numéro de cabine"
          valeur={cf.numero ?? ''}
          changer={v => maj(q => (q.cf.numero = v.trim() || null))}
          aide={cf.type === 'cabine' ? 'Clé de la réservation et des plans du check-in.' : undefined}
        />
        <ChampChoix
          libelle="Traversable"
          valeur={cf.traversable === undefined ? '' : cf.traversable ? 'oui' : 'non'}
          vide={`Selon le type (${traversableDefaut ? 'oui' : 'non'})`}
          options={[{ valeur: 'oui', libelle: 'Oui' }, { valeur: 'non', libelle: 'Non' }]}
          changer={v =>
            maj(q => {
              if (v === '') delete q.cf.traversable;
              else q.cf.traversable = v === 'oui';
            })
          }
        />
      </div>
      <div className="ligne-champs">
        <ChampChoix
          libelle="Côté"
          valeur={cf.cote ?? ''}
          vide="—"
          options={[{ valeur: 'babord', libelle: 'Bâbord' }, { valeur: 'tribord', libelle: 'Tribord' }, { valeur: 'axe', libelle: 'Axe' }]}
          changer={v => maj(q => (v ? (q.cf.cote = v) : delete q.cf.cote))}
        />
        <ChampChoix
          libelle="Tranche"
          valeur={cf.tranche ?? ''}
          vide="—"
          options={[{ valeur: 'avant', libelle: 'Avant' }, { valeur: 'milieu', libelle: 'Milieu' }, { valeur: 'arriere', libelle: 'Arrière' }]}
          changer={v => maj(q => (v ? (q.cf.tranche = v) : delete q.cf.tranche))}
        />
      </div>
      <div className="ligne-champs">
        <ChampFauteuil p={p} maj={maj} />
        <ChampRestriction p={p} maj={maj} />
      </div>
      {cf.role_demo !== undefined && cf.role_demo !== null && (
        <ChampTexte libelle="Rôle pendant la démonstration" valeur={cf.role_demo} changer={v => maj(q => (q.cf.role_demo = v || null))} large />
      )}
      {cf.type === 'cabine' && cf.numero && !nouveau && (
        <div className="encart">
          Catalogue :{' '}
          {catalogue ? (
            <>
              {CATEGORIES_CABINE.find(c => c.valeur === catalogue.categorie)?.libelle ?? String(catalogue.categorie ?? '—')},{' '}
              {String(catalogue.capacite ?? '—')} pers.{catalogue.accessiblePMR ? ', PMR' : ''}
              {catalogue.source === 'fictif' && <span className="badge-source badge-fictif">Fictif</span>}
            </>
          ) : (
            <span className="texte-alerte">absente du catalogue</span>
          )}
        </div>
      )}
    </>
  );
}

function ChoixEspace({ libelle, valeur, changer, exterieur }: { libelle: string; valeur: string; changer: (v: string) => void; exterieur?: boolean }) {
  const nav = useNavire();
  const unites = (nav.idx.parPont.get(nav.pontId)?.unit ?? []).map(u => ({ valeur: u.id, libelle: nomDe(u) })).sort((a, b) => a.libelle.localeCompare(b.libelle, 'fr', { numeric: true }));
  return <ChampChoix libelle={libelle} valeur={valeur} options={exterieur ? [{ valeur: 'exterieur', libelle: 'Extérieur (hors plan)' }, ...unites] : unites} changer={changer} />;
}

function ChampsPorte({ p, maj }: { p: Props; maj: Maj }) {
  const unites: string[] = p.cf?.unites ?? [];
  return (
    <>
      <ChampNom p={p} maj={maj} placeholder="Porte" />
      <div className="ligne-champs">
        <ChampChoix libelle="Catégorie IMDF" valeur={p.category} options={CATEGORIES_OPENING} changer={v => maj(q => (q.category = v))} />
        <ChampChoix
          libelle="Porte"
          valeur={p.door?.type ?? ''}
          vide="Non indiquée"
          options={[
            { valeur: 'open', libelle: 'Passage ouvert' },
            { valeur: 'swinging', libelle: 'Battante' },
            { valeur: 'sliding', libelle: 'Coulissante' },
            { valeur: 'revolving', libelle: 'Tambour' },
            { valeur: 'shutter', libelle: 'Rideau' },
          ]}
          changer={v => maj(q => (q.door = v ? { ...(q.door ?? {}), type: v } : null))}
        />
      </div>
      <div className="ligne-champs">
        <ChoixEspace libelle="Relie" valeur={unites[0] ?? ''} changer={v => maj(q => (q.cf.unites = [v, ...unites.slice(1)]))} />
        <ChoixEspace libelle="et" valeur={unites[1] ?? ''} exterieur changer={v => maj(q => (q.cf.unites = [unites[0], v]))} />
      </div>
      <div className="ligne-champs">
        <ChampFauteuil p={p} maj={maj} />
        <ChampCase libelle="Sans marche" valeur={p.cf?.sans_marche} changer={v => maj(q => (q.cf.sans_marche = v))} />
        <ChampCase libelle="Automatique" valeur={p.door?.automatic} changer={v => maj(q => (q.door = { ...(q.door ?? { type: null }), automatic: v }))} />
      </div>
    </>
  );
}

function ChampsLiaison({ f, maj }: { f: Feature; maj: Maj }) {
  const nav = useNavire();
  const p = f.properties;
  return (
    <>
      <ChampNom p={p} maj={maj} />
      <div className="ligne-champs">
        <ChampChoix libelle="Catégorie IMDF" valeur={p.category} options={CATEGORIES_RELATIONSHIP} changer={v => maj(q => (q.category = v))} />
        <ChampChoix libelle="Sens" valeur={p.direction} options={[{ valeur: 'undirected', libelle: 'Dans les deux sens' }, { valeur: 'directed', libelle: 'Sens unique' }]} changer={v => maj(q => (q.direction = v))} />
      </div>
      <div className="ligne-champs">
        <ChampTexte libelle="Couleur de la signalétique" valeur={p.cf?.couleur ?? ''} placeholder="rouge" changer={v => maj(q => (q.cf.couleur = v.trim() || null))} />
        <ChampTexte libelle="Pictogramme" valeur={p.cf?.pictogramme ?? ''} placeholder="étoile de mer" changer={v => maj(q => (q.cf.pictogramme = v.trim() || null))} />
      </div>
      <div className="ligne-champs">
        <ChampCase libelle="Sans marche (accessible PMR)" valeur={p.cf?.sans_marche} changer={v => maj(q => (q.cf.sans_marche = v))} />
        <ChampNombre libelle="Longueur par pont" unite="m" valeur={p.cf?.longueur_m} changer={v => maj(q => (q.cf.longueur_m = v))} aide="Si mesurée (escalier hélicoïdal…)." />
      </div>
      <ChampTexte libelle="Horaires (format OSM)" valeur={p.hours ?? ''} placeholder="Mo-Su 07:00-23:00" changer={v => maj(q => (q.hours = v.trim() || null))} large />
      <fieldset className="groupe">
        <legend>Ponts desservis</legend>
        <ul className="liste-compacte">
          {(p.intermediary ?? []).map((r: { id: string }) => {
            const u = nav.idx.parId.get(r.id);
            const pont = u ? nav.idx.parId.get(u.properties.level_id) : undefined;
            return (
              <li key={r.id}>
                <button className="lien" onClick={() => nav.selectionner(r.id, { centrer: true })}>
                  {texte(pont?.properties.name) ?? '?'} : {u ? nomDe(u) : <span className="texte-alerte">{r.id} (introuvable)</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <small className="aide">Pour ajouter ou retirer un pont desservi, modifiez la liste « intermediary » en JSON.</small>
      </fieldset>
    </>
  );
}

function ChampsRepere({ p, maj }: { p: Props; maj: Maj }) {
  const nav = useNavire();
  const contenuAuto = (code: string) => `cfnav://${nav.code}/repere/${code}`;
  return (
    <>
      <div className="ligne-champs">
        <ChampChoix
          libelle="Type"
          valeur={p.type}
          options={[{ valeur: 'qr', libelle: 'QR « Scan & Go »' }, { valeur: 'plaque', libelle: 'Plaque de porte' }, { valeur: 'panneau', libelle: 'Panneau « Vous êtes ici »' }]}
          changer={v => maj(q => (q.type = v))}
        />
        <ChampTexte
          libelle="Code affiché"
          valeur={p.code ?? ''}
          changer={v =>
            maj(q => {
              const auto = q.contenu === contenuAuto(q.code ?? '');
              q.code = v.trim() || null;
              if (auto && q.type === 'qr') q.contenu = contenuAuto(v.trim());
            })
          }
        />
      </div>
      <ChampTexte libelle="Contenu lu par le téléphone" valeur={p.contenu} changer={v => maj(q => (q.contenu = v))} mono large />
      <ChoixEspace libelle="Espace" valeur={p.unit_id} changer={v => maj(q => (q.unit_id = v))} />
      <div className="ligne-champs trois">
        <ChampNombre libelle="Orientation" unite="°" valeur={p.orientation_deg} changer={v => maj(q => (q.orientation_deg = v))} />
        <ChampNombre libelle="Hauteur" unite="m" valeur={p.hauteur_m} changer={v => maj(q => (q.hauteur_m = v))} />
        <ChampNombre libelle="Taille" unite="m" valeur={p.taille_m} changer={v => maj(q => (q.taille_m = v))} />
      </div>
      <small className="aide">Orientation : direction vers laquelle regarde l’affiche, en degrés depuis l’axe x (vers l’avant). Vide si non relevée.</small>
    </>
  );
}

function ChampsZone({ p, maj }: { p: Props; maj: Maj }) {
  const nav = useNavire();
  const liaisons: string[] = p.cf?.liaisons ?? [];
  return (
    <>
      <ChampNom p={p} maj={maj} />
      <div className="ligne-champs">
        <ChampChoix libelle="Catégorie IMDF" valeur={p.category} options={CATEGORIES_SECTION} changer={v => maj(q => (q.category = v))} />
        <ChampChoix libelle="Type" valeur={p.cf?.type ?? ''} vide="—" options={[{ valeur: 'zone-garage', libelle: 'Zone de garage' }, { valeur: 'tranche', libelle: 'Tranche' }, { valeur: 'autre', libelle: 'Autre' }]} changer={v => maj(q => (v ? ((q.cf ??= {}).type = v) : delete q.cf?.type))} />
      </div>
      <div className="ligne-champs">
        <ChampTexte libelle="Couleur" valeur={p.cf?.couleur ?? ''} changer={v => maj(q => ((q.cf ??= {}).couleur = v.trim() || null))} />
        <ChampTexte libelle="Pictogramme" valeur={p.cf?.pictogramme ?? ''} changer={v => maj(q => ((q.cf ??= {}).pictogramme = v.trim() || null))} />
      </div>
      <fieldset className="groupe">
        <legend>Escaliers et ascenseurs à prendre depuis la zone</legend>
        {[...nav.idx.parId.values()]
            .filter(r => r.feature_type === 'relationship')
            .map(r => (
              <ChampCase
                key={r.id}
                libelle={nomDe(r) + (r.properties.cf?.couleur ? ` (${r.properties.cf.couleur})` : '')}
                valeur={liaisons.includes(r.id)}
                changer={v => maj(q => ((q.cf ??= {}).liaisons = v ? [...liaisons, r.id] : liaisons.filter(x => x !== r.id)))}
              />
            ))}
      </fieldset>
    </>
  );
}

function ChampsEquipement({ p, maj }: { p: Props; maj: Maj }) {
  return (
    <>
      <ChampNom p={p} maj={maj} />
      <ChampChoix libelle="Catégorie IMDF" valeur={p.category} options={CATEGORIES_AMENITY} changer={v => maj(q => (q.category = v))} />
      <ChoixEspace libelle="Espace" valeur={p.unit_ids?.[0] ?? ''} changer={v => maj(q => (q.unit_ids = [v, ...(q.unit_ids ?? []).slice(1)]))} />
      <ChampTexte libelle="Horaires (format OSM)" valeur={p.hours ?? ''} placeholder="Mo-Su 08:00-22:00" changer={v => maj(q => (q.hours = v.trim() || null))} large />
      <ChampTexte libelle="Description" valeur={p.cf?.description ?? ''} changer={v => maj(q => ((q.cf ??= {}).description = v || null))} large />
      <ChampFauteuil p={p} maj={maj} />
    </>
  );
}

function ChampsLieu({ ancre, occupant, maj, majLie }: { ancre: Props; occupant: Props; maj: Maj; majLie: (fn: (p: Props) => void) => void }) {
  return (
    <>
      <ChampTexte
        libelle="Nom (fr)"
        valeur={texte(occupant.name) ?? ''}
        placeholder="Dolce Vita"
        changer={v => majLie(q => (q.name = avecLibelle(q.name, v) ?? { fr: '' }))}
        large
      />
      <ChampChoix libelle="Catégorie IMDF" valeur={occupant.category} options={CATEGORIES_OCCUPANT} changer={v => majLie(q => (q.category = v))} />
      <ChampTexte libelle="Horaires (format OSM)" valeur={occupant.hours ?? ''} placeholder="Mo-Su 19:00-22:30" changer={v => majLie(q => (q.hours = v.trim() || null))} large />
      <ChampTexte libelle="Description" valeur={occupant.cf?.description ?? ''} changer={v => majLie(q => ((q.cf ??= {}).description = v || null))} large />
      <ChoixEspace libelle="Espace" valeur={ancre.unit_id} changer={v => maj(q => (q.unit_id = v))} />
    </>
  );
}

function ChampsPont({ p, maj }: { p: Props; maj: Maj }) {
  return (
    <>
      <div className="ligne-champs">
        <ChampTexte libelle="Nom" valeur={texte(p.name) ?? ''} changer={v => maj(q => (q.name = avecLibelle(q.name, v) ?? q.name))} />
        <ChampTexte libelle="Nom court" valeur={texte(p.short_name) ?? ''} changer={v => maj(q => (q.short_name = avecLibelle(q.short_name, v) ?? q.short_name))} />
      </div>
      <div className="ligne-champs">
        <ChampNombre libelle="Ordinal (n° de pont)" pas={1} valeur={p.ordinal} changer={v => maj(q => (q.ordinal = v ?? 0))} />
        <ChampNombre libelle="Altitude du plancher" unite="m" valeur={p.cf?.altitude_m} changer={v => maj(q => (q.cf.altitude_m = v ?? 0))} />
      </div>
      <div className="ligne-champs">
        <ChampChoix libelle="Catégorie" valeur={p.category ?? 'unspecified'} options={[{ valeur: 'unspecified', libelle: 'Pont' }, { valeur: 'parking', libelle: 'Garage' }]} changer={v => maj(q => (q.category = v))} />
        <ChampCase libelle="Ouvert aux passagers" valeur={p.cf?.public} changer={v => maj(q => (q.cf.public = v))} />
      </div>
    </>
  );
}


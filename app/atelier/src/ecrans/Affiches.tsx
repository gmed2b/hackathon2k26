/**
 * Affiches QR à imprimer : une par repère, avec le QR (paquet qrcode), le code en gros, le pont et le lieu.
 * Mise en page d'impression dans styles.css (@media print) : deux affiches par feuille A4.
 * Export IMDF : l'archive zip produite par l'API (OGC 20-094).
 */
import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { api, telecharger } from '../api';
import { Chargement, Erreur, useChargement, useNotifier } from '../commun';
import { pluriel } from '../format';
import type { Affiche } from '../types';
import { useNavire } from './contexte';

export function Affiches() {
  const nav = useNavire();
  const notifier = useNotifier();
  // On imprime d'abord la dernière version publiée : c'est elle que les téléphones connaissent.
  const derniere = nav.versions.at(-1)?.numero;
  const [version, setVersion] = useState(derniere ? String(derniere) : 'brouillon');
  const [pont, setPont] = useState('');
  const [exportEnCours, setExportEnCours] = useState(false);
  const affiches = useChargement(() => api.affiches(nav.code, version), [nav.code, version, nav.brouillon.empreinte]);

  const visibles = useMemo(() => (affiches.donnees ?? []).filter(a => !pont || a.pont === pont), [affiches.donnees, pont]);
  const ponts = useMemo(() => [...new Set((affiches.donnees ?? []).map(a => a.pont).filter((p): p is string => !!p))], [affiches.donnees]);
  const sansOrientation = visibles.filter(a => a.orientation_deg === null).length;

  const exporter = async () => {
    setExportEnCours(true);
    try {
      telecharger(await api.exportImdf(nav.code, version), `${nav.code}-imdf-${version}.zip`);
    } catch (e) {
      notifier.erreur(e);
    } finally {
      setExportEnCours(false);
    }
  };

  return (
    <div className="page page-affiches">
      <div className="page-titre pas-imprime">
        <div>
          <h2>Affiches QR</h2>
          <p className="sous-titre">
            Une affiche par repère « Scan & Go ». Le téléphone lit le contenu du QR et sait où il est, sans réseau. Le code
            affiché en gros sert si l’appareil photo ne lit pas le QR.
          </p>
        </div>
        <div className="actions-titre">
          <button className="bouton" onClick={() => void exporter()} disabled={exportEnCours} title="Archive IMDF (OGC 20-094) du navire">
            {exportEnCours ? 'Export…' : 'Export IMDF'}
          </button>
          <button className="bouton bouton-principal" onClick={() => window.print()} disabled={!visibles.length}>
            Imprimer
          </button>
        </div>
      </div>
      <div className="barre-filtres pas-imprime">
        <label className="champ">
          <span>Version</span>
          <select value={version} onChange={e => setVersion(e.target.value)}>
            <option value="brouillon">Brouillon</option>
            {[...nav.versions].reverse().map(v => (
              <option key={v.numero} value={String(v.numero)}>
                Version {v.numero} publiée
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          <span>Pont</span>
          <select value={pont} onChange={e => setPont(e.target.value)}>
            <option value="">Tous</option>
            {ponts.map(p => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <span className="discret">
          {pluriel(visibles.length, 'affiche')}
          {sansOrientation > 0 && ` · orientation à relever pour ${sansOrientation}`}
        </span>
      </div>
      {affiches.erreur ? <Erreur erreur={affiches.erreur} reessayer={affiches.recharger} /> : null}
      {!affiches.donnees && !affiches.erreur && <Chargement />}
      {version === 'brouillon' && (
        <p className="bandeau-info pas-imprime">
          Affiches du brouillon : imprimez plutôt celles d’une version publiée, pour que les téléphones les reconnaissent.
        </p>
      )}
      <div className="affiches">
        {visibles.map(a => (
          <AfficheQr key={a.id} affiche={a} nom={nav.brouillon.modele.manifest.nom} voir={() => nav.selectionner(a.id, { centrer: true, onglet: 'plan' })} />
        ))}
      </div>
    </div>
  );
}

function AfficheQr({ affiche: a, nom, voir }: { affiche: Affiche; nom: string; voir: () => void }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let actif = true;
    QRCode.toString(a.contenu, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#252b6a', light: '#ffffff' } })
      .then(s => actif && setSvg(s))
      .catch(() => actif && setSvg(''));
    return () => {
      actif = false;
    };
  }, [a.contenu]);
  return (
    <article className="affiche">
      <header>
        <span className="affiche-marque">Corsica Ferries</span>
        <span>{nom}</span>
      </header>
      <p className="affiche-appel">Scannez pour vous repérer à bord</p>
      {/* SVG produit localement par le paquet qrcode (chemins seulement). */}
      <div className="affiche-qr" dangerouslySetInnerHTML={{ __html: svg }} role="img" aria-label={`QR ${a.contenu}`} />
      <div className="affiche-code">{a.code ?? '—'}</div>
      <div className="affiche-lieu">
        {a.pont}
        {a.lieu ? ` · ${a.lieu}` : ''}
      </div>
      <footer>
        <span className="mono">{a.contenu}</span>
        <button className="lien pas-imprime" onClick={voir}>
          Voir sur le plan
        </button>
      </footer>
    </article>
  );
}

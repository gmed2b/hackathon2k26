/** Champs de formulaire compacts, et le badge de provenance (règle « pas de faux »). */
import type { ReactNode } from 'react';
import { etatSource, METHODES } from '../modele';
import type { Source } from '../types';

export function Champ({ libelle, aide, children, large }: { libelle: string; aide?: ReactNode; children: ReactNode; large?: boolean }) {
  return (
    <label className={large ? 'champ champ-large' : 'champ'}>
      <span>{libelle}</span>
      {children}
      {aide && <small className="aide">{aide}</small>}
    </label>
  );
}

export function ChampTexte(props: { libelle: string; valeur: string | null | undefined; changer: (v: string) => void; aide?: ReactNode; placeholder?: string; large?: boolean; mono?: boolean }) {
  return (
    <Champ libelle={props.libelle} aide={props.aide} large={props.large}>
      <input
        className={props.mono ? 'mono' : undefined}
        value={props.valeur ?? ''}
        placeholder={props.placeholder}
        onChange={e => props.changer(e.target.value)}
      />
    </Champ>
  );
}

export function ChampNombre(props: { libelle: string; valeur: number | null | undefined; changer: (v: number | null) => void; aide?: ReactNode; pas?: number; unite?: string }) {
  return (
    <Champ libelle={props.libelle} aide={props.aide}>
      <span className="avec-unite">
        <input
          type="number"
          step={props.pas ?? 'any'}
          value={props.valeur ?? ''}
          onChange={e => props.changer(e.target.value === '' ? null : Number(e.target.value))}
        />
        {props.unite && <span>{props.unite}</span>}
      </span>
    </Champ>
  );
}

export function ChampChoix<T extends string>(props: {
  libelle: string;
  valeur: T | null | undefined;
  options: readonly (T | { valeur: T; libelle: string })[];
  changer: (v: T) => void;
  aide?: ReactNode;
  vide?: string;
}) {
  const options = props.options.map(o => (typeof o === 'string' ? { valeur: o, libelle: o } : o));
  const connue = props.valeur == null || props.valeur === ('' as T) || options.some(o => o.valeur === props.valeur);
  return (
    <Champ libelle={props.libelle} aide={props.aide}>
      <select value={props.valeur ?? ''} onChange={e => props.changer(e.target.value as T)}>
        {props.vide !== undefined && <option value="">{props.vide}</option>}
        {!connue && <option value={props.valeur ?? ''}>{props.valeur}</option>}
        {options.map(o => (
          <option key={o.valeur} value={o.valeur}>
            {o.libelle}
          </option>
        ))}
      </select>
    </Champ>
  );
}

export function ChampCase(props: { libelle: string; valeur: boolean | null | undefined; changer: (v: boolean) => void; aide?: ReactNode }) {
  const caseACocher = (
    <label className="champ-case">
      <input type="checkbox" checked={!!props.valeur} onChange={e => props.changer(e.target.checked)} />
      <span>{props.libelle}</span>
    </label>
  );
  if (!props.aide) return caseACocher;
  return (
    <div>
      {caseACocher}
      <small className="aide">{props.aide}</small>
    </div>
  );
}

export function BadgeSource({ source }: { source: Source | null | undefined }) {
  const e = etatSource(source);
  const titre = source
    ? [source.document, METHODES.find(m => m.valeur === source.methode)?.libelle, source.verifie ? 'vérifié' : 'non vérifié', source.note]
        .filter(Boolean)
        .join(' · ')
    : 'Aucune source indiquée';
  return (
    <span className={`badge-source badge-${e.niveau}`} title={titre}>
      {e.libelle}
    </span>
  );
}

/** Provenance d'une donnée : document, méthode, vérifiée ou non, note. */
export function EditeurSource({ source, changer }: { source: Source | null | undefined; changer: (s: Source) => void }) {
  const s: Source = source ?? { document: '' };
  return (
    <fieldset className="groupe">
      <legend>
        Provenance <BadgeSource source={source} />
      </legend>
      <ChampTexte libelle="Document" valeur={s.document} changer={v => changer({ ...s, document: v })} large />
      <div className="ligne-champs">
        <ChampChoix
          libelle="Méthode"
          valeur={s.methode ?? ''}
          vide="Non indiquée"
          options={METHODES}
          changer={v => {
            const suite = { ...s, methode: v || undefined } as Source;
            if (!v) delete suite.methode;
            changer(suite);
          }}
        />
        <ChampCase libelle="Vérifié sur place" valeur={s.verifie} changer={v => changer({ ...s, verifie: v })} />
      </div>
      <Champ libelle="Note" large>
        <textarea
          rows={2}
          value={s.note ?? ''}
          onChange={e => {
            const { note: _ancienne, ...reste } = s;
            changer(e.target.value ? { ...reste, note: e.target.value } : reste);
          }}
        />
      </Champ>
    </fieldset>
  );
}

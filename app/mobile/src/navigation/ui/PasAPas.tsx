import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icone } from '../../composants/Icone';
import { PictogrammeZone } from '../../composants/Pictogramme';
import { couleurGarage, nomPictogramme } from '../../garages';
import { couleurs, espace, police, rayons } from '../../theme';
import { arrondirDistance, type Consignes, type Etape } from '../consignes';
import type { Suivi } from '../progression';
import { PictoEtape } from './PictoEtape';

/**
 * Le pas à pas du guidage, comme un GPS :
 * - `BarreConsigne`, en haut de l'écran : la consigne en cours, en grand, avec son pictogramme et ce qui suit ;
 * - `ListeEtapes`, dans le panneau du bas déplié : toutes les étapes, celle en cours mise en avant.
 */

/** Ce qui est écrit et dessiné sur les panneaux à suivre : « Vert · Poisson ». */
function signaletique(e: Etape): string | null {
  if (!e.couleur && !e.pictogramme) return null;
  return [e.couleur ? nomPictogramme(couleurGarage({ couleur: e.couleur }).nom) : null, nomPictogramme(e.pictogramme ?? null)].filter(Boolean).join(' · ');
}

const minuscule = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

type PropsBarre = {
  consignes: Consignes;
  etape: number;
  suivi: Suivi | null;
  nomNiveau: (id: string) => string;
  /** Toucher la barre redit la consigne. */
  onRepeter: () => void;
};

export function BarreConsigne({ consignes, etape, suivi, nomNiveau, onRepeter }: PropsBarre) {
  const e = consignes.etapes[etape];
  const arrive = e.type === 'arrivee';
  const suivante = !arrive ? consignes.etapes[etape + 1] : null;
  const alerte = suivi?.etat === 'depasse' || suivi?.etat === 'hors-itineraire';
  // À l'arrivée, le message du suivi (« Vous y êtes : … ») redirait le titre : on garde le détail.
  const message = suivi?.etat === 'arrive' ? null : suivi?.message;
  const sousTexte = message ?? e.detail ?? (e.versNiveau ? `Sortie : ${nomNiveau(e.versNiveau)}` : null);
  const panneaux = signaletique(e);
  const dans = suivi?.versProchaine != null && suivante ? arrondirDistance(suivi.versProchaine) : null;

  return (
    <View style={styles.barre}>
      <Pressable
        onPress={onRepeter}
        accessibilityRole="button"
        accessibilityLabel={`Étape ${etape + 1} sur ${consignes.etapes.length}. ${e.texte}.${sousTexte ? ` ${sousTexte}.` : ''}`}
        accessibilityHint="Touchez pour réentendre la consigne"
        accessibilityLiveRegion="polite"
        style={({ pressed }) => [styles.consigne, pressed && styles.appui]}
      >
        <View style={[styles.picto, arrive && styles.pictoArrivee]}>
          <PictoEtape picto={e.picto} taille={52} couleur={couleurs.marine} />
        </View>
        <View style={styles.textes}>
          <Text style={styles.texte} maxFontSizeMultiplier={1.4} numberOfLines={3}>
            {e.texte}
          </Text>
          {sousTexte ? (
            <Text style={[styles.detail, alerte && styles.detailAlerte]} maxFontSizeMultiplier={1.4} numberOfLines={2}>
              {sousTexte}
            </Text>
          ) : null}
          {panneaux ? (
            <View style={[styles.panneaux, { backgroundColor: couleurGarage({ couleur: e.couleur ?? null }).fond }]}>
              {e.pictogramme ? <PictogrammeZone nom={e.pictogramme} taille={20} /> : null}
              <Text style={styles.panneauxTexte} maxFontSizeMultiplier={1.3}>
                {panneaux}
              </Text>
            </View>
          ) : null}
        </View>
      </Pressable>
      {suivante ? (
        <View style={styles.pied} accessible accessibilityLabel={`Ensuite : ${suivante.texte}`}>
          <Text style={styles.ensuiteLibelle} maxFontSizeMultiplier={1.3}>
            {dans != null ? `Dans ${dans} m` : 'Ensuite'}
          </Text>
          <PictoEtape picto={suivante.picto} taille={20} couleur={couleurs.blanc} />
          <Text style={styles.ensuiteTexte} numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {minuscule(suivante.texte)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

type PropsListe = {
  consignes: Consignes;
  etape: number;
  nomNiveau: (id: string) => string;
  onChoisir: (i: number) => void;
};

/** Toutes les étapes du trajet. Toucher une étape la rend courante (pour reprendre où l'on est). */
export function ListeEtapes({ consignes, etape, nomNiveau, onChoisir }: PropsListe) {
  let niveau: string | null = null;
  return (
    <View style={styles.liste}>
      {consignes.etapes.map((e, i) => {
        const courante = i === etape;
        const faite = i < etape;
        const changeNiveau = e.niveau !== niveau;
        niveau = e.niveau;
        const panneaux = signaletique(e);
        return (
          <View key={i}>
            {changeNiveau ? (
              <Text style={styles.niveau} accessibilityRole="header">
                {nomNiveau(e.niveau).toLocaleUpperCase('fr-FR')}
              </Text>
            ) : null}
            <Pressable
              onPress={() => onChoisir(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: courante }}
              accessibilityLabel={`Étape ${i + 1}${courante ? ', en cours' : faite ? ', faite' : ''}. ${e.texte}.${e.detail ? ` ${e.detail}.` : ''}`}
              accessibilityHint="Reprendre le guidage à cette étape"
              style={({ pressed }) => [styles.ligne, courante && styles.ligneCourante, pressed && styles.appui]}
            >
              <View style={[styles.ligneP, courante && styles.lignePCourante, faite && styles.lignePFaite]}>
                <PictoEtape picto={e.picto} taille={30} couleur={couleurs.marine} />
              </View>
              <View style={styles.textes}>
                <Text style={[styles.ligneTexte, faite && styles.ligneTexteFaite]} maxFontSizeMultiplier={1.6}>
                  {e.texte}
                </Text>
                {e.detail || panneaux ? (
                  <Text style={styles.ligneDetail} maxFontSizeMultiplier={1.6}>
                    {e.detail ?? `Panneaux ${panneaux}`}
                  </Text>
                ) : null}
              </View>
              {courante ? <Icone nom="navigate" taille={20} couleur={couleurs.marine} /> : faite ? <Icone nom="checkmark" taille={20} couleur={couleurs.succes} /> : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  appui: { opacity: 0.75 },
  barre: { backgroundColor: couleurs.marine, borderRadius: rayons.l, overflow: 'hidden' },
  consigne: { flexDirection: 'row', alignItems: 'flex-start', gap: espace.m, padding: espace.m },
  picto: { width: 68, height: 68, borderRadius: rayons.m, backgroundColor: couleurs.jaune, alignItems: 'center', justifyContent: 'center' },
  pictoArrivee: { backgroundColor: couleurs.blanc },
  textes: { flex: 1, gap: 2 },
  texte: { fontFamily: police, fontSize: 23, lineHeight: 28, fontWeight: '700', color: couleurs.blanc },
  detail: { fontFamily: police, fontSize: 15, lineHeight: 20, fontWeight: '500', color: couleurs.texteSurMarineDoux },
  detailAlerte: { color: couleurs.jaune, fontWeight: '700' },
  panneaux: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.xs,
    borderRadius: rayons.pilule,
    paddingHorizontal: espace.s,
    paddingVertical: 2,
    marginTop: espace.xs,
  },
  panneauxTexte: { fontFamily: police, fontSize: 14, fontWeight: '700', color: couleurs.blanc },
  pied: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
    paddingHorizontal: espace.m,
    paddingVertical: espace.s,
    backgroundColor: couleurs.marineFonce,
  },
  ensuiteLibelle: { fontFamily: police, fontSize: 14, fontWeight: '700', color: couleurs.jaune },
  ensuiteTexte: { flex: 1, fontFamily: police, fontSize: 14, fontWeight: '600', color: couleurs.blanc },
  liste: { gap: espace.xs },
  niveau: { fontFamily: police, fontSize: 13, fontWeight: '700', letterSpacing: 1.2, color: couleurs.texteSecondaire, marginTop: espace.s, marginBottom: 2 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espace.m, minHeight: 56, paddingVertical: espace.s, paddingHorizontal: espace.s, borderRadius: rayons.m },
  ligneCourante: { backgroundColor: couleurs.grisBleuClair, borderWidth: 2, borderColor: couleurs.marine },
  ligneP: { width: 44, height: 44, borderRadius: rayons.s, backgroundColor: couleurs.grisBleuClair, alignItems: 'center', justifyContent: 'center' },
  lignePCourante: { backgroundColor: couleurs.jaune },
  lignePFaite: { opacity: 0.55 },
  ligneTexte: { fontFamily: police, fontSize: 16, lineHeight: 21, fontWeight: '700', color: couleurs.marine },
  ligneTexteFaite: { color: couleurs.texteSecondaire },
  ligneDetail: { fontFamily: police, fontSize: 14, lineHeight: 19, color: couleurs.texteSecondaire },
});

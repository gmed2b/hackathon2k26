import { StyleSheet, Text, View } from 'react-native';

import { Bouton } from '../../composants/elements';
import { PictogrammeZone } from '../../composants/Pictogramme';
import { couleurGarage, nomPictogramme } from '../../garages';
import { couleurs, espace, police, rayons, texte } from '../../theme';
import { arrondirDistance, type Consignes } from '../consignes';
import type { Suivi } from '../progression';
import { PictoEtape } from './PictoEtape';

type Props = {
  consignes: Consignes;
  etape: number;
  suivi: Suivi | null;
  /** Nom du niveau de l'étape (« R+1 », « pont 7 »). */
  nomNiveau: (id: string) => string;
  onPrecedente: () => void;
  onSuivante: () => void;
  onJySuis: () => void;
  onScanner: (() => void) | null;
  onRepeter: () => void;
};

/** Mode C « Pas à pas » : une étape par écran, grand pictogramme, consigne courte, boutons. */
export function PasAPas({ consignes, etape, suivi, nomNiveau, onPrecedente, onSuivante, onJySuis, onScanner, onRepeter }: Props) {
  const e = consignes.etapes[etape];
  const total = consignes.etapes.length;
  const arrive = e.type === 'arrivee';
  const transport = e.type === 'escalier' || e.type === 'ascenseur';
  const prochaine = suivi?.versProchaine != null && !arrive ? consignes.etapes[etape + 1] : null;

  return (
    <View style={styles.racine}>
      <View
        style={[styles.carte, arrive && styles.carteArrivee]}
        accessible
        accessibilityRole="summary"
        accessibilityLabel={`Étape ${etape + 1} sur ${total}. ${e.texte}.${e.detail ? ` ${e.detail}.` : ''}`}
        accessibilityLiveRegion="polite"
      >
        <Text style={styles.compteur}>
          {arrive ? 'ARRIVÉE' : `ÉTAPE ${etape + 1} SUR ${total}`} · {nomNiveau(e.niveau).toLocaleUpperCase('fr-FR')}
        </Text>
        <View style={[styles.picto, arrive && styles.pictoArrivee]}>
          <PictoEtape picto={e.picto} taille={116} />
        </View>
        {e.couleur || e.pictogramme ? (
          // Signalétique de l'escalier ou de l'ascenseur : la couleur et le pictogramme des panneaux du bord.
          <View style={[styles.signaletique, { backgroundColor: couleurGarage({ couleur: e.couleur ?? null }).fond }]}>
            {e.pictogramme ? <PictogrammeZone nom={e.pictogramme} taille={30} /> : null}
            <Text style={styles.signaletiqueTexte}>
              {/* « Vert · Poisson » : ce qui est écrit et dessiné sur les panneaux à suivre. */}
              {[e.couleur ? nomPictogramme(couleurGarage({ couleur: e.couleur }).nom) : null, nomPictogramme(e.pictogramme ?? null)]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        ) : null}
        <Text style={styles.texte} maxFontSizeMultiplier={2}>
          {e.texte}
        </Text>
        {e.detail ? (
          <Text style={styles.detail} maxFontSizeMultiplier={2}>
            {e.detail}
          </Text>
        ) : null}
        {e.versNiveau ? <Text style={styles.detail}>Sortie : {nomNiveau(e.versNiveau)}</Text> : null}
      </View>

      {suivi?.message ? (
        <View style={[styles.message, suivi.etat === 'depasse' || suivi.etat === 'hors-itineraire' ? styles.messageAlerte : null]} accessibilityLiveRegion="assertive">
          <Text style={styles.messageTexte}>{suivi.message}</Text>
        </View>
      ) : null}
      {prochaine && suivi?.versProchaine != null ? (
        <Text style={styles.ensuite}>
          Dans {arrondirDistance(suivi.versProchaine)} m : {prochaine.texte.charAt(0).toLowerCase() + prochaine.texte.slice(1)}
        </Text>
      ) : null}

      <View style={styles.rangee}>
        <Bouton titre="Précédente" icone="chevron-back" variante="contour" onPress={onPrecedente} desactive={etape === 0} style={styles.moitie} indication="Revient à l’étape précédente" />
        <Bouton titre="Suivante" icone="chevron-forward" onPress={onSuivante} desactive={arrive} style={styles.moitie} indication="Passe à l’étape suivante" />
      </View>
      {!arrive ? <Bouton titre="J’y suis" icone="checkmark-circle-outline" variante="marine" onPress={onJySuis} indication="Termine le guidage : vous êtes arrivé" /> : null}
      {onScanner && (transport || etape === 0) && !arrive ? (
        <Bouton titre="Scanner le QR du palier" icone="qr-code-outline" variante="secondaire" onPress={onScanner} indication="Valide l’étape avec le QR code du panneau" />
      ) : null}
      <Bouton titre="Répéter la consigne" icone="volume-high-outline" variante="contour" onPress={onRepeter} />
    </View>
  );
}

const styles = StyleSheet.create({
  racine: { gap: espace.m },
  carte: {
    backgroundColor: couleurs.blanc,
    borderRadius: rayons.l,
    padding: espace.xl,
    alignItems: 'center',
    gap: espace.m,
    borderWidth: 2,
    borderColor: couleurs.grisBleu,
  },
  carteArrivee: { borderColor: couleurs.succes },
  compteur: { ...texte.libelle, textAlign: 'center' },
  picto: {
    width: 152,
    height: 152,
    borderRadius: rayons.l,
    backgroundColor: couleurs.jaune,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pictoArrivee: { backgroundColor: couleurs.grisBleuClair },
  signaletique: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espace.s,
    borderRadius: rayons.pilule,
    paddingHorizontal: espace.m,
    paddingVertical: espace.xs,
  },
  signaletiqueTexte: { fontFamily: police, fontSize: 17, fontWeight: '700', color: couleurs.blanc },
  texte: { fontFamily: police, fontSize: 28, lineHeight: 34, fontWeight: '700', color: couleurs.marine, textAlign: 'center' },
  detail: { fontFamily: police, fontSize: 18, lineHeight: 25, fontWeight: '500', color: couleurs.texte, textAlign: 'center' },
  message: { backgroundColor: couleurs.grisBleuClair, borderRadius: rayons.m, padding: espace.m, borderWidth: 1, borderColor: couleurs.grisBleu },
  messageAlerte: { backgroundColor: '#FDECEC', borderColor: couleurs.erreur },
  messageTexte: { fontFamily: police, fontSize: 18, fontWeight: '700', color: couleurs.marine, textAlign: 'center' },
  ensuite: { ...texte.corpsFort, textAlign: 'center', color: couleurs.texteSecondaire },
  rangee: { flexDirection: 'row', gap: espace.m },
  moitie: { flex: 1 },
});

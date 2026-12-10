#!/usr/bin/env bash
# Installe l'app de démonstration sur un iPhone branché en USB (ou sur le même Wi-Fi).
# Version Release : le module web et le code JavaScript sont dans l'app, elle marche sans Mac ni réseau.
#
# Usage : EQUIPE_APPLE=<identifiant d'équipe Apple, 10 caractères> app/mobile/outils/installer-iphone.sh [UDID]
# Prérequis sur l'iPhone : Réglages > Confidentialité et sécurité > Mode développeur activé.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -z "${EQUIPE_APPLE:-}" ]; then
  echo "Indiquez votre identifiant d'équipe Apple : EQUIPE_APPLE=XXXXXXXXXX $0"
  exit 1
fi
export LANG=en_US.UTF-8 LC_ALL=en_US.UTF-8
POD=$([ -x /opt/homebrew/bin/pod ] && echo /opt/homebrew/bin/pod || echo pod)

echo "1/4 Module web embarqué"
(cd ../front-3d && npm run --silent embarquer)

echo "2/4 Projet iOS"
[ -d ios ] || npx expo prebuild -p ios --no-install
(cd ios && "$POD" install > /dev/null)

trouver_iphone() {
  xcrun devicectl list devices 2>/dev/null | grep physical | grep -E 'connected|available' | grep -oE '[0-9A-F]{8}-[0-9A-F]{16}' | head -1 || true
}
UDID="${1:-}"
[ -n "$UDID" ] || UDID="$(trouver_iphone)"
[ -n "$UDID" ] || { echo "Aucun iPhone connecté. Branchez-le, déverrouillez-le et faites-lui confiance, puis relancez."; exit 1; }

echo "3/4 Compilation pour $UDID (Release, équipe $EQUIPE_APPLE)"
xcodebuild -workspace ios/Navireinteractif.xcworkspace -scheme Navireinteractif -configuration Release \
  -destination "id=$UDID" -derivedDataPath ios/build-iphone -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  DEVELOPMENT_TEAM="$EQUIPE_APPLE" CODE_SIGN_STYLE=Automatic build -quiet

echo "4/4 Installation et lancement"
xcrun devicectl device install app --device "$UDID" ios/build-iphone/Build/Products/Release-iphoneos/Navireinteractif.app
xcrun devicectl device process launch --device "$UDID" com.hackathon2k26.navireinteractif
echo "C'est installé. Au premier lancement avec une équipe gratuite : Réglages > Général > VPN et gestion de l'appareil > faire confiance au développeur, puis rouvrir l'app."

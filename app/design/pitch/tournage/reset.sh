#!/bin/bash
# Remet la copie de tournage dans l'état du dépôt (navires + base), sans MVI ni fermeture.
T=/private/tmp/claude-501/s/480088509544/scratchpad/tournage
R=/Users/med/Developer/university/hackathon2k26/app
rm -rf $T/navires && cp -R $R/navires $T/ && rm -rf $T/navires/MVI
cp $R/back/navire.db $T/navire.db
sleep 0.5
curl -s -X DELETE "http://127.0.0.1:8010/atelier/navires/MSE/fermetures/MSE:relationship:ascenseur-milieu" >/dev/null
curl -s http://127.0.0.1:8010/atelier/navires | python3 -c "import json,sys;d=json.load(sys.stdin);print('navires', [n.get('code') for n in d])"
curl -s http://127.0.0.1:8010/atelier/navires/MSE/fermetures; echo

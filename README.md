# FINANCE PILOT — application Android

Une seule application, deux usages :

- **Simulateur hors ligne** : échéancier, coût total, taux effectif avec et sans assurance, comparaison
  indicative aux plafonds d'usure UMOA. Le moteur (`app/src/main/assets/www/moteur.js`) calcule en décimal
  exact et donne les mêmes échéances que le moteur Python du serveur ; le contrôle `verif/comparer.js`
  le vérifie sur 400 cas à chaque compilation.
- **Espace professionnel** : ouvre l'application web du serveur de l'établissement (clients, dossiers,
  approbations, paiements, audit) à l'adresse saisie dans l'onglet « Espace pro ».

## Compilation

Chaque envoi sur `main` lance l'action « APK Android » : l'APK se télécharge dans l'onglet Actions,
artefact `FinancePilot-apk`.

L'APK est signé avec une clé de débogage : il s'installe en dehors du Play Store (autoriser les
« sources inconnues »). Pour une diffusion durable ou le Play Store, créer une clé de publication et
l'ajouter aux secrets du dépôt ; une nouvelle clé oblige à désinstaller la version précédente.

## Serveur

Sur l'ordinateur serveur : `python -m finance_pilot.web serve --host 0.0.0.0 --port 8000`, puis saisir
dans l'application `http://<adresse-de-l-ordinateur>:8000`. Le téléphone doit être sur le même réseau.
L'application autorise le http:// pour ce pilote ; en production, utiliser https:// et retirer
`usesCleartextTraffic` du manifeste.

# Fonte

Appli de suivi de musculation personnelle, en PWA : elle s'installe sur le téléphone, marche hors ligne, et les données restent sur l'appareil (aucun serveur, aucun compte).

## Lancer

```powershell
npm install
npm run dev        # développement
npm test           # tests (vitest)
npm run build      # version de production dans dist/
npm run preview    # essayer la version de production sur http://localhost:4173
```

Pour l'installer sur un téléphone, il faut servir le dossier `dist/` en **HTTPS** (n'importe quel hébergement de fichiers statiques : GitHub Pages, Netlify, Cloudflare Pages…). Les chemins sont relatifs, donc un sous-dossier d'hébergement convient. Ensuite, dans Chrome : menu → « Installer l'application ».

### Publier sur GitHub Pages

Le fichier `.github/workflows/deploy.yml` lance les tests, construit l'appli et la publie à chaque envoi sur la branche `main`. Une seule fois, dans le dépôt GitHub : Settings → Pages → Source : « GitHub Actions ». L'adresse sera de la forme `https://<compte>.github.io/<dépôt>/`.

Alternative sans compte Git : glisser le dossier `dist/` (après `npm run build`) sur la page « Drop » de Netlify.

## Où sont mes données ?

Dans IndexedDB, sur le téléphone, base `fonte`. Rien n'en sort tant que vous n'exportez pas.
**Exportez régulièrement** (Réglages → Sauvegarde) : désinstaller l'appli, vider les données du navigateur ou perdre le téléphone supprime tout. L'appli rappelle l'export après 3 séances, puis toutes les 2 semaines.

- **JSON** : sauvegarde complète (format 2, les fichiers de format 1 se relisent), restaurable par « Importer une sauvegarde » (remplace tout).
- **CSV** : une ligne par série, pour Excel ou Sheets.

## Fréquence cardiaque (Bluetooth)

Pendant une séance, « Connecter un capteur cardiaque » ouvre la liste des appareils Bluetooth et lit la fréquence en direct. Elle fonctionne avec tout appareil qui diffuse le profil standard *Heart Rate* (ceintures Polar, Wahoo, Garmin, Coospo… ; montres qui ont une option de diffusion de la fréquence cardiaque).

- **Navigateur** : Chrome ou Edge (Android ou ordinateur), en HTTPS. Pas sur iPhone (Safari n'a pas Web Bluetooth).
- **Enregistrement** : une valeur moyenne par tranche de 5 s, rattachée à la séance (table `heartRates`, une ligne par séance). Mesures sans contact avec la peau ou hors de 20 à 250 bpm : ignorées.
- **Liaison perdue** : nouvelles tentatives automatiques (1 s, 2 s, 4 s… jusqu'à 30 s) tant que la séance est ouverte. « Terminer » et « Abandonner » coupent la liaison.
- **Affichage** : moyenne, maximum, minimum et courbe dans le détail de la séance ; moyenne et maximum dans le récapitulatif de fin.
- Une montre connectée à son appli d'origine n'accepte souvent qu'une liaison à la fois : fermez l'autre appli ou désactivez-y la liaison.

## Règles de calcul

- Tous les poids sont stockés en **kg** ; kg/lb ne change que l'affichage et la saisie.
- Une série compte (volume, records, 1RM, stats) si elle est **validée** et n'est **pas un échauffement**.
- Volume = Σ poids × répétitions.
- 1RM estimé : Epley `p × (1 + r/30)` ou Brzycki `36p / (37 − r)` (au choix). À 1 répétition, le 1RM est le poids soulevé.
- Les records et le 1RM sont **recalculés** depuis les séries, jamais stockés : modifier ou supprimer une séance ne laisse aucun record fantôme.
- Semaines : début au choix (lundi, dimanche, samedi), en heure locale.
- Courbe de tendance du poids de corps : moyenne mobile exponentielle (α = 0,25).

## Organisation du code

```
src/
  app/        coque de l'appli : navigation, thème, feuilles, graphiques
  db/         modèle de données (types.ts), base Dexie, réglages
  lib/        calculs et formats purs (calc, units, format, dates)
  features/
    exercises/  catalogue (63 exercices écrits à la main), recherche, fiche
    workout/    séance en cours
    rest/       minuteur de repos
    heart/      capteur cardiaque Bluetooth, mesures et courbe
    history/    historique et modification d'une séance passée
    routines/   routines
    records/    records
    stats/      statistiques, poids de corps
    backup/     export, import, rappel
    settings/   réglages
```

Une fonctionnalité = un dossier. Les tests (`*.test.ts`) sont à côté du code qu'ils vérifient.

## Vérifications faites

- Tests unitaires : volume, 1RM, records, unités, semaines, tendance, validation et restauration des sauvegardes (avec une base simulée).
- Accessibilité : audit automatique axe-core (WCAG 2.1 AA) sans violation sur tous les écrans, en clair et en sombre ; contrastes corrigés ; feuilles utilisables au clavier ; pas de débordement à 320 px ; mouvement réduit respecté.
- Performance : 2 ans de données simulées (416 séances, ~10 000 séries, 700 mesures) : écrans en 60 à 150 ms sur un PC.

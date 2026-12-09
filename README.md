# Mes Heures

Application web (installable sur téléphone) pour noter ses horaires le soir et suivre :

- les heures travaillées et les heures sup, payées ou non ;
- le salaire net estimé, avec les primes et congés payés ;
- le prévisionnel d'après le planning, y compris avec des semaines en rotation ;
- plusieurs contrats (intérim, CDD, CDI, autre) ;
- un calendrier du mois (travaillé, repos, férié, absence, congé) ;
- la lecture d'un contrat en PDF, même scanné, faite sur l'appareil (pdf.js + OCR) ;
- les congés acquis, pris et restants, et des idées de ponts à poser, sans insister ;
- l'historique des mois (salaire, heures, absences).

Les données restent sur l'appareil, avec sauvegarde et restauration par fichier. Un compte Google est facultatif pour les retrouver sur plusieurs appareils.

Les montants sont des estimations. Seule la fiche de paie fait foi.

## Développement

Fichiers statiques, sans dépendance. Tests : `node test.js`.

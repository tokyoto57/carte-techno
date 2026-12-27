# Carte techno

Appli perso : les soirées techno, tekno, hard et trance en France, sur une carte, autour de moi ou d'une ville.

En ligne : https://tokyoto57.github.io/carte-techno/

## Comment ça marche

Un robot GitHub (`robot/collecte.mjs`) passe deux fois par jour sur les sources, réunit les doublons et écrit `data/soirees.json`. L'appli lit ce fichier. Aucun serveur, aucune clé dans le code.

| Source | Accès | Clé |
|---|---|---|
| OpenAgenda, dont l'agenda officiel de Shotgun | API ouverte, Licence Ouverte | non |
| Fnac Spectacles et See Tickets, par OpenAgenda | API ouverte, Licence Ouverte (concerts d'artistes électro connus, liste `robot/artistes.json`) | non |
| HarderstyleMap | API publique | non |
| RaveParty.fr | JSON-LD des pages publiques, robots.txt contrôlé à chaque passage. **Bloque les serveurs de GitHub** (vérification anti-robot) : ses soirées relevées le 27/12/2026 restent affichées avec cette date, le robot retente à chaque passage | non |
| Goabase | API officielle | non |
| Ticketmaster | API officielle | `TICKETMASTER_KEY` (option) |
| Instagram | API officielle Meta, voir [INSTAGRAM.md](INSTAGRAM.md) | `IG_TOKEN` et `IG_USER_ID` (option) |

## Règles du robot

- Rien d'inventé : une info absente reste absente, l'appli affiche « non précisé ». Les prix et horaires estimés par un site ne sont pas repris.
- Chaque soirée garde le lien vers ses pages d'origine et sa date de vérification.
- Un refus (connexion, blocage, robots.txt) arrête la source. Pas de contournement.
- Un style inconnu va dans « Autre » avec son nom d'origine.

## Modifier

- Ajouter une façon d'écrire un style : `lib/styles.js`, liste `VARIANTES`.
- Ajouter un compte Insta : `data/comptes-insta.json`.
- Ajouter une soirée à la main : `data/manuel.json`, par exemple
  `{"nom":"…","debut":"2027-02-13T23:00","ville":"Metz","lieu":"…","styles":["hardtek"],"lien":"https://www.instagram.com/p/…","vu":"2027-01-20T20:00:00Z"}`
- Relancer le robot : onglet Actions, « Collecte et mise en ligne », Run workflow.
- Ranger une clé : Settings, Secrets and variables, Actions, New repository secret.

## Crédits

Carte : [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org), données [OpenStreetMap](https://www.openstreetmap.org/copyright), affichage [MapLibre](https://maplibre.org). Départements : IGN, via [france-geojson](https://github.com/gregoiredavid/france-geojson). Villes : [geo.api.gouv.fr](https://geo.api.gouv.fr). Polices Barlow et Big Shoulders Stencil (OFL). Psytrance : [Goabase](https://www.goabase.net).

# Carte techno

Appli perso : les soirées techno, tekno, hard et trance en France, au Luxembourg, en Belgique et en Allemagne, sur une carte, autour de moi ou d'une ville.

En ligne : https://tokyoto57.github.io/carte-techno/

## Comment ça marche

Un robot GitHub (`robot/collecte.mjs`) passe quatre fois par jour sur les sources, réunit les doublons et écrit `data/soirees.json`. L'appli lit ce fichier. Aucune clé dans le code. Seul l'agenda entre potes a un petit serveur (plus bas) : sans lui, tout le reste marche.

| Source | Accès | Clé |
|---|---|---|
| Pages officielles de clubs, salles et festivals (Luxembourg, Belgique, Allemagne, Lorraine, Alsace) | relevées une par une dans `data/manuel.json`, puis rouvertes par le robot tous les deux jours : nom et date retrouvés = soirée revérifiée | non |
| De Gudde Wëllen (Luxembourg) | agenda public du site | non |
| sitraka.lu (Luxembourg, Trèves, Sarrebruck, Arlon, Metz) | [données ouvertes](https://sitraka.lu/events-open.json), licence CC BY 4.0 | non |
| Mauerpfeiffer (Sarrebruck) | programme public du club | non |
| wou.lu (clubs du Luxembourg, Metz, Trèves, Sarrebruck) | agenda public du site, robots.txt ouvert | non |
| Mergener Hof (Trèves) | API publique du calendrier du club, robots.txt ouvert | non |
| Coze (Strasbourg, Mulhouse, Colmar) | agenda public du magazine, robots.txt ouvert : le robot part du plan du site et n'ouvre que les fiches nouvelles ou modifiées, 300 par passage au plus | non |
| Toxic Family (Francfort, Mayence, Darmstadt, Offenbach, Mannheim) | API publique du calendrier, robots.txt ouvert | non |
| TaSoirée (Liège, Luxembourg belge, Namur, Hainaut) | agenda public, robots.txt ouvert : une cinquantaine de fiches, seules celles de l'électro sont gardées | non |
| ticket.io (Gotec, Lehmann, Heat, Schrotty, Bootshaus…) | billetterie officielle des clubs allemands : le robot lit la page d'accueil de chaque boutique (JSON-LD), une fois par jour, jamais les pages de vente. Boutique à ajouter : son nom dans `BOUTIQUES`, `robot/sources/ticketio.mjs` | non |
| 7kulturs (Belgique) | calendrier public ICS | non |
| OpenAgenda, dont l'agenda officiel de Shotgun | API ouverte, Licence Ouverte | non |
| Fnac Spectacles et See Tickets, par OpenAgenda | API ouverte, Licence Ouverte (concerts d'artistes techno connus, liste `robot/artistes.json`) | non |
| HarderstyleMap | API publique | non |
| RaveParty.fr | JSON-LD des pages publiques, robots.txt contrôlé à chaque passage. **Bloque les serveurs de GitHub** (vérification anti-robot) : ses soirées relevées le 27/12/2026 restent affichées avec cette date, le robot retente à chaque passage | non |
| Goabase | API officielle | non |
| Ticketmaster | API officielle | `TICKETMASTER_KEY` (option) |
| Instagram | API officielle Meta, voir [INSTAGRAM.md](INSTAGRAM.md) | `IG_TOKEN` et `IG_USER_ID` (option) |

## Agenda entre potes

« J'y vais », pseudos, amis et groupes : `lib/agenda.js` dans l'appli, `serveur/` pour la partie en ligne (une fonction Supabase, projet « carte-techno » à Paris).

- Pas de mail ni de mot de passe : un pseudo et un code perso créé sur le téléphone. Le serveur n'en garde que l'empreinte.
- Une seule règle : on ne voit les soirées de quelqu'un que s'il est ami accepté ou dans le même groupe.
- `serveur/tables.sql` : les tables (fermées, seule la fonction y accède). `serveur/amis.js` : les règles. `serveur/essais.mjs` : les essais.
- Une modification dans `serveur/` ne part pas toute seule : il faut redéployer la fonction `amis` sur Supabase.
- L'offre gratuite endort un projet inutilisé pendant 7 jours : le robot appelle l'agenda à chaque passage pour l'éviter.

## Règles du robot

- Rien d'inventé : une info absente reste absente, l'appli affiche « non précisé ». Les prix et horaires estimés par un site ne sont pas repris.
- Chaque soirée garde le lien vers ses pages d'origine et sa date de vérification.
- Un refus (connexion, blocage, robots.txt) arrête la source. Pas de contournement.
- Un style inconnu va dans « Autre » avec son nom d'origine.
- L'identifiant d'une soirée ne change pas quand une source s'ajoute ou corrige l'heure (`gardeIds` dans `robot/fusion.mjs`) : les « J'y vais » restent accrochés.
- Une soirée est un festival si son nom le dit ou si elle dure au moins deux jours (`estFestival`).
- Un style absent de la page mais évident (club techno, artiste connu) est marqué `deduit` dans `data/manuel.json`, et l'appli l'affiche comme tel.
- Une adresse est placée sur la carte par Nominatim (une demande par seconde, réponses gardées dans `robot/cache/adresses.json`). Sinon, la soirée est posée au centre de la ville et marquée « position approximative ».

## Modifier

- Ajouter une façon d'écrire un style : `lib/styles.js`, liste `VARIANTES`.
- Ajouter un compte Insta : `data/comptes-insta.json`.
- Ajouter une soirée à la main : `data/manuel.json`, par exemple
  `{"nom":"…","debut":"2027-02-13T23:00","ville":"Metz","lieu":"…","styles":["hardtek"],"lien":"https://www.instagram.com/p/…","vu":"2027-01-20T20:00:00Z"}`
  Hors de France, ajouter `"pays":"LU"`, `"BE"` ou `"DE"`. `"relire":false` si le site ne veut pas de robot, `"officiel":false` si le lien est un agenda et pas la page de l'orga.
- Faire le point sur ces soirées : `node robot/tournee.mjs` liste celles à revérifier et les doublons probables, `node robot/tournee.mjs --menage` enlève les soirées passées. `"approx":true` si les coordonnées sont celles de la commune, pas de la salle.
- Ajouter un club dont le site utilise le calendrier WordPress « The Events Calendar » : `robot/calendrier-wp.mjs` fait la lecture, voir `robot/sources/mjctrier.mjs` comme modèle.
- Relancer le robot : onglet Actions, « Collecte et mise en ligne », Run workflow.
- Ranger une clé : Settings, Secrets and variables, Actions, New repository secret.

## Crédits

Carte : [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org), données [OpenStreetMap](https://www.openstreetmap.org/copyright), affichage [MapLibre](https://maplibre.org). Départements : IGN, via [france-geojson](https://github.com/gregoiredavid/france-geojson). Villes : [geo.api.gouv.fr](https://geo.api.gouv.fr), et [GeoNames](https://www.geonames.org) (CC BY 4.0) pour les pays voisins. Contours des pays : [Natural Earth](https://www.naturalearthdata.com). Adresses : [Nominatim](https://nominatim.org), données OpenStreetMap (ODbL). Agendas : [Coze](https://www.coze.fr/agenda/), [Toxic Family](https://www.toxicfamily.de/events/), [Mergener Hof](https://mjctrier.de/events/). Agenda du Luxembourg : [sitraka.lu](https://sitraka.lu/events/) (CC BY 4.0) et [wou.lu](https://wou.lu/fr/). Polices Barlow et Big Shoulders Stencil (OFL). Psytrance : [Goabase](https://www.goabase.net).

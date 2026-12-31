# Carte techno

Site gratuit et sans pub : les soirées techno, tekno, hard et trance en France, au Luxembourg, en Belgique, en Allemagne, aux Pays-Bas et en Suisse, sur une carte, autour de moi ou d'une ville. Et les boîtes où elles ont lieu.

En ligne : https://tokyoto57.github.io/carte-techno/

## Comment ça marche

Un robot GitHub (`robot/collecte.mjs`) passe environ quatre fois par jour sur les sources, réunit les doublons et écrit `data/soirees.json`. L'appli lit ce fichier. Aucune clé dans le code. Seul l'agenda entre potes a un petit serveur (plus bas) : sans lui, tout le reste marche.

| Source | Accès | Clé |
|---|---|---|
| Pages officielles de clubs, salles et festivals des 6 pays | relevées une par une dans `data/manuel.json`, puis rouvertes par le robot tous les deux jours : nom et date retrouvés = soirée revérifiée | non |
| Programmes officiels des boîtes (`data/annuaire.json`) | le robot ouvre le programme de chaque boîte, robots.txt contrôlé : JSON-LD, calendrier WordPress public, ou titre et date écrits sur la page de la soirée | non |
| De Gudde Wëllen (Luxembourg) | agenda public du site | non |
| sitraka.lu (Luxembourg, Trèves, Sarrebruck, Arlon, Metz) | [données ouvertes](https://sitraka.lu/events-open.json), licence CC BY 4.0 | non |
| Mauerpfeiffer (Sarrebruck) | programme public du club | non |
| wou.lu (clubs du Luxembourg, Metz, Trèves, Sarrebruck) | agenda public du site, robots.txt ouvert | non |
| Mergener Hof (Trèves) | API publique du calendrier du club, robots.txt ouvert | non |
| Coze (Strasbourg, Mulhouse, Colmar) | agenda public du magazine, robots.txt ouvert : le robot part du plan du site et n'ouvre que les fiches nouvelles ou modifiées, 300 par passage au plus | non |
| stagedates (clubs et petits orgas allemands) | billetterie : le robot part du plan du site et ouvre chaque page une fois (JSON-LD), robots.txt contrôlé, 420 pages par passage au plus. Ses conditions n'interdisent pas la lecture | non |
| Xceed (billetterie de clubs : Francfort, Mayence, Darmstadt, Hambourg, Berlin, Munich…) | [API ouverte](https://docs.xceed.me), faite pour montrer ses soirées ailleurs : une lecture par jour, deux secondes entre deux demandes. Le robot n'ouvre jamais ses pages, que ses conditions réservent (article 11) | non |
| Robert Johnson (Offenbach), Silbergold (Francfort) | programme public de chaque club, robots.txt ouvert | non |
| WE ARE ONE (collectif : MTW, K39, Pracht, Tanzhaus West…) | son calendrier public (ICS) | non |
| Toxic Family (Francfort, Mayence, Darmstadt, Offenbach, Mannheim) | API publique du calendrier, robots.txt ouvert | non |
| TaSoirée (Liège, Luxembourg belge, Namur, Hainaut) | agenda public, robots.txt ouvert : une cinquantaine de fiches, seules celles de l'électro sont gardées | non |
| 7kulturs (Belgique) | calendrier public ICS | non |
| OpenAgenda, dont l'agenda officiel de Shotgun | API ouverte, Licence Ouverte | non |
| Fnac Spectacles et See Tickets, par OpenAgenda | API ouverte, Licence Ouverte (concerts d'artistes techno connus, liste `robot/artistes.json`) | non |
| HarderstyleMap | API publique | non |
| Oazis | JSON-LD de ses pages techno, **avec son accord écrit** du 29/12/2026 et ses règles (plus bas) | non |
| Techno Airlines (festivals) | ses pages publiques, **avec son accord écrit** du 29/12/2026 et ses conditions (plus bas) | non |
| RaveParty.fr | par un fichier que le site prépare. En attendant, le robot n'ouvre plus ses pages, et ses soirées lues le 27/12/2026 restent affichées avec cette date | non |
| Goabase | API officielle | non |
| Ticketmaster | API officielle | `TICKETMASTER_KEY` (option) |
| Instagram | API officielle Meta, voir [INSTAGRAM.md](INSTAGRAM.md) | `IG_TOKEN` et `IG_USER_ID` (option) |

## Les accords

Ce que ces sites demandent passe avant le reste :

- **Oazis** (accord écrit du 29/12/2026) : seulement les dates techno, avec le nom, la date, le lieu, le line-up et le prix, et un lien vers la page Oazis de chaque soirée. Un passage par jour, 5 secondes au moins entre deux pages (le robot en met 10). Des liens sans « nofollow ». Pas de texte, pas d'image, pas de lien direct vers la billetterie : le bouton « Billetterie » mène à leur page. Tout est dans `robot/sources/oazis.mjs`, avec la liste des villes, et une mise à jour du code ne déclenche jamais de passage. Leur protection demande parfois une vérification au robot : il ne la passe pas, laisse la page, et s'arrête à la deuxième. Il reprend le lendemain là où il en était.
- **Techno Airlines** (accord écrit du 29/12/2026) : seulement les festivals de sa liste, avec le nom, les dates, le lieu et le line-up. « Source : Techno Airlines » avec un lien sans « nofollow » vers sa page de chaque festival, et le bouton « Billetterie » mène lui aussi à sa page. Ni texte, ni image, ni prix. Si une autre source vend déjà la place, sa fiche ne sert pas. Une page par pays chaque jour, 5 secondes entre deux pages, chaque festival relu une fois par semaine. Tout est dans `robot/sources/technoairlines.mjs`.
- **RaveParty.fr** (accord en cours) : « Source : RaveParty.fr » visible et cliquable sur chaque soirée reprise, ni texte ni image. **À prévenir si le site devient payant, affiche de la pub ou fait de l'affiliation.**

Partyflock a répondu non le 29/12/2026 : il reste dans `SANS_ROBOT`.

## Les pages par ville

À chaque passage, `robot/pages.mjs` refait `soirees/` (la liste des villes), une page par ville, `mentions/` et `sitemap.xml`. Ces pages ne sont pas dans le dépôt, seulement sur le site : c'est par elles que Google trouve les soirées, et chaque soirée y cite ses sources avec un vrai lien.

Si l'adresse du site change : `SITE` dans `robot/pages.mjs`, les trois adresses en haut de `index.html`, `origines` dans `serveur/amis.js` (puis redéployer), et ce fichier.

## Les boîtes

`data/annuaire.json` est tenu à la main : nom, ville, adresse, styles, site, programme, Insta. Le robot en fait `data/boites.json`, avec la position et les soirées de chaque boîte ; c'est ce que montre la puce « Boîtes ».

- `"genre":"club"` : boîte techno. Une soirée sans style écrit prend celui de la maison, et l'appli le dit. `"genre":"soirees"` : salle généraliste, on ne garde que les soirées dont le style est écrit.
- `"programme"` : la page que le robot lit. `"auto":false` pour qu'il n'y aille pas.
- `"sauf"` : les noms à écarter (cours, jeux…), `"seulement"` : ce que la page doit dire (« organisé par le Zoo »). Ce sont des expressions régulières, en minuscules et sans accents.
- `"lecture":"texte"` : le site n'a pas de données structurées, le robot lit le titre et la date écrits sur chaque page. À mettre seulement après avoir vérifié ce que donne le site (le journal du robot dit « en attente », le détail est dans `robot/cache/boites-pages.json`).
- Une salle absente de l'annuaire y entre toute seule quand elle a au moins 3 soirées techno à venir (`autresSalles` dans `robot/boites.mjs`).

## Comment on entre

Après chaque collecte, `robot/billets.mjs` ouvre la page de chaque soirée qui n'a pas de lien de billetterie et note ce qu'elle dit : le bouton des billets (sur sa page, dans son cadre sur un programme, ou sur la page « Tickets » du site), « entrée gratuite », « caisse sur place », un prix, « complet ». Rien n'est deviné : le même lien sur les pages de plusieurs soirées est la boutique du lieu ou un bandeau, une autre date dans l'adresse est une autre soirée, et « gratuit pour les filles » n'est pas gratuit. Une page est relue à chaque passage pour les soirées d'aujourd'hui et de demain, une fois par jour dans la semaine, tous les trois jours avant. Les sites qui refusent les robots ne sont jamais ouverts.

L'appli ne montre le gros bouton « Billetterie » que s'il y a une vraie billetterie. Sinon elle écrit « Entrée gratuite », « Caisse sur place » ou « Pas de billetterie », avec un lien à part vers la page officielle. Les soirées complètes ou annulées passent à la fin de leur jour, en gris.

## Agenda entre potes

« J'y vais », pseudos, amis et groupes : `lib/agenda.js` dans l'appli, `serveur/` pour la partie en ligne (une fonction Supabase, projet « carte-techno » à Paris).

- Pas de mail ni de mot de passe : un pseudo et un code perso créé sur le téléphone. Le serveur n'en garde que l'empreinte.
- Une seule règle : on ne voit les soirées de quelqu'un que s'il est ami accepté ou dans le même groupe.
- Le modérateur a en plus, tout en bas de « Amis et groupes », le registre des pseudos avec leurs dates. Rien sur les amis, les groupes ou les soirées des gens. Le droit se donne à la main, dans la base : `update amis.personnes set moderateur = true where cle_nom = 'corentinhgl';`
- `serveur/tables.sql` : les tables (fermées, seule la fonction y accède). `serveur/amis.js` : les règles. `serveur/essais.mjs` : les essais.
- Une modification dans `serveur/` ne part pas toute seule : il faut redéployer la fonction `amis` sur Supabase.
- L'offre gratuite endort un projet inutilisé pendant 7 jours : le robot appelle l'agenda à chaque passage pour l'éviter.

## Règles du robot

- Rien d'inventé : une info absente reste absente, l'appli affiche « non précisé ». Les prix et horaires estimés par un site ne sont pas repris.
- Chaque soirée garde le lien vers ses pages d'origine et sa date de vérification. Cette date est celle du jour où la page a vraiment été lue (ou retrouvée dans la liste du site), pas celle du passage du robot.
- Un refus (connexion, blocage, robots.txt) arrête la source. Pas de contournement. Une page « Security check » compte comme un refus, même si le site la sert comme une page normale.
- Les sites qui ont dit non (contrôle anti-robot, ou conditions qui demandent un accord) sont listés dans `SANS_ROBOT` (`robot/outils.mjs`) : le robot ne leur envoie plus aucune demande, même si leur adresse traîne dans l'annuaire ou le relevé. Ne retirer un site de cette liste qu'avec son accord écrit.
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
  Hors de France, ajouter `"pays":"LU"`, `"BE"`, `"DE"`, `"NL"` ou `"CH"`. `"relire":false` si le site ne veut pas de robot, `"officiel":false` si le lien est un agenda et pas la page de l'orga. `"lien"` doit mener à la page de la soirée, jamais à la liste d'une ville : sans mieux, ajouter `"guichet":true`. Le bouton « Billetterie » se remplit seul quand le lien est celui d'un vendeur connu (`estGuichet` dans `robot/outils.mjs`), et le robot cherche sinon le bouton « Tickets » de la page officielle. Quand il n'y a pas de billetterie, dire comment on entre : `"acces":"libre"` (gratuit) ou `"acces":"place"` (à payer sur place). En plus d'une billetterie : `"caisse":true` (une caisse aussi sur place) ou `"enLigne":true` (rien sur place). `"guichet"` accepte aussi l'adresse de la boutique d'un lieu. `"attente":true` pour une soirée vue ailleurs : elle n'apparaît que si le robot retrouve son nom à côté de sa date sur la page officielle.
- Faire le point sur ces soirées : `node robot/tournee.mjs` liste celles à revérifier, les doublons probables, les programmes à rouvrir et où chercher, `node robot/tournee.mjs --menage` enlève les soirées passées. `"approx":true` si les coordonnées sont celles de la commune, pas de la salle.
- Ajouter un club dont le site utilise le calendrier WordPress « The Events Calendar » : `robot/calendrier-wp.mjs` fait la lecture, voir `robot/sources/mjctrier.mjs` comme modèle.
- Relancer le robot : onglet Actions, « Collecte et mise en ligne », Run workflow.
- Horaire du robot : GitHub ne lance presque plus les passages programmés. Après chaque passage, un relais (`.github/workflows/relais.yml`) attend cinq heures et relance la collecte. Son minuteur se règle une fois dans Settings, Environments, relais : « Wait timer », 300 minutes, « Save protection rules ». Sans minuteur, le relais s'arrête tout seul, et il ne reste que l'horaire de GitHub en secours.
- Ranger une clé : Settings, Secrets and variables, Actions, New repository secret.

## Crédits

Carte : [OpenFreeMap](https://openfreemap.org), [OpenMapTiles](https://openmaptiles.org), données [OpenStreetMap](https://www.openstreetmap.org/copyright), affichage [MapLibre](https://maplibre.org). Départements : IGN, via [france-geojson](https://github.com/gregoiredavid/france-geojson). Villes : [geo.api.gouv.fr](https://geo.api.gouv.fr), et [GeoNames](https://www.geonames.org) (CC BY 4.0) pour les pays voisins. Contours des pays : [Natural Earth](https://www.naturalearthdata.com). Adresses : [Nominatim](https://nominatim.org), données OpenStreetMap (ODbL). Agendas : [Coze](https://www.coze.fr/agenda/), [Toxic Family](https://www.toxicfamily.de/events/), [Mergener Hof](https://mjctrier.de/events/). Agenda du Luxembourg : [sitraka.lu](https://sitraka.lu/events/) (CC BY 4.0) et [wou.lu](https://wou.lu/fr/). Polices Barlow et Big Shoulders Stencil (OFL). Psytrance : [Goabase](https://www.goabase.net).

// Les pages que Google sait lire : une par ville, la liste des villes, les mentions légales et le plan du site.
// L'appli ne fait qu'une page et ne montre ses liens qu'au toucher. Ici tout est écrit dans la page, avec un vrai lien (sans « nofollow »)
// vers chaque source : c'est ce qu'ont demandé RaveParty (la mention) et Oazis (des liens que Google compte).
// Rien n'est gardé dans le dépôt : ces pages sont refaites à chaque passage du robot, juste avant la mise en ligne.
//   node robot/pages.mjs _site
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { distanceKm, finCalcul, lienOk, PAYS } from './outils.mjs';
import { cle, FAMILLES, familleDe, INFOS } from '../lib/styles.js';

// L'adresse du site : une seule ligne à changer le jour où il a son nom de domaine (avec les deux de index.html).
export const SITE = 'https://tokyoto57.github.io/carte-techno/';
const DEPOT = 'https://github.com/tokyoto57/carte-techno';

// Le coin : la frontière. Ces villes ont toujours leur page, et elle va plus loin qu'ailleurs, parce qu'ici on passe la frontière pour sortir.
const COIN = ['Metz', 'Luxembourg|LU', 'Sarrebruck|DE', 'Trèves|DE', 'Thionville', 'Nancy', 'Épinal', 'Strasbourg', 'Colmar', 'Mulhouse', 'Kaiserslautern|DE'];
const MAX = 100;   // soirées par page ; la suite est sur la carte

const h = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jourDe = d => new Date(d.slice(0, 10) + 'T12:00Z');
const fmt = o => { const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...o }); return d => f.format(typeof d === 'string' ? jourDe(d) : d); };
const semaine = fmt({ weekday: 'short' }), mois = fmt({ month: 'short' }), moisAn = fmt({ month: 'long', year: 'numeric' }), long = fmt({ day: 'numeric', month: 'long', year: 'numeric' });
const heure = d => d.length > 10 ? d.slice(11).replace(':', ' h ').replace(' h 00', ' h').replace(/^0(\d)/, '$1') : null;
const maj = t => t[0].toUpperCase() + t.slice(1);
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

// « à Metz », « au Mans », « à La Haye » ; « de Metz », « d'Épinal », « du Mans »
const contracte = (nom, a, au, aux) => /^Le /.test(nom) ? `${au} ${nom.slice(3)}` : /^Les /.test(nom) ? `${aux} ${nom.slice(4)}` : `${a} ${nom}`;
export const aVille = nom => contracte(nom, 'à', 'au', 'aux');
export const deVille = nom => /^[AEIOUYÉÈÊÎÔ]/.test(nom) ? `d'${nom}` : contracte(nom, 'de', 'du', 'des');
export const adresseVille = nom => cle(nom).replace(/ /g, '-');

const VENDEURS = [[/shotgun\.live/, 'Shotgun'], [/awin1\.com|fnacspectacles/, 'Fnac Spectacles'], [/seetickets/, 'See Tickets'], [/(^|\.)ra\.co/, 'Resident Advisor'], [/harderstylemap/, 'HarderstyleMap'], [/eventim-light/, 'Eventim']];
const vendeur = u => { const x = new URL(u).host.replace(/^www\./, ''); return VENDEURS.find(([r]) => r.test(x))?.[1] || x; };
const styles = s => [...(s.styles || []).filter(x => x !== 'autre').map(x => INFOS[x].nom), ...(s.autres || []).map(maj)].join(', ') || 'Style non précisé';
// « Metz » : les guillemets, les deux-points et le signe € ne partent jamais seuls à la ligne.
const typo = t => t.replace(/« /g, '«\u00a0').replace(/ ([»:;?!€])/g, '\u00a0$1').replace(/(\d) (km|h)\b/g, '$1\u00a0$2');
const a = (texte, u) => lienOk(u) ? `<a href="${h(lienOk(u))}">${h(texte)}</a>` : h(texte);

// ---------- Quelles villes ? ----------
export function choisisVilles(soirees, villes) {
  const placees = soirees.filter(s => s.lat != null), pres = (v, km) => placees.map(s => ({ s, km: distanceKm(v, s) })).filter(x => x.km <= km);
  const choisies = [];
  for (const n of COIN) {
    const [nom, pays = 'FR'] = n.split('|'), v = villes.find(v => v.nom === nom && v.pays === pays), proche = v ? pres(v, 60) : [];
    const rayon = proche.length >= 20 ? 60 : 100, l = v && rayon === 100 ? pres(v, 100) : proche;
    if (l.length) choisies.push({ ...v, rayon, l });
  }
  // Ailleurs : les villes assez grandes pour qu'on les cherche, avec au moins 5 soirées à 30 km. Près d'une plus grande, il faut 5 soirées dans la ville même,
  // sinon ce serait deux fois la même page (Versailles et Paris).
  for (const v of [...villes].filter(v => v.hab >= (v.pays === 'FR' ? 60 : 100)).sort((x, y) => y.hab - x.hab)) {
    if (choisies.some(c => c.nom === v.nom && c.pays === v.pays)) continue;
    const l = pres(v, 30), chezElle = l.filter(x => cle(x.s.ville) === cle(v.nom)).length;
    if (l.length >= 5 && (chezElle >= 5 || !choisies.some(c => distanceKm(c, v) < 30))) choisies.push({ ...v, rayon: 30, l });
  }
  const vues = new Set();
  return choisies.map(v => ({ ...v, l: v.l.sort((x, y) => x.s.debut.localeCompare(y.s.debut) || x.km - y.km) }))
    .map(v => { let page = adresseVille(v.nom); if (vues.has(page)) page += `-${v.pays.toLowerCase()}`; vues.add(page); return { ...v, page }; });
}

// ---------- Morceaux de page ----------
function cadre({ titre, resume, chemin, racine, corps }) {
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${h(titre)}</title>
<meta name="description" content="${h(resume)}">
<link rel="canonical" href="${SITE}${chemin}">
<meta property="og:title" content="${h(titre)}">
<meta property="og:description" content="${h(resume)}">
<meta property="og:url" content="${SITE}${chemin}">
<meta property="og:image" content="${SITE}icons/icon-512.png">
<meta property="og:type" content="website">
<meta property="og:locale" content="fr_FR">
<meta name="theme-color" content="#000000">
<link rel="icon" href="${racine}icons/favicon.png">
<link rel="stylesheet" href="${racine}pages.css">
</head>
<body>
<header><a href="${racine}">Carte techno</a></header>
<main>
${corps.replace(/>[^<]+/g, typo)}
</main>
<footer>
<a href="${racine}">La carte</a>
<a href="${racine}soirees/">Toutes les villes</a>
<a href="${racine}mentions/">Mentions légales et confidentialité</a>
</footer>
</body>
</html>
`;
}

const ENTREES = { libre: 'Entrée gratuite', place: 'Caisse sur place', rien: 'Pas de billetterie trouvée' };
const STATUTS = { complet: 'Complet', annule: 'Annulé', reporte: 'Reporté' };
function ligne({ s, km }, ville) {
  const ici = s.ville && cle(s.ville) === cle(ville.nom), loin = Math.round(km), de = s.debut.slice(0, 10), fin = s.fin && s.fin.slice(0, 10) > de && finCalcul(s) - Date.parse(de) > 36 * 36e5 ? ` jusqu'au ${long(s.fin)}` : '';
  const pays = s.pays && s.pays !== ville.pays && s.ville !== PAYS[s.pays] ? ` (${PAYS[s.pays]})` : '';
  const ou = [s.lieu, s.ville && s.ville !== s.lieu ? s.ville + pays : null].filter(Boolean).join(', ') || 'Lieu non précisé';
  const sources = s.sources.map(x => a(x.nom, x.url)).join(', ');
  return `<li${s.statut === 'annule' ? ' class="annule"' : ''}>
<time datetime="${h(s.debut)}" style="--papier:${FAMILLES[familleDe(s.styles)].couleur}">${semaine(s.debut)}<b>${+de.slice(8)}</b>${mois(s.debut)}</time>
<div><h3>${h(s.nom)}</h3>
<p>${h(ou)}${ici || loin < 2 ? '' : `, à ${loin} km`}</p>
<p>${h(styles(s))}</p>${s.lineup?.length ? `\n<p>Avec ${h(s.lineup.slice(0, 10).join(', '))}${s.lineup.length > 10 ? ` et ${pluriel(s.lineup.length - 10, 'autre')}` : ''}</p>` : ''}
<p>${[s.statut && `<strong>${STATUTS[s.statut] || h(s.statut)}</strong>`, h(heure(s.debut) ? `${heure(s.debut)}${fin}` : `Heure non précisée${fin}`), h(s.prix || 'Prix non précisé'), s.billetterie ? a(`Billetterie ${vendeur(s.billetterie)}`, s.billetterie) : s.guichet ? a(`Billetterie par ${s.sources.find(x => x.url === s.guichet)?.nom || vendeur(s.guichet)}`, s.guichet) : /^gratuit$/i.test(s.prix || '') ? null : ENTREES[s.acces], s.enLigne ? 'Rien ne se vend sur place' : s.caisse && 'Caisse sur place aussi'].filter(Boolean).join('. ')}</p>
<p class="source">${s.sources.length > 1 ? 'Sources' : 'Source'} : ${sources}</p></div>
</li>`;
}

function pageVille(v, villes, boites, genere) {
  const l = v.l.slice(0, MAX), nb = v.l.length, jusquau = long(v.l.at(-1).s.debut), parMois = new Map();
  for (const x of l) { const m = moisAn(x.s.debut); parMois.set(m, [...(parMois.get(m) || []), x]); }
  const pays = [...new Set(v.l.map(x => x.s.pays || 'FR'))].filter(p => p !== v.pays).map(p => PAYS[p]);
  const salles = boites.filter(b => b.lat != null && distanceKm(v, b) <= v.rayon && (b.s?.length || b.genre === 'club')).sort((x, y) => (y.s?.length || 0) - (x.s?.length || 0) || x.nom.localeCompare(y.nom)).slice(0, 30);
  const voisines = villes.filter(x => x !== v).map(x => ({ x, km: distanceKm(v, x) })).sort((x, y) => x.km - y.km).slice(0, 8);
  const resume = `${pluriel(nb, 'soirée')} techno, hard techno, tekno ou hardcore ${aVille(v.nom)} et à moins de ${v.rayon} km : dates, salles, prix et billetterie. Mis à jour plusieurs fois par jour.`;
  return cadre({
    titre: `Soirées techno ${aVille(v.nom)} : ${pluriel(nb, 'date')} à venir`, resume, chemin: `soirees/${v.page}/`, racine: '../../',
    corps: `<h1>Soirées techno ${h(aVille(v.nom))}</h1>
<p class="chapo">${pluriel(nb, 'soirée')} à moins de ${v.rayon} km ${h(deVille(v.nom))}, jusqu'au ${jusquau}.${pays.length ? ` On passe aussi la frontière : ${h(pays.join(', '))}.` : ''} Mis à jour le ${long(genere)}.</p>
<p><a class="bouton" href="../../?ville=${encodeURIComponent(v.nom)}">Voir sur la carte</a></p>
${[...parMois].map(([m, x]) => `<h2>${h(maj(m))}</h2>\n<ol class="soirees">\n${x.map(e => ligne(e, v)).join('\n')}\n</ol>`).join('\n')}
${nb > MAX ? `<p>Et ${nb - MAX} de plus, plus tard : <a href="../../?ville=${encodeURIComponent(v.nom)}">toutes sur la carte</a>.</p>` : ''}
${salles.length ? `<h2>Où ça se passe</h2>\n<ul class="salles">\n${salles.map(b => { const u = lienOk(b.site || b.programme); return `<li><b>${u ? a(b.nom, u) : h(b.nom)}</b> ${h(b.adresse || b.ville)}${b.s?.length ? `, ${pluriel(b.s.length, 'date')} à venir` : ''}</li>`; }).join('\n')}\n</ul>` : ''}
<h2>Autour</h2>
<ul class="voisines">
${voisines.map(({ x }) => `<li><a href="../${x.page}/">${h(x.nom)}</a> ${pluriel(x.l.length, 'soirée')}</li>`).join('\n')}
</ul>
<p class="note">Une info absente est marquée « non précisé ». Vérifie toujours sur la billetterie avant de prendre la route.</p>`,
  });
}

function pageVilles(villes, total, genere) {
  const parPays = Object.keys(PAYS).map(p => [PAYS[p], villes.filter(v => v.pays === p).sort((x, y) => x.nom.localeCompare(y.nom, 'fr'))]).filter(([, l]) => l.length);
  return cadre({
    titre: 'Soirées techno, ville par ville', chemin: 'soirees/', racine: '../',
    resume: `Les prochaines soirées techno, hard techno, tekno, hardcore et trance dans ${villes.length} villes de France, du Luxembourg, de Belgique, d'Allemagne, des Pays-Bas et de Suisse.`,
    corps: `<h1>Soirées techno, ville par ville</h1>
<p class="chapo">${total} soirées à venir dans 6 pays. Mis à jour le ${long(genere)}.</p>
<p><a class="bouton" href="../">Voir la carte</a></p>
${parPays.map(([p, l]) => `<h2>${h(p)}</h2>\n<ul class="voisines">\n${l.map(v => `<li><a href="${v.page}/">${h(v.nom)}</a> ${pluriel(v.l.length, 'soirée')}</li>`).join('\n')}\n</ul>`).join('\n')}`,
  });
}

const pageMentions = () => cadre({
  titre: 'Mentions légales et confidentialité, Carte techno', chemin: 'mentions/', racine: '../',
  resume: 'Qui fait Carte techno, d’où viennent les soirées, et ce que le site garde sur toi : rien sans pseudo.',
  corps: `<h1>Mentions légales et confidentialité</h1>

<h2>Le site</h2>
<p>Carte techno est un site perso, gratuit, sans pub et sans but commercial, fait par un particulier. Il ne vend aucun billet et n'organise aucune soirée.</p>
<p>Pour écrire : <a href="${DEPOT}/issues">la page du projet sur GitHub</a>.</p>
<p>Hébergeur : GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, États-Unis, téléphone +1 877 448 4820.</p>

<h2>Les soirées</h2>
<p>Les dates viennent des sites des clubs, des billetteries et d'autres agendas. Chaque soirée cite ses sources, avec un lien vers la page d'origine. Le site ne reprend ni leurs textes, ni leurs affiches. Une date peut changer : vérifie toujours sur la billetterie.</p>
<p>Tu organises une soirée, ou tu gères un site cité ici ? Pour corriger ou retirer une date, écris sur la page du projet.</p>

<h2>Ce que le site garde sur toi</h2>
<p><b>Sans pseudo, rien.</b> Pas de compte, pas de pub, pas de cookie, pas de mesure d'audience. Tes réglages restent sur ton appareil.</p>
<p><b>Ta position</b> n'est demandée que si tu touches « Autour de moi ». Elle est arrondie à une centaine de mètres et reste sur ton appareil. Elle est envoyée une seule fois à <a href="https://geo.api.gouv.fr">geo.api.gouv.fr</a>, un service de l'État, pour trouver le nom de ta commune.</p>
<p><b>Avec un pseudo</b>, l'agenda entre potes garde ton pseudo, l'empreinte de ton code perso (pas le code), tes amis, tes groupes et les soirées où tu vas. C'est rangé chez Supabase, sur un serveur à Paris. Seuls tes amis acceptés et les membres de tes groupes voient où tu vas.</p>
<p>La personne qui gère le site a un registre pour la modération : les pseudos, leur date d'inscription et leur dernière visite. L'appli ne lui montre pas où tu vas, sauf si vous êtes amis ou dans un même groupe.</p>
<p><b>Pour tout effacer</b> : dans l'agenda, touche « Amis et groupes », puis « Effacer mon pseudo ». Une soirée passée est effacée au bout de 30 jours, et un pseudo qui ne sert plus, au bout de 400 jours.</p>
<p>Comme sur n'importe quel site, les serveurs qui t'envoient les pages (GitHub), la carte (OpenFreeMap) et l'agenda (Supabase) voient ton adresse IP. Contre les robots, l'agenda en garde une empreinte illisible pendant deux jours.</p>
<p>Un problème avec tes données ? Écris sur la page du projet, ou à la <a href="https://www.cnil.fr/fr/plaintes">CNIL</a>.</p>

<h2>Crédits</h2>
<p>Carte : <a href="https://openfreemap.org">OpenFreeMap</a>, <a href="https://openmaptiles.org">OpenMapTiles</a>, données <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>. La liste complète des sources est dans l'appli (« Sources et vérifications ») et dans <a href="${DEPOT}#readme">le mode d'emploi du projet</a>.</p>`,
});

// ---------- Tout le site ----------
export function pages({ soirees, boites, villes, genere }) {
  const avenir = soirees.filter(s => finCalcul(s) > Date.now()), choisies = choisisVilles(avenir, villes), p = new Map();
  for (const v of choisies) p.set(`soirees/${v.page}/index.html`, pageVille(v, choisies, boites, genere));
  p.set('soirees/index.html', pageVilles(choisies, avenir.length, genere));
  p.set('mentions/index.html', pageMentions());
  const jour = genere.slice(0, 10), adresses = ['', 'soirees/', ...choisies.map(v => `soirees/${v.page}/`)];
  p.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${adresses.map(u => `<url><loc>${SITE}${u}</loc><lastmod>${jour}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  return p;
}
export const toutesVilles = lis => [...lis('villes.json').map(([nom, dep, lat, lon, hab]) => ({ nom, pays: 'FR', lat, lon, hab })), ...lis('villes-voisins.json').map(([nom, pays, lat, lon, hab]) => ({ nom, pays, lat, lon, hab }))];

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const dossier = process.argv[2] || '_site', lis = f => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
  const { genere, soirees } = lis('soirees.json'), p = pages({ soirees, genere, boites: lis('boites.json'), villes: toutesVilles(lis) });
  let octets = 0;
  for (const [f, texte] of p) { const c = join(dossier, f); mkdirSync(dirname(c), { recursive: true }); writeFileSync(c, texte); octets += texte.length; }
  console.log(`✓ ${p.size - 3} pages de villes, la liste, les mentions légales et le plan du site (${Math.round(octets / 1e4) / 100} Mo)`);
}

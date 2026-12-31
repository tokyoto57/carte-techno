// Aide à la tournée faite à la main (data/manuel.json), en dehors des passages du robot.
//   node robot/tournee.mjs            → ce qu'il faut revérifier, les doublons probables, les programmes à rouvrir et où chercher
//   node robot/tournee.mjs --menage   → enlève les soirées passées, trie, une soirée par ligne
import { readFileSync, writeFileSync } from 'node:fs';
import { centreVille, codePays, distanceKm, finCalcul, nuit } from './outils.mjs';

const ICI = new URL('../data/', import.meta.url), lis = f => JSON.parse(readFileSync(new URL(f, ICI)));
let liste = lis('manuel.json');   // « attente » : le robot la vérifie tout seul, rien à faire à la main
if (process.argv.includes('--menage')) {
  const avant = liste.length;
  liste = liste.filter(e => finCalcul(e) > Date.now()).sort((a, b) => a.debut.localeCompare(b.debut) || a.nom.localeCompare(b.nom));
  writeFileSync(new URL('manuel.json', ICI), '[\n' + liste.map(e => JSON.stringify(e)).join(',\n') + '\n]\n');
  console.log(`Ménage : ${avant - liste.length} soirées passées enlevées, ${liste.length} restent.`);
}

const jours = e => Math.round((Date.now() - Date.parse(e.vu)) / 864e5), dans = e => Math.round((finCalcul(e) - Date.now()) / 864e5);
const carte = lis('soirees.json').soirees, enLigne = e => carte.find(s => s.debut.slice(0, 10) === e.debut.slice(0, 10) && s.sources.some(x => x.url === new URL(e.lien).href));
// Le robot rouvre lui-même les pages qui l'acceptent : ne restent à voir à la main que celles qu'il ne peut pas lire, ou pas confirmer.
const aVoir = liste.filter(e => finCalcul(e) > Date.now() && !e.attente).map(e => ({ ...e, vu: enLigne(e)?.vu > e.vu ? enLigne(e).vu : e.vu })).filter(e => jours(e) >= (dans(e) < 21 ? 6 : 21));
console.log(`\nÀ revérifier (${aVoir.length}) : la soirée approche ou sa dernière vérification date`);
for (const e of aVoir) console.log(`- ${e.debut.slice(0, 10)} ${e.nom} | ${e.lieu || '?'}, ${e.ville} | vue il y a ${jours(e)} j | ${e.lien}`);

console.log('\nDoublons probables (même nuit, même salle ou même quartier, noms différents) :');
let n = 0;
for (const e of liste) {
  const v = e.lat != null ? e : await centreVille(e.ville, e.dep, codePays(e.pays) || 'FR');
  if (!v) continue;
  for (const s of carte) if (s.lat != null && !s.sources.some(x => x.url === new URL(e.lien).href) && nuit(s) === nuit(e) && distanceKm(v, s) < 1.5 && e.lieu && s.lieu && s.lieu.toLowerCase().slice(0, 6) === e.lieu.toLowerCase().slice(0, 6)) { n++; console.log(`- ${e.debut} « ${e.nom} » et « ${s.nom} » (${s.lieu}, ${s.sources.map(x => x.nom).join(', ')})`); }
}
if (!n) console.log('- aucun');

// Les salles suivies à la main : le robot ne lit pas leur programme, les nouvelles dates n'arrivent que par cette tournée.
const salles = new Map();
for (const e of liste.filter(e => e.lieu && finCalcul(e) > Date.now())) { const k = `${e.lieu}, ${e.ville}`; salles.set(k, [...(salles.get(k) || []), e]); }
const suivies = [...salles].filter(([, l]) => l.length > 1).map(([k, l]) => {
  // Une page par site ; celle d'où viennent plusieurs dates est sans doute le programme.
  const liens = l.map(e => e.lien), sites = new Map();
  for (const u of [...liens].sort((x, y) => liens.filter(v => v === y).length - liens.filter(v => v === x).length)) if (!sites.has(new URL(u).host)) sites.set(new URL(u).host, u);
  return [k, l.length, l.map(e => e.debut.slice(0, 10)).sort().at(-1), [...sites.values()].slice(0, 3).join(' et ')];
}).sort((a, b) => a[2].localeCompare(b[2]));
console.log(`\nProgrammes à rouvrir (${suivies.length}), de celui qui s'arrête le plus tôt au plus tard :`);
for (const [k, nb, fin, lien] of suivies) console.log(`- ${k} | ${nb} dates, jusqu'au ${fin} | ${lien}`);

// Les boîtes de l'annuaire dont la carte ne connaît aucune date, les plus proches de Metz d'abord : leur programme est à ouvrir.
const METZ = { lat: 49.12, lon: 6.176 }, loin = b => b.lat == null ? 9999 : Math.round(distanceKm(METZ, b));
const vides = lis('boites.json').filter(b => !b.s?.length && (b.programme || b.site || b.insta)).sort((a, b) => loin(a) - loin(b));
console.log(`\nBoîtes sans aucune date (${vides.length}), de la plus proche de Metz à la plus lointaine :`);
for (const b of vides.slice(0, 40)) console.log(`- ${b.nom}, ${b.ville} (${loin(b)} km) | ${b.programme || b.site || 'instagram.com/' + b.insta}`);

const attente = liste.filter(e => e.attente && finCalcul(e) > Date.now() && !enLigne(e));
console.log(`\nVues ailleurs, pas encore confirmées par le robot (${attente.length}) : si une page officielle les annonce, corriger « lien » et enlever « attente »`);
for (const e of attente.slice(0, 40)) console.log(`- ${e.debut.slice(0, 10)} ${e.nom} | ${e.lieu || '?'}, ${e.ville} | ${e.lien}`);

console.log(`
Où chercher ce qui manque encore (recherche web limitée à ces sites, une ville à la fois, puis la page de la soirée) :
- ticket.io : petits clubs et orgas allemands. Sarrebruck, Sankt Ingbert, Sarrelouis, Trèves, Karlsruhe, Mannheim, Stuttgart, Francfort, Cologne. Le site contrôle les robots : jamais dans le code, seulement par la recherche web, avec le lien.
- eventim-light.com et tixforgigs.com : pareil, petits orgas allemands, autrichiens et suisses. billetweb.fr, my.weezevent.com et helloasso.com : petits orgas français et romands.
- ra.co et oazis.app : clubs sans programme en ligne (KALT à Strasbourg, Schrotty et Odonien à Cologne, Climax à Stuttgart).
- mvp.de (page « Tanz / Party & Disco » de chaque Land : Saarland, Rheinland-Pfalz, Baden-Württemberg), eventfinder.de et veranstaltungen.meinestadt.de (« House & Techno Partys »), par ville : petites soirées de Sarre et du Palatinat (Nalbach, Sankt Wendel, Sarrelouis…).
- movement-events.de (« Techno Classics » à Mayence, Limburg, Gießen, Coblence, Bad Homburg) et wonderfuldays-festival.com/tickets (« The Classic Rave », une dizaine de villes) : leurs dates sont à la main, y repasser une fois par mois.
- eventfrog.ch : Bâle, Zurich, Berne. petzi.ch : salles de Suisse romande. Sites des clubs d'Amsterdam, Rotterdam, Utrecht, Eindhoven pour les Pays-Bas.
- ticketswap.fr : par salle ou par artiste, de bonnes pistes pour les clubs allemands et belges. Le site refuse les robots.
- shotgun.live et Instagram : quelques dates précises autour de Metz, Nancy et Luxembourg, jamais une liste entière.`);

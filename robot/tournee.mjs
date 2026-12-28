// Aide à la tournée faite à la main (data/manuel.json), en dehors des passages du robot.
//   node robot/tournee.mjs            → ce qu'il faut revérifier, et les doublons probables avec la carte
//   node robot/tournee.mjs --menage   → enlève les soirées passées, trie, une soirée par ligne
import { readFileSync, writeFileSync } from 'node:fs';
import { centreVille, codePays, distanceKm, finCalcul, nuit } from './outils.mjs';

const ICI = new URL('../data/', import.meta.url), lis = f => JSON.parse(readFileSync(new URL(f, ICI)));
let liste = lis('manuel.json');
if (process.argv.includes('--menage')) {
  const avant = liste.length;
  liste = liste.filter(e => finCalcul(e) > Date.now()).sort((a, b) => a.debut.localeCompare(b.debut) || a.nom.localeCompare(b.nom));
  writeFileSync(new URL('manuel.json', ICI), '[\n' + liste.map(e => JSON.stringify(e)).join(',\n') + '\n]\n');
  console.log(`Ménage : ${avant - liste.length} soirées passées enlevées, ${liste.length} restent.`);
}

const jours = e => Math.round((Date.now() - Date.parse(e.vu)) / 864e5), dans = e => Math.round((finCalcul(e) - Date.now()) / 864e5);
const carte = lis('soirees.json').soirees, enLigne = e => carte.find(s => s.debut.slice(0, 10) === e.debut.slice(0, 10) && s.sources.some(x => x.url === new URL(e.lien).href));
// Le robot rouvre lui-même les pages qui l'acceptent : ne restent à voir à la main que celles qu'il ne peut pas lire, ou pas confirmer.
const aVoir = liste.filter(e => finCalcul(e) > Date.now()).map(e => ({ ...e, vu: enLigne(e)?.vu > e.vu ? enLigne(e).vu : e.vu })).filter(e => jours(e) >= (dans(e) < 21 ? 6 : 21));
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

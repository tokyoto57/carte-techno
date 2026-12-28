// L'annuaire des boîtes techno : data/annuaire.json (tenu à la main) devient data/boites.json (lu par l'appli),
// avec la position de chaque boîte et la liste de ses soirées à venir.
import { centreVille, codePays, distanceKm } from './outils.mjs';
import { placeAdresses } from './adresses.mjs';
import { cle, classe, STYLES } from '../lib/styles.js';

// « Lehmann Club » et « Lehmann », « MS Connexion Complex » et « MS Connexion » : la même boîte.
const COURANTS = new Set('le la les l un du de des d the club der die das den het bar disco discotheque diskothek salle grande petite hall complex klub kulturzentrum koln koeln berlin paris amsterdam'.split(' '));
const mots = nom => { const l = cle(nom).split(' ').filter(Boolean), u = l.filter(m => !COURANTS.has(m)); return u.length ? u : l; };
const contient = (a, b) => b.every(m => a.includes(m));
export function chezElle(boite, soiree) {
  if (!soiree.lieu || (boite.pays || 'FR') !== (soiree.pays || 'FR')) return false;
  const km = boite.lat != null && soiree.lat != null ? distanceKm(boite, soiree) : null, memeVille = !!soiree.ville && cle(soiree.ville) === cle(boite.ville);
  if (!(memeVille || (km != null && km < 12))) return false;
  if (km != null && km > 3 && boite.precision === 'exact' && soiree.precision === 'exact') return false;   // même nom, mais à l'autre bout de la ville
  const S = mots(soiree.lieu);
  return [boite.nom, ...(boite.alias || [])].some(n => { const B = mots(n); return contient(S, B) || (contient(B, S) && S.join('').length > 3); });
}

export async function relieBoites(annuaire, soirees) {
  const boites = [];
  for (const b of annuaire) {
    const pays = codePays(b.pays) || 'FR', v = await centreVille(b.ville, b.dep, pays);
    const place = b.lat != null && b.lon != null;
    boites.push({ ...b, pays: pays === 'FR' ? null : pays, ville: pays === 'FR' ? b.ville : v?.nom || b.ville, lieu: b.nom, lat: place ? b.lat : v?.lat ?? null, lon: place ? b.lon : v?.lon ?? null, precision: place ? 'exact' : 'ville' });
  }
  const a = x => soirees.filter(s => chezElle(x, s));
  // Une soirée déjà placée au mètre près donne la position et l'adresse de sa boîte (c'est la page de la soirée qui l'écrit) ; sinon, l'adresse de l'annuaire.
  for (const b of boites) {
    const l = a(b).filter(s => s.precision === 'exact' && s.lat != null), s = l.find(s => s.adresse) || l[0];
    if (s && b.precision !== 'exact') Object.assign(b, { lat: s.lat, lon: s.lon, precision: 'exact', adresse: s.adresse || b.adresse });
  }
  await placeAdresses(boites);
  return [...boites, ...autresSalles(soirees, boites)].map(b => {
    const { styles, autres } = b.classe || classe(b.styles);
    const x = { nom: b.nom, ville: b.ville, pays: b.pays, dep: b.dep, adresse: b.adresse, lat: b.lat, lon: b.lon, precision: b.precision, genre: b.genre, styles, autres, site: b.site, programme: b.programme, insta: b.insta, s: a(b).map(s => s.id) };
    for (const k of Object.keys(x)) if (x[k] == null || (k === 'autres' && !x[k].length)) delete x[k];
    return x;
  }).sort((x, y) => (x.pays || 'FR').localeCompare(y.pays || 'FR') || String(x.ville).localeCompare(y.ville) || x.nom.localeCompare(y.nom));
}

// Une salle absente de l'annuaire mais qui a au moins trois soirées techno à venir y entre d'elle-même, sans site ni Insta.
const PAS_UNE_BOITE = /\b(zenith|olympia|cigale|asteria|theatre|theater|opera|casino|cathedrale|eglise|musee|museum|abbaye|arena|arenes|stade|stadium|parc expo|parc des expositions|expo|messe|palais des sports|palais des congres|dome|ziggo|camping|plage|beach|lac|foret|chateau|lieu secret|secret|tba|tbc|open air|city|festival)\b/;
export function autresSalles(soirees, boites) {
  const groupes = [];
  for (const s of soirees) {
    if (!s.lieu || !s.ville || s.festival || PAS_UNE_BOITE.test(cle(s.lieu)) || boites.some(b => chezElle(b, s))) continue;
    const g = groupes.find(g => chezElle(g, s));
    if (g) g.l.push(s); else groupes.push({ nom: s.lieu, ville: s.ville, pays: s.pays || null, dep: s.dep, adresse: s.adresse, lat: s.lat, lon: s.lon, precision: s.precision, genre: 'soirees', l: [s] });
  }
  return groupes.filter(g => new Set(g.l.map(s => s.debut.slice(0, 10))).size >= 3).map(g => {
    const place = g.l.find(s => s.precision === 'exact' && s.lat != null), nb = {};
    for (const s of g.l) for (const y of s.styles) if (y !== 'autre') nb[y] = (nb[y] || 0) + 1;
    const styles = STYLES.map(s => s[0]).filter(y => nb[y] >= Math.max(1, g.l.length / 5));
    return { ...g, ...(place && { lat: place.lat, lon: place.lon, precision: 'exact', adresse: place.adresse || g.adresse }), dep: g.dep || place?.dep, classe: { styles: styles.length ? styles : ['autre'], autres: [] } };
  });
}

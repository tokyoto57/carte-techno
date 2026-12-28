// Billetteries généralistes, sans étiquette de style fiable : ce concert est-il vraiment électro ?
// Il faut un artiste connu du milieu, ou un style écrit en toutes lettres. Dans le doute, on laisse de côté.
import { readFileSync } from 'node:fs';
import { propre } from './outils.mjs';
import { cle, classe, stylesDansTexte } from '../lib/styles.js';

const lis = (p, defaut) => { try { return JSON.parse(readFileSync(new URL(p, import.meta.url))); } catch { return defaut; } };
const noms = l => new Set(l.map(cle).filter(n => n.length > 2));
// Artistes relevés dans les line-ups : ceux qui jouent surtout en soirée techno, tekno, hard ou trance, et les autres (house, EDM…).
const liste = lis('artistes.json', { techno: [], electro: [] });
const TECHNO = noms([...liste.techno, ...lis('cache/harderstylemap.json', { fiches: [] }).fiches.flatMap(f => f.lineup || [])]), ELECTRO = noms(liste.electro);
const RELEVES = noms([...lis('../data/manuel.json', []), ...['raveparty', 'toxicfamily', 'kulturs', 'goabase'].flatMap(s => lis(`cache/${s}.json`, { fiches: [] }).fiches)].flatMap(e => e.lineup || []));
export const connu = nom => [TECHNO, ELECTRO, RELEVES].some(l => l.has(cle(nom)));   // déjà vu dans un line-up
const PARLE = /\b(techno|tekno|psytrance|trance|rave|electro|electronique|electronica|electronics?|elektro|elektronische[mnrs]?|house|edm|drum bass)\b/;
const AILLEURS = /\b(pop|rap|rock|metal|punk|metalcore|hip hop|reggae|folk|chanson|jazz|r b|soul|funk|shatta|classical|afro|variete)\b/;

const morceaux = titre => [cle(titre), ...titre.split(/[+@:|,/•]|\s[-–—]\s|\s(?:x|w\/|feat\.?|ft\.?|avec|invite|pr[ée]sente?s?|et|&)\s/i).map(cle)];

// etiquettes : seulement si la source en donne de vraies (Shotgun) ; Fnac et See Tickets n'en ont pas.
export function electro(titre, description, etiquettes) {
  const texte = propre(String(description || '').replace(/<[^>]+>/g, ' ')) || '', tout = cle(`${titre} ${texte}`);
  const tags = (etiquettes || []).map(cle), ailleurs = tags.some(t => AILLEURS.test(t));
  const styles = stylesDansTexte(`${titre} ${texte}`);
  // Un artiste plutôt house, ou un nom très court (Mika, Vald, Kim…), ne suffit pas : il faut aussi un style dans le texte.
  const artiste = morceaux(titre).some(m => (TECHNO.has(m) && (m.length > 5 || styles.length)) || (ELECTRO.has(m) && styles.length));
  const garde = /\btechno\b/.test(cle(titre))
    || (artiste && (PARLE.test(tout) || tags.some(t => PARLE.test(t))) && (!ailleurs || styles.length))
    || (etiquettes && !ailleurs && (styles.some(s => tags.length || !['hardcore', 'trance'].includes(s)) || /\belectroni(que|c)\b/.test(cle(titre))));
  if (!garde) return null;
  if (/\b(metal|punk|metalcore|emo)\b/.test(tout) && styles.every(s => ['hardcore', 'trance'].includes(s))) return null;
  const { autres } = etiquettes?.length ? classe(etiquettes) : { autres: styles.length ? [] : ['electro'] };
  return { styles: styles.length ? [...styles, ...(autres.length ? ['autre'] : [])] : ['autre'], autres: styles.length || autres.length ? autres : ['electro'] };
}

// Autres genres électro, écrits dans un texte libre : affichés tels quels dans « Autre ».
const GENRES = [[/\btech ?house\b/, 'Tech house'], [/\b(deep|progressive|afro|acid|funky|electro) house\b/, 'House'], [/\bhouse\b(?! of\b)/, 'House'], [/\b(electro|elektro)\b/, 'Electro'],
  [/\b(electronic|electronics|electronique|electroniques|elektronische[mnrs]?|electronica)\b/, 'Électronique'], [/\b(drum bass|drum and bass|drum n bass|dnb|jungle)\b/, 'Drum & bass'],
  [/\b(breakbeat|breaks)\b/, 'Breakbeat'], [/\bdubstep\b/, 'Dubstep'], [/\b(uk garage|ukg)\b/, 'UK garage'], [/\bebm\b/, 'EBM'], [/\bedm\b/, 'EDM'], [/\brave\b/, 'Rave']];
export function genresDansTexte(texte) {
  let t = ` ${cle(texte)} `;
  const trouves = new Set();
  for (const [r, nom] of GENRES) t = t.replace(new RegExp(r.source, 'g'), () => { trouves.add(nom); return '|'; });   // « tech house » ne compte pas aussi comme « house »
  return [...trouves];
}

// Agenda généraliste d'un petit pays : une soirée DJ ou un live électro suffit, même sans style de la liste (elle va dans « Autre »).
// Un concert de rock ou de pop qui parle d'électro au passage ne compte pas.
// club : la source ne liste que des nuits en club, donc inutile d'y chercher « DJ », et une nuit house compte aussi.
export function sortieElectro(titre, texte, { club = false } = {}) {
  const t = cle(`${titre} ${texte}`), duTitre = stylesDansTexte(titre).filter(s => !['hardcore', 'trance'].includes(s));
  if (AILLEURS.test(t) && !duTitre.length) return null;
  const precis = electro(titre, texte, []);
  if (precis) return precis;
  const genres = genresDansTexte(t);
  if (club) return genres.length ? { styles: ['autre'], autres: genres } : null;
  if (!genres.some(g => ['Electro', 'Électronique', 'Rave', 'EDM', 'Tech house'].includes(g))) return null;   // house, disco ou drum & bass seules : pas le sujet
  return /\b(dj|djs|dj set|club|clubbing|clubnight|rave|dancefloor|tanzflache)\b/.test(t) ? { styles: ['autre'], autres: genres } : null;
}

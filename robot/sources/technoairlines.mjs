// Techno Airlines : accord écrit du site, le 29/12/2026, pour les festivals qu'il liste.
// Leurs conditions : seulement les faits (nom, dates, lieu, line-up), ni textes ni images ; « Source : Techno Airlines » avec un lien normal vers leur page
// de chaque festival ; le bouton billetterie mène lui aussi à leur page. On ne garde donc d'eux ni prix, ni lien de billetterie, ni site officiel.
// Quand une autre source donne déjà la billetterie d'un festival, leur fiche ne sert pas (« cede », voir fusion.mjs) : le bouton ne mènerait pas chez eux.
// Leur accord ne parle que des festivals : jamais leurs pages de clubs ou de soirées. Ne rien ajouter sans le leur demander.
import { readFileSync } from 'node:fs';
import { centreVille, dansPays, dors, finCalcul, propre, Refus, telecharge, texteHtml, verifieRobots } from '../outils.mjs';
import { cle, stylesDansTexte } from '../../lib/styles.js';
import { evenements } from './boites.mjs';

const SITE = 'https://www.technoairlines.com', HEURE = 36e5, JOUR = 24 * HEURE;
const PAYS = { france: 'FR', belgium: 'BE', germany: 'DE', netherlands: 'NL', switzerland: 'CH', luxembourg: 'LU' };
// Une page par pays donne la liste ; la page de chaque festival est ouverte une fois, puis relue chaque semaine pour le line-up. Cinq secondes entre deux pages.
export const REGLE = { pause: 5000, repos: 60000, budget: 18 * 6e4, entrePassages: 20 * HEURE, relecture: 7 * JOUR };

export default {
  id: 'technoairlines', nom: 'Techno Airlines (festivals)', site: `${SITE}/techno-festivals`, acces: 'pages publiques, avec son accord écrit', videOk: true, pages: true,
  luLe: pages => pages.passage?.ok,
  souci: pages => pages.passage && pages.passage.ok !== pages.passage.le ? pages.passage.arret : null,
  async lis(cache = {}) {
    if (cache.passage && Date.now() - cache.passage.le < REGLE.entrePassages) return cache;
    return passe(cache);
  },
  traduis: async pages => (await Promise.all(Object.entries(pages).filter(([u, p]) => u.startsWith('https:') && p.f).map(([u, p]) => traduis(p, u)))).filter(Boolean),
};

export async function passe(cache, { pause, repos, budget, relecture } = REGLE) {
  const debut = Date.now(), pages = { ...cache }, listes = { ...cache.listes }, note = { listes: 0, festivals: 0, pages: 0 }, refusees = [];
  let rates = 0, arret = null;
  const ouvre = async u => {
    await verifieRobots(u);
    note.pages++;
    try { const t = await telecharge(u, { type: 'texte', essais: 1, pause }); rates = 0; return t; } catch (e) {
      // Une vérification anti-robot ne se passe pas : page laissée de côté, une minute de repos, et on arrête à la deuxième.
      if (e instanceof Refus) { refusees.push(new URL(u).pathname); if (!/anti-robot/.test(e.message) || refusees.length > 1) throw e; await dors(repos); throw new Error(e.message); }
      if (![404, 410].includes(e.code) && ++rates >= 3) throw new Refus('technoairlines.com ne répond plus');
      throw e;
    } finally { await dors(pause); }   // la pause compte à partir de la fin de la page
  };
  try {
    for (const nom of Object.keys(PAYS)) {
      const vus = new Set();
      try {
        for (let n = 1, total = 1; n <= 6 && vus.size < total; n++) {   // « Load More » : la page suivante, seulement s'il en manque
          const html = await ouvre(`${SITE}/techno-festivals/${nom}${n > 1 ? `/page/${n}` : ''}`), avant = vus.size;
          if (n === 1) total = +(texteHtml(html).match(/(\d+) festivals? found/i)?.[1] || 0);
          for (const u of liens(html, nom)) vus.add(u);
          if (vus.size === avant) break;
        }
      } catch (e) { if (e instanceof Refus) throw e; if (!vus.size) { listes[nom] = { ...listes[nom], essai: debut, souci: e.message }; continue; } }
      [...vus].forEach((u, i) => { pages[u] = { ...pages[u], pays: PAYS[nom], rang: i, vu: debut }; });
      listes[nom] = { lu: debut, nb: vus.size }; note.listes++;
    }
    // Les festivals jamais ouverts d'abord, dans l'ordre des dates et un pays après l'autre ; puis les plus anciennes lectures.
    const file = Object.entries(pages).filter(([u, p]) => u.startsWith('https:') && p.vu === debut && debut - (p.lu || 0) > relecture).sort(([, a], [, b]) => (a.lu || 0) - (b.lu || 0) || a.rang - b.rang);
    for (const [u, p] of file) {
      if (Date.now() - debut > budget) break;
      try { const f = lisFestival(await ouvre(u), u); p.lu = Date.now(); if (f) p.f = f; else p.illisible = true; note.festivals++; } catch (e) { if (e instanceof Refus) throw e; if ([404, 410].includes(e.code)) delete pages[u]; }
    }
  } catch (e) { arret = e.message; }
  // Passé, ou plus dans la liste de son pays depuis trois jours : le festival s'en va.
  for (const [u, p] of Object.entries(pages)) if (u.startsWith('https:') && (p.f && finCalcul(p.f) < debut || p.vu < debut - 3 * JOUR)) delete pages[u];
  pages.listes = listes;
  pages.passage = { le: debut, ok: note.listes ? debut : cache.passage?.ok || null, ...note, minutes: Math.round((Date.now() - debut) / 6e4), ...(refusees.length ? { refusees } : {}), ...(arret ? { arret } : {}) };
  const l = Object.entries(pages).filter(([u]) => u.startsWith('https:'));
  console.log(`· techno airlines : ${note.pages} pages en ${pages.passage.minutes} min, ${Object.entries(listes).map(([n, x]) => `${n} ${x.nb ?? x.souci}`).join(', ')} ; ${l.filter(([, p]) => p.f).length} festivals lus sur ${l.length}, ${l.filter(([, p]) => p.illisible && !p.f).length} illisibles${arret ? `, arrêté : ${arret}` : ''}`);
  return pages;
}

// Les pages de festivals d'une liste, dans l'ordre. L'adresse finit par le pays et l'année : « /festival/time-warp-mannheim-germany-2027 ».
export const liens = (html, pays) => [...new Set([...html.matchAll(/href=["'](?:https:\/\/www\.technoairlines\.com)?(\/festival\/[\w%.-]+?-(?:20\d\d))\/?["'#?]/g)].map(m => m[1]).filter(c => new RegExp(`-${pays}-20\\d\\d$`).test(c)).map(c => SITE + c))];

const MOIS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
// « Saturday 20 March 2027 », « 22-31 January 2027 10 days », « 30 April - 1 May 2027 », « 30 December 2026 - 1 January 2027 »
export function dates(t) {
  const m = String(t || '').match(/(?:(\d{1,2})(?:\s+([a-z]{3,9}))?(?:\s+(20\d\d))?\s*[-–—]\s*)?(\d{1,2})\s+([a-z]{3,9})\s+(20\d\d)/i), mois = n => n && MOIS.findIndex(x => x.startsWith(n.toLowerCase().slice(0, 3))) + 1;
  if (!m || !mois(m[5]) || m[2] && !mois(m[2])) return null;
  const iso = (a, mo, j) => `${a}-${String(mo).padStart(2, '0')}-${String(j).padStart(2, '0')}`, fin = iso(+m[6], mois(m[5]), +m[4]);
  if (!m[1]) return { debut: fin, fin: null };
  const mo = mois(m[2]) || mois(m[5]), debut = iso(+(m[3] || (mo > mois(m[5]) ? m[6] - 1 : m[6])), mo, +m[1]);
  return debut < fin && !Number.isNaN(Date.parse(debut)) && !Number.isNaN(Date.parse(fin)) ? { debut, fin } : null;
}

// La page d'un festival : son titre, son bloc « Quick facts » et sa liste « Full lineup ». Rien d'autre n'est gardé.
export function lisFestival(html, u) {
  const faits = Object.fromEntries([...html.matchAll(/<dt\b[^>]*>([\s\S]*?)<\/dt>\s*<dd\b[^>]*>([\s\S]*?)<\/dd>/gi)].map(([, t, d]) => [cle(texteHtml(t)), propre(texteHtml(d.replace(/<a\b[^>]*>\s*(?:Directions|Map|Hotels)[\s\S]*?<\/a>/gi, ''))) || '']));
  const ld = evenements(html, u)[0], titre = propre(texteHtml(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1])), quand = dates(faits.dates) || (ld && { debut: ld.debut.slice(0, 10), fin: ld.fin && ld.fin.slice(0, 10) > ld.debut.slice(0, 10) ? ld.fin.slice(0, 10) : null });
  const nom = sansVille(titre || ld?.nom || '');
  if (!nom || !quand) return null;
  const bloc = html.match(/<h2\b[^>]*>\s*(?:<[^>]+>\s*)*Full line-?up\b[\s\S]*?<\/h2>([\s\S]*?)(?=<h2\b|$)/i)?.[1] || '';
  const lineup = uniques([...[...bloc.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi)].map(m => propre(texteHtml(m[1]))), ...(ld?.lineup || [])]);
  const statut = /cancel/i.test(faits.status) ? 'annule' : /postpon/i.test(faits.status) ? 'reporte' : null;
  return Object.fromEntries(Object.entries({ nom, ...quand, lieu: faits.venue || ld?.lieu, ville: faits.city || ld?.ville, geo: ld?.geo, adresse: ld?.adresse, lineup: lineup.length ? lineup.slice(0, 120) : null, statut }).filter(([, x]) => x));
}
// « Tropical Mountain (Schiffweiler (Landsweiler-Reden), Germany) 2027 » : la ville et l'année sont déjà ailleurs.
const sansVille = n => n.replace(/\s*\((?:[^()]|\([^()]*\))*\)\s*(?:20\d\d)?\s*$/, '').trim();
const uniques = l => { const vus = new Set(); return l.filter(n => n && n.length > 1 && n.length < 60 && !/^\+?\d+( more)?$|\b(tba|tbc|and more|more to come|to be announced)\b/i.test(n) && !vus.has(cle(n)) && vus.add(cle(n))); };

// ---------- De la page à la fiche ----------
// Ces grands festivals de rock, de rap ou de variété sont dans leur liste, mais pas sur une carte techno.
const GENERALISTES = /\b(eurockeennes|garorock|beauregard|main square|cabaret vert|v and b|nuits secretes|solidays|ardentes|pukkelpop|ronquieres|rock|werchter|hurricane|southside|deichbrand|pinkpop|lowlands|paleo|gurten|frauenfeld|lollapalooza|szene openair|down the rabbit hole|best kept secret|big day out|francofolies|venoge|grauzone|glucksgefuhle)\b/;
const LIEUX_DITS = { prora: { lat: 54.438, lon: 13.574 }, 'vue des alpes': { lat: 47.072, lon: 6.87 } };   // absents des listes de villes
const INCONNU = /\b(tba|tbc|announced|secret|various|multiple)\b/i;
export async function traduis({ f, pays, lu }, u) {
  const nom = sansVille(f.nom), dite = (f.ville || '').replace(/\s*\(.*$/, ''), commune = dite && !INCONNU.test(dite) ? dite : null;   // « Rastede (Nethen) »
  if (GENERALISTES.test(cle(nom))) return null;
  const [lat, lon] = f.geo || [], ici = dansPays(lat, lon, pays), v = commune && (LIEUX_DITS[cle(commune)] || await centreVille(commune, null, pays));
  if (!commune && !ici) return null;                             // « TBA castle » : on ne sait pas encore où. Une petite ville inconnue est cherchée plus loin, par adresses.mjs.
  // « Westfalenhallen, Rheinlanddamm 200 » : la salle, puis la rue. « Avoriaz, France » : pas de salle.
  const [salle, ...rue] = (f.lieu || '').split(/\s*,\s*/), lieu = salle && !INCONNU.test(salle) && cle(salle) !== cle(commune) ? salle : null, numero = rue.find(r => /\d/.test(r));
  return {
    nom, debut: f.debut, fin: f.fin || null, lieu, adresse: f.adresse || (numero && commune ? `${numero}, ${commune}` : null), ville: v?.nom || commune, dep: v?.dep || null, pays,
    lat: ici ? lat : v?.lat ?? null, lon: ici ? lon : v?.lon ?? null, precision: ici && lieu ? 'exact' : 'ville', ...style({ ...f, nom }), lineup: f.lineup || [], orga: [], prix: null, billetterie: null, ticket: true, cede: true, festival: true,
    statut: f.statut || null, vu: new Date(lu).toISOString(), source: { nom: 'Techno Airlines', url: u },
  };
}

// Leur accord ne parle pas de style, et on ne l'invente pas : un style écrit dans le nom, sinon ce que jouent d'habitude les artistes annoncés, dans les autres soirées de la carte.
let habitudes = null;
export function style({ nom, lineup = [] }, connus = habitudes ??= apprend()) {
  const dits = stylesDansTexte(nom);
  if (dits.length) return { styles: dits, autres: [] };
  const l = lineup.flatMap(n => n.split(/\s+(?:b2b|vs|&)\s+/i)).map(n => connus.get(cle(n))).filter(Boolean), total = {};
  for (const x of l) for (const [s, part] of Object.entries(x)) total[s] = (total[s] || 0) + part;
  const forts = Object.entries(total).filter(([, n]) => n / l.length >= 0.3).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([s]) => s);
  return l.length >= 3 && forts.length ? { styles: forts, autres: [], deduit: 'les artistes' } : { styles: ['autre'], autres: ['Électronique'], deduit: 'le classement de Techno Airlines' };
}
// Artiste → part de chaque style dans les soirées de la carte où il passe et dont le style est écrit.
export function apprend(soirees) {
  try { soirees ??= JSON.parse(readFileSync(new URL('../../data/soirees.json', import.meta.url))).soirees; } catch { soirees = []; }
  const vus = new Map();
  for (const s of soirees) {
    if (s.deduit || s.festival || !s.lineup || !s.styles.some(x => x !== 'autre')) continue;   // un festival mélange les styles : il n'apprend rien sur un artiste
    for (const n of new Set(s.lineup.map(cle))) { const x = vus.get(n) || { n: 0, s: {} }; x.n++; for (const k of s.styles) if (k !== 'autre') x.s[k] = (x.s[k] || 0) + 1; vus.set(n, x); }
  }
  return new Map([...vus].filter(([n]) => n.length > 2).map(([n, x]) => [n, Object.fromEntries(Object.entries(x.s).map(([k, m]) => [k, m / x.n]))]));
}

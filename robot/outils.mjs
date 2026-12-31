// Outils communs du robot : téléchargement poli, robots.txt, JSON-LD, dates, distances, villes.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cle } from '../lib/styles.js';

// Le nom d'un site, écrit comme il l'écrit lui-même : c'est ce que montre « Source : … ».
const NOMS_SITES = { 'raveparty.fr': 'RaveParty.fr', 'oazis.app': 'Oazis', 'ra.co': 'Resident Advisor', 'shotgun.live': 'Shotgun', 'xceed.me': 'Xceed', 'technoairlines.com': 'Techno Airlines' };
export const nomSite = url => { const h = new URL(url).host.replace(/^www\./, ''); return NOMS_SITES[h] || h; };

const DEPOT = process.env.GITHUB_REPOSITORY || 'tokyoto57/carte-techno';
export const AGENT = 'carte-techno';
export const UA = `${AGENT}/1.0 (+https://github.com/${DEPOT}; appli perso non commerciale)`;

export const dors = ms => new Promise(r => setTimeout(r, ms));

// Le site a dit non (connexion, blocage, captcha) : on n'insiste pas et on ne contourne pas.
export class Refus extends Error {}

// Sites où le robot ne va jamais, même si leur robots.txt l'autorise : ils lui ont demandé de prouver qu'il est humain, ou leurs conditions
// interdisent la lecture automatique sans leur accord. Leurs dates viennent de relevés à la main, avec le lien. À retirer d'ici seulement avec leur accord écrit.
const SANS_ROBOT = {
  'vérification anti-robot': ['ticket.io', 'regioactive.de', 'atelier.lu', 'ticketswap.com', 'ticketswap.fr', 'ticketswap.de', 'ticketswap.be', 'ticketswap.nl', 'eventim-light.com', 'tixforgigs.com', 'we-are-together.net'],
  'ses dates arrivent par son API ouverte, ses pages ne se reprennent pas': ['xceed.me'],
  'ses dates arriveront par un fichier que prépare RaveParty': ['raveparty.fr'],
  'pas de robot sans accord': ['ra.co', 'shotgun.live', 'partyflock.nl', 'harderdates.de', 'technobeatscloud.com', 'paytix.lu', 'kulturfabrik.lu', 'stager.co', 'darkxnash.de', 'jds.fr', 'rausgegangen.de', 'spot-event.eu', 'fridaspier.de', 'eventbrite.com', 'eventbrite.fr', 'eventbrite.de', 'dice.fm', 'helloasso.com'],
};
export const sansRobot = hote => Object.keys(SANS_ROBOT).find(r => SANS_ROBOT[r].some(h => hote === h || hote.endsWith('.' + h))) || null;
const CONTROLE = /security check|sicherheits(?:ü|ue)?berpr(?:ü|ue)fung|sicherheitspr(?:ü|ue)fung|just a moment|one moment,? please|attention required|verify (?:that )?you are human|are you (?:a )?(?:human|robot)|captcha|access denied|pardon our interruption|vérification de sécurité/i;

const dernierAppel = new Map();
export async function telecharge(url, { type = 'json', pause = 1000, essais = 3, delai = 30000, entetes = {} } = {}) {
  const hote = new URL(url).host;   // on ne cite jamais l'adresse complète : elle peut contenir une clé
  for (let n = 1; ; n++) {
    const attente = (dernierAppel.get(hote) || 0) + pause - Date.now();
    if (attente > 0) await dors(attente);
    dernierAppel.set(hote, Date.now());
    let rep;
    try {
      rep = await fetch(url, {
        headers: { 'user-agent': UA, accept: type === 'json' ? 'application/json' : '*/*', 'accept-language': 'fr', ...entetes },
        signal: AbortSignal.timeout(delai),
      });
    } catch (e) {
      if (n >= essais) throw new Error(`${hote} ne répond pas (${e.name})`);
      await dors(3000 * n);
      continue;
    }
    if (rep.headers.get('x-vercel-mitigated') || rep.headers.get('cf-mitigated')) throw new Refus(`${hote} demande une vérification anti-robot`);
    if ([401, 403, 451].includes(rep.status)) throw new Refus(`${hote} refuse le robot (code ${rep.status})`);
    if (rep.status === 429 || rep.status >= 500) {
      if (n >= essais) throw new Error(`${hote} est saturé ou en panne (code ${rep.status})`);
      await dors(Math.min(60, Number(rep.headers.get('retry-after')) || 5 * n) * 1000);
      continue;
    }
    if (!rep.ok) throw Object.assign(new Error(`${hote} répond ${rep.status}`), { code: rep.status });
    if (type === 'json') return rep.json();
    const texte = await rep.text();
    if (CONTROLE.test(texte.slice(0, 2e4).match(/<title\b[^>]*>([^<]*)/i)?.[1] || '')) throw new Refus(`${hote} demande une vérification anti-robot`);
    return texte;
  }
}

// ---------- robots.txt (RFC 9309) ----------
export function lisRobots(texte) {
  const groupes = [];
  let agents = null, regles = null;
  for (const ligne of texte.split(/\r?\n/)) {
    const m = ligne.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const [, champ, valeur] = [m[0], m[1].toLowerCase(), m[2]];
    if (champ === 'user-agent') {
      if (!agents || regles.length) groupes.push({ agents: agents = [], regles: regles = [] });
      agents.push(valeur.toLowerCase());
    } else if (agents && (champ === 'allow' || champ === 'disallow')) {
      if (valeur) regles.push({ ok: champ === 'allow', motif: valeur });
      else regles.push({ ok: true, motif: '/' });   // « Disallow: » vide = tout est permis
    }
  }
  const pour = a => groupes.filter(g => g.agents.includes(a)).flatMap(g => g.regles);
  return groupes.some(g => g.agents.includes(AGENT)) ? pour(AGENT) : pour('*');
}

export function robotsPermet(regles, chemin) {
  let gagnante = null;
  for (const r of regles) {
    const motif = r.motif.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$');
    if (!new RegExp('^' + motif).test(chemin)) continue;
    if (!gagnante || r.motif.length > gagnante.motif.length || (r.motif.length === gagnante.motif.length && r.ok)) gagnante = r;
  }
  return !gagnante || gagnante.ok;
}

const robotsLus = new Map();
export async function verifieRobots(url) {
  const { origin, host, pathname, search } = new URL(url), non = sansRobot(host.replace(/^www\./, ''));
  if (non) throw Object.assign(new Refus(`${host} : ${non}, le robot n'y va pas`), { attente: /fichier/.test(non) && non });
  if (!robotsLus.has(origin)) {
    let regles;
    try {
      regles = lisRobots(await telecharge(origin + '/robots.txt', { type: 'texte' }));
    } catch (e) {
      if (e.code >= 400 && e.code < 500) regles = [];   // pas de robots.txt : rien d'interdit
      else throw e;
    }
    robotsLus.set(origin, regles);
  }
  if (!robotsPermet(robotsLus.get(origin), pathname + search)) throw new Refus(`robots.txt de ${host} interdit ${pathname}`);
}

// ---------- Texte ----------
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', szlig: 'ß', oslash: 'ø', aring: 'å', aelig: 'æ', oelig: 'œ', ccedil: 'ç', euro: '€',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', ndash: '–', mdash: '—', hellip: '…', middot: '·', bull: '•' };
const ACCENTS = { acute: '\u0301', grave: '\u0300', circ: '\u0302', uml: '\u0308', tilde: '\u0303' };
const entite = (m, n) => {
  const a = n.match(/^([a-z])(acute|grave|circ|uml|tilde)$/i);
  if (a) return (a[1] + ACCENTS[a[2].toLowerCase()]).normalize('NFC');
  const c = ENTITES[n.toLowerCase()];
  return c === undefined ? m : /^[A-Z]/.test(n) ? c.toUpperCase() : c;
};
export const propre = s => {
  const t = String(s ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, entite)
    .normalize('NFKC').replace(/[\s\u200b-\u200d\ufeff]+/g, ' ').trim();
  return t || null;
};
// Texte visible d'une page ou d'un morceau de page
export const texteHtml = html => propre(String(html || '').replace(/<(script|style|noscript|svg)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')) || '';

// « AIX-EN-PROVENCE » → « Aix-en-Provence »
const PETITS = new Set('sur sous en de du des la le les lès et aux d l près'.split(' '));
export const capitales = s => s && s === s.toUpperCase() ? s.toLowerCase().replace(/\p{L}+/gu, (m, i) => i && PETITS.has(m) ? m : m[0].toUpperCase() + m.slice(1)) : s;

export function jsonLd(html) {
  const blocs = [];
  for (const [, brut] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const v = JSON.parse(brut);
      for (const x of Array.isArray(v) ? v : [v]) blocs.push(...(x['@graph'] || [x]));
    } catch { /* bloc mal formé : ignoré */ }
  }
  return blocs;
}

export const lienOk = u => {
  try { const x = new URL(String(u).trim()); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; }
};

// Lien d'affiliation → vraie adresse de la billetterie, sans paramètres de pistage.
export function billetterie(u) {
  let lien = lienOk(u);
  if (!lien) return null;
  for (const p of ['u', 'url', 'murl', 'ued', 'p']) {
    const cible = lienOk(new URL(lien).searchParams.get(p));
    if (cible) { lien = cible; break; }
  }
  const x = new URL(lien);
  for (const p of [...x.searchParams.keys()]) if (/^(utm[_-]|fbclid|gclid|igsh|irclickid|ref$|aff$|affiliate|af_|avpt|_gl$|_ga)/i.test(p)) x.searchParams.delete(p);
  return x.href;
}

// Même billetterie = même soirée : shotgun.live/fr/events/xxx et shotgun.live/en/festivals/xxx → shotgun:xxx
export function cleBillet(u) {
  const lien = lienOk(u);
  if (!lien) return null;
  const x = new URL(lien), hote = x.host.replace(/^(www|fr|m)\./, '');
  const chemin = x.pathname.replace(/\/+$/, '');
  if (hote === 'shotgun.live') {
    const m = chemin.match(/\/(?:events|festivals)\/([^/]+)$/);
    return m ? `shotgun:${m[1].toLowerCase()}` : null;
  }
  if (hote === 'xceed.me') { const m = chemin.match(/\/event\/[^/]+\/(\d+)/); return m ? `xceed:${m[1]}` : null; }   // la même soirée en français, en anglais ou en allemand
  if (hote.endsWith('harderstylemap.com')) return null;
  return chemin.length > 1 ? (hote + chemin).toLowerCase() : null;
}

// Une page où l'on achète sa place pour une soirée précise, reconnue à son adresse : un vendeur connu, avec la soirée dedans.
// Une liste (ville, salle, recherche) ou l'accueil d'une boutique n'en est pas une. Resident Advisor et TicketSwap non plus : le premier ne vend pas toujours, le second revend.
const GUICHETS = [
  /^shotgun\.live\/([a-z-]+\/)?(events|festivals)\/[^/]{3,}/, /^[\w-]+\.ticket\.io\/[a-z0-9]{6,14}(\/|$)/i, /^stagedates\.com\/events\/.{6,}/, /(^|\.)stgdts\.com\/(events\/.{6,}|\d{4,})/, /^xceed\.me\/.+\/event\/[^/]+\/\d+/,
  /^shop\.paylogic\.com\/[0-9a-f]{20,}/, /^shop\.(weeztix\.com|eventix\.io)\/[0-9a-f-]{20,}/, /^(weeztix|eventix)\.shop\/\w{6,}/, /\.stager\.co\/shop\/\w+\/events\/\d+/, /ticketlodge\.de\/[^/]{5,}/, /^fourvenues\.com\/[\w-]+\/\w{3,8}$/,
  /^eventbrite\.[a-z.]+\/e\/.{6,}/, /^eventfrog\.(ch|de|at)\/(\w\w\/p\/.+|[\w-]{8,}$)/, /^petzi\.ch\/(\w\w\/)?events\/\d+/, /^ticketino\.com\/\w\w\/event\/.+/i, /^tixforgigs\.com\/([\w-]+\/)?event\/\d+/i,
  /^(eventim\.[a-z.]+|oeticket\.com|ticketcorner\.ch|([\w-]+\.)?fnacspectacles\.com|francebillet\.com)\/(noapp\/)?event\/.+/, /^eventim-light\.com\/\w\w\/a\/\w+\/e\/\w+/, /^seetickets\.com\/\w\w\/d\/event\/.+/, /^ticketmaster\.[a-z.]+\/(\w\w\/)?(manifestation|event)\/.+/,
  /^dice\.fm\/([\w-]+\/)*event\/.+/, /^link\.dice\.fm\/\w+/, /^my\.weezevent\.com\/[\w-]{5,}/, /^billetweb\.fr\/(?!pro\b|multi_event)[\w-]{5,}/, /^helloasso\.com\/associations\/[^/]+\/evenements\/.+/, /^yurplan\.com\/.*events?\/.+/,
  /^(tickets?|billetterie|ticketing)\.[^/]+\/(?!(en|fr|de|nl)\/?$).{6,}/, /^paytix\.lu\/[\w-]*\d[\w-]*\/?$/, /^loveyourartist\.com\/\w\w\/events\/[A-Z0-9]{6,8}$/, /\.myticket\.de\/\w\w\/[\w-]{6,}/, /^(cirquid\.de\/offer|ticket-planet\.com\/events|universe\.com\/events|vivenu\.com\/event)\/.{4,}/, /resevents\.be\/event\/\d+/, /(^|\.)reservix\.de\/tickets-.+\/e\d+/, /^tixforgigs\.shop\/(\w\w\/)?events\/\d+/, /^infomaniak\.events\/([\w-]+\/)?shop\/\w+\/events\/\d+/, /^(sales\.ticketing|shop\.tickets)\.cm\.com\/.{6,}/, /\.ditix\.shop\/event\/\w+/, /\.weticket\.io\/.+\/shop/, /^ticketkings\.de\/event\/.+/, /^bz-ticket\.de\/event\/\d+/, /^tickettailor\.com\/events\/[^/]+\/\d+/, /^pretix\.eu\/[^/]+\/[^/]+/,
];
export function estGuichet(u) {
  const lien = lienOk(u);
  if (!lien) return false;
  const x = new URL(lien);
  return GUICHETS.some(r => r.test(x.host.replace(/^(www|fr|m)\./, '') + x.pathname));
}
// Le lien des billets sur la page officielle d'une soirée. Deux ventes différentes sur la même page : on ne devine pas laquelle est la bonne.
export function lienDeVente(html, url) {
  const ventes = new Map();
  for (const [, h] of String(html).matchAll(/<(?:a|iframe)\b[^>]*?\s(?:href|src)=["']([^"']+)["']/gi)) {
    let u = null; try { u = billetterie(new URL(propre(h), url).href); } catch { continue; }
    if (u && estGuichet(u)) ventes.set(cleBillet(u) || u, u);
  }
  return ventes.size === 1 ? [...ventes.values()][0] : null;
}

// La même billetterie, sans son adresse : de quoi reconnaître une soirée sans garder le lien.
export const empreinte = u => { const k = cleBillet(u); return k && createHash('sha1').update(k).digest('hex').slice(0, 12); };

// ---------- Dates ----------
const FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const morceaux = d => Object.fromEntries(FMT.formatToParts(d).map(p => [p.type, p.value]));

// Instant → heure de Paris écrite « 2027-01-16T23:00 »
export function heureParis(iso) {
  const p = morceaux(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// Heure de Paris « 2027-01-16T23:00 » → instant (ms)
export function instant(local) {
  const [j, h = '00:00'] = local.split('T');
  const utc = Date.parse(`${j}T${h}:00Z`);
  const ecart = Date.parse(heureParis(utc) + ':00Z') - utc;
  const essai = utc - ecart;
  return essai - (Date.parse(heureParis(essai) + ':00Z') - utc);
}

// Fin réelle ou estimée, seulement pour savoir si la soirée est passée (jamais affichée).
export function finCalcul(e) {
  if (e.fin) return e.fin.length === 10 ? instant(e.fin + 'T23:59') + 6 * 36e5 : instant(e.fin);
  return e.debut.length === 10 ? instant(e.debut + 'T23:59') + 8 * 36e5 : instant(e.debut) + 10 * 36e5;
}

// Une « soirée » de onze mois, c'est une faute de frappe sur la page d'origine : la fin redevient « non précisée ».
// « Jusqu'au lendemain 23:59 » veut dire que l'heure n'a pas été saisie : on ne garde que le jour.
export function finCredible(f) {
  if (!f.fin) return f;
  if (instant(f.fin) - instant(f.debut) > 12 * 864e5) return { ...f, fin: null };
  return /T23:59$/.test(f.fin) && f.fin.slice(0, 10) > f.debut.slice(0, 10) ? { ...f, fin: f.fin.slice(0, 10) } : f;
}

// « Saturday, March 20, 2027 » → 2027-03-20 ; « 9:00 pm » → 21:00
const MOIS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
export function dateAnglaise(texte) {
  const m = String(texte || '').match(new RegExp(`\\b(${MOIS_EN.join('|')})\\s+(\\d{1,2}),?\\s+(20\\d\\d)\\b`, 'i'));
  return m ? `${m[3]}-${String(MOIS_EN.indexOf(m[1].toLowerCase()) + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` : null;
}
export function heure24(texte) {
  const m = String(texte || '').match(/\b(\d{1,2})[:.h](\d{2})\s*(am|pm)?\b/i);
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const h = m[3] ? +m[1] % 12 + (/pm/i.test(m[3]) ? 12 : 0) : +m[1];
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

// La « nuit » d'une soirée : 23 h 59 le 15 et 0 h 30 le 16 tombent le même soir.
export const nuit = e => e.debut.length === 10 ? e.debut : heureParis(instant(e.debut) - 8 * 36e5).slice(0, 10);

// ---------- Lieux ----------
export function distanceKm(a, b) {
  const r = Math.PI / 180, dx = (b.lat - a.lat) * r, dy = (b.lon - a.lon) * r;
  const s = Math.sin(dx / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dy / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}

// Les 6 pays de la carte. Chaque zone sert à écarter une position absurde (0,0, ou un autre continent).
export const PAYS = { FR: 'France', LU: 'Luxembourg', BE: 'Belgique', DE: 'Allemagne', NL: 'Pays-Bas', CH: 'Suisse' };
const ZONES = {
  FR: [[41.2, 51.3, -5.6, 9.8], [15.7, 16.6, -61.9, -60.9], [14.3, 14.95, -61.3, -60.7], [2, 6, -54.7, -51.5], [-21.5, -20.7, 55.1, 55.9], [-13.1, -12.5, 44.9, 45.4]],
  LU: [[49.42, 50.2, 5.7, 6.55]], BE: [[49.47, 51.53, 2.5, 6.45]], DE: [[47.2, 55.1, 5.8, 15.1]], NL: [[50.7, 53.6, 3.3, 7.3]], CH: [[45.8, 47.85, 5.9, 10.55]],
};
export const dansPays = (lat, lon, pays = 'FR') => Number.isFinite(lat) && Number.isFinite(lon) && (ZONES[pays] || []).some(([a, b, c, d]) => lat >= a && lat <= b && lon >= c && lon <= d);
const NOMS_PAYS = { FR: 'france|fr', LU: 'luxembourg|luxemburg|letzebuerg|lu', BE: 'belgique|belgium|belgie|belgien|be', DE: 'allemagne|germany|deutschland|de', NL: 'pays bas|netherlands|the netherlands|nederland|niederlande|holland|hollande|nl', CH: 'suisse|switzerland|schweiz|die schweiz|svizzera|ch' };
export const codePays = nom => Object.keys(NOMS_PAYS).find(c => NOMS_PAYS[c].split('|').includes(cle(nom))) || null;

// Pays d'une position d'après les frontières (Natural Earth, précision d'environ 1 km) : LU, BE, DE, NL, CH ou null.
const FRONTIERES = JSON.parse(readFileSync(new URL('../lib/pays.json', import.meta.url))).features
  .map(f => [f.properties.pays, f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates]);
const dedans = ([x, y], anneau) => {
  let ok = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i++) {
    const [xi, yi] = anneau[i], [xj, yj] = anneau[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) ok = !ok;
  }
  return ok;
};
export const paysVoisin = (lat, lon) => FRONTIERES.find(([code, formes]) => dansPays(lat, lon, code) && formes.some(f => dedans([lon, lat], f[0]) && !f.slice(1).some(t => dedans([lon, lat], t))))?.[0] || null;

const lisVilles = f => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const cleVille = nom => cle(nom).replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte');
export const VILLES = lisVilles('villes.json').map(([nom, dep, lat, lon, hab]) => ({ nom, dep, lat, lon, hab, cle: cleVille(nom) }));
const parCle = new Map();
for (const v of VILLES) if (!parCle.has(v.cle)) parCle.set(v.cle, v);
// Villes de Belgique, d'Allemagne, du Luxembourg, des Pays-Bas et de Suisse, avec leurs noms locaux : « Trier » → Trèves, « Basel » → Bâle
const VOISINES = new Map();
for (const [nom, pays, lat, lon, hab, autres] of lisVilles('villes-voisins.json'))
  for (const n of [nom, nom.replace(/ \(.*/, ''), ...(autres || '').split('|')].filter(Boolean)) { const k = pays + cleVille(n); if (!VOISINES.has(k)) VOISINES.set(k, { nom, pays, dep: null, lat, lon, hab, cle: cleVille(nom) }); }
// « L-1475 Luxembourg City », « 50667 Köln », « 1012 AB Amsterdam », « Köln-Kalk », « Halle (Saale) »
function villeVoisine(nom, pays) {
  const c = cleVille(nom).replace(pays === 'NL' ? /^(?:nl )?\d{4} (?:[a-z]{2} )?(?=[a-z])/ : /^(?:(?:l|b|d|ch) )?\d{4,5} /, '');
  const mots = c.split(' ');
  for (let n = mots.length; n > 0; n--) { const v = VOISINES.get(pays + mots.slice(0, n).join(' ')); if (v) return v; }
  return null;
}

const demandees = new Map();
// Centre d'une commune. Petites communes : API officielle geo.api.gouv.fr (gratuite, sans clé).
export async function centreVille(nom, dep, pays = 'FR') {
  if (pays !== 'FR') return villeVoisine(nom, pays);
  const c = cleVille(nom).replace(/ (cedex|\d+).*$/, '');
  if (!c) return null;
  const locale = dep ? VILLES.find(v => v.cle === c && v.dep === dep) : parCle.get(c);
  if (locale) return locale;
  const k = c + '|' + (dep || '');
  if (!demandees.has(k)) demandees.set(k, (async () => {
    try {
      const q = new URLSearchParams({ nom: c, fields: 'nom,centre,codeDepartement,population', boost: 'population', limit: '5' });
      if (dep) q.set('codeDepartement', dep);
      const r = (await telecharge(`https://geo.api.gouv.fr/communes?${q}`, { pause: 100 })).find(x => cle(x.nom) === c);
      return r ? { nom: r.nom, dep: r.codeDepartement, lat: r.centre.coordinates[1], lon: r.centre.coordinates[0], cle: c } : null;
    } catch { return null; }
  })());
  return demandees.get(k);
}

// « den Atelier, 54 rue de Hollerich, L-1740 Luxembourg-Hollerich, Luxembourg » → salle, adresse, ville, pays
export async function decoupeLieu(texte, paysParDefaut = 'FR') {
  const bouts = (propre(texte) || '').split(/\s*,\s*/).filter(Boolean), dernier = bouts.length > 1 && codePays(bouts.at(-1));
  const pays = dernier || paysParDefaut;
  if (dernier) bouts.pop();
  for (let i = bouts.length - 1; i >= 0; i--) {
    if (/^(rue|route|avenue|av|place|quai|chemin|allee|boulevard)\b/.test(cle(bouts[i]))) continue;
    const v = await centreVille(bouts[i].replace(/^[A-Z]{1,2}[- ]?(?=\d{4})/, ''), null, pays);
    if (!v) continue;
    const milieu = bouts.slice(1, i), rue = milieu.filter(b => /\d/.test(b) || /(rue|route|avenue|place|quai|chemin|all[ée]e|boulevard|stra(ss|ß)e|straat|laan|plein|platz|weg)\b/i.test(b));
    return { lieu: i ? bouts[0] : null, adresse: rue.length ? [...rue, bouts[i]].join(', ') : null, ville: v.nom, dep: v.dep || null, pays };
  }
  return { lieu: bouts[0] || null, adresse: null, ville: null, dep: null, pays };
}

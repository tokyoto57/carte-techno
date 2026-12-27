// Outils communs du robot : téléchargement poli, robots.txt, JSON-LD, dates, distances, villes.
import { readFileSync } from 'node:fs';
import { cle } from '../lib/styles.js';

const DEPOT = process.env.GITHUB_REPOSITORY || 'tokyoto57/carte-techno';
export const AGENT = 'carte-techno';
export const UA = `${AGENT}/1.0 (+https://github.com/${DEPOT}; appli perso non commerciale)`;

export const dors = ms => new Promise(r => setTimeout(r, ms));

// Le site a dit non (connexion, blocage, captcha) : on n'insiste pas et on ne contourne pas.
export class Refus extends Error {}

const dernierAppel = new Map();
export async function telecharge(url, { type = 'json', pause = 1000, essais = 3, entetes = {} } = {}) {
  const hote = new URL(url).host;   // on ne cite jamais l'adresse complète : elle peut contenir une clé
  for (let n = 1; ; n++) {
    const attente = (dernierAppel.get(hote) || 0) + pause - Date.now();
    if (attente > 0) await dors(attente);
    dernierAppel.set(hote, Date.now());
    let rep;
    try {
      rep = await fetch(url, {
        headers: { 'user-agent': UA, accept: type === 'json' ? 'application/json' : '*/*', 'accept-language': 'fr', ...entetes },
        signal: AbortSignal.timeout(30000),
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
    return type === 'json' ? rep.json() : rep.text();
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
  const { origin, host, pathname, search } = new URL(url);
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
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', agrave: 'à', ccedil: 'ç', rsquo: '’', ndash: '–', mdash: '—', hellip: '…' };
export const propre = s => {
  const t = String(s ?? '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITES[n.toLowerCase()] ?? m)
    .normalize('NFKC').replace(/\s+/g, ' ').trim();
  return t || null;
};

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
  for (const p of [...x.searchParams.keys()]) if (/^(utm_|fbclid|gclid|igsh|irclickid|ref$|affiliate|af_|avpt)/i.test(p)) x.searchParams.delete(p);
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
  if (hote.endsWith('harderstylemap.com')) return null;
  return chemin.length > 1 ? (hote + chemin).toLowerCase() : null;
}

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

// La « nuit » d'une soirée : 23 h 59 le 15 et 0 h 30 le 16 tombent le même soir.
export const nuit = e => e.debut.length === 10 ? e.debut : heureParis(instant(e.debut) - 8 * 36e5).slice(0, 10);

// ---------- Lieux ----------
export function distanceKm(a, b) {
  const r = Math.PI / 180, dx = (b.lat - a.lat) * r, dy = (b.lon - a.lon) * r;
  const s = Math.sin(dx / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dy / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}

// Position valable en France (métropole, Corse, outre-mer) ; 0,0 = position absente
const ZONES = [[41.2, 51.3, -5.6, 9.8], [15.7, 16.6, -61.9, -60.9], [14.3, 14.95, -61.3, -60.7], [2, 6, -54.7, -51.5], [-21.5, -20.7, 55.1, 55.9], [-13.1, -12.5, 44.9, 45.4]];
export const enFrance = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && ZONES.some(([a, b, c, d]) => lat >= a && lat <= b && lon >= c && lon <= d);

const villes = JSON.parse(readFileSync(new URL('../data/villes.json', import.meta.url)));
export const VILLES = villes.map(([nom, dep, lat, lon, hab]) => ({ nom, dep, lat, lon, hab, cle: cle(nom).replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte') }));
const parCle = new Map();
for (const v of VILLES) if (!parCle.has(v.cle)) parCle.set(v.cle, v);

const demandees = new Map();
// Centre d'une commune. Petites communes : API officielle geo.api.gouv.fr (gratuite, sans clé).
export async function centreVille(nom, dep) {
  const c = cle(nom).replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte').replace(/ (cedex|\d+).*$/, '');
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

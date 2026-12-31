// Lire une date écrite en toutes lettres sur la page d'une soirée, en français, allemand, anglais ou néerlandais.
// Prudence : sans année, le jour de la semaine doit être écrit et tomber juste ; un jour de semaine faux fait tout rejeter.
import { cle } from '../lib/styles.js';

const MOIS = [['janvier', 'january', 'januar', 'januari', 'jan', 'janv'], ['fevrier', 'february', 'februar', 'februari', 'fev', 'fevr', 'feb'], ['mars', 'march', 'marz', 'maerz', 'maart', 'mar', 'mrt'], ['avril', 'april', 'avr', 'apr'],
  ['mai', 'may', 'mei'], ['juin', 'june', 'juni', 'jun'], ['juillet', 'july', 'juli', 'juil', 'jul'], ['aout', 'august', 'augustus', 'aug'], ['septembre', 'september', 'sept', 'sep'],
  ['octobre', 'october', 'oktober', 'oct', 'okt'], ['novembre', 'november', 'nov'], ['decembre', 'december', 'dezember', 'dec', 'dez']];
const JOURS = [['dimanche', 'sunday', 'sonntag', 'zondag', 'dim', 'sun', 'so', 'zo'], ['lundi', 'monday', 'montag', 'maandag', 'lun', 'mon', 'mo', 'ma'], ['mardi', 'tuesday', 'dienstag', 'dinsdag', 'mar', 'tue', 'tues', 'di'], ['mercredi', 'wednesday', 'mittwoch', 'woensdag', 'mer', 'wed', 'mi', 'wo'],
  ['jeudi', 'thursday', 'donnerstag', 'donderdag', 'jeu', 'thu', 'thur', 'thurs', 'do'], ['vendredi', 'friday', 'freitag', 'vrijdag', 'ven', 'fri', 'fr', 'vr'], ['samedi', 'saturday', 'samstag', 'sonnabend', 'zaterdag', 'sam', 'sat', 'sa', 'za']];
const mois = new Map(MOIS.flatMap((l, i) => l.map(m => [m, i + 1]))), jours = new Map(JOURS.flatMap((l, i) => l.map(j => [j, i])));
const M = [...mois.keys()].sort((a, b) => b.length - a.length).join('|'), J = [...jours.keys()].sort((a, b) => b.length - a.length).join('|');
const FORMES = [
  [/\b(20\d\d)-(\d\d)-(\d\d)\b/, m => [m[1], m[2], m[3]]],
  [new RegExp(`(?:\\b(${J})\\b[ .,|/–-]*)?\\b(\\d{1,2})[./-](\\d{1,2})[./-](20\\d\\d|\\d\\d)\\b(?![:.]\\d)`), m => [m[4], m[3], m[2], m[1]]],
  [new RegExp(`(?:\\b(${J})\\b[ .,|/–-]*)?(?:\\b(?:den|der|le|on|op)\\b )?\\b(\\d{1,2})(?:er|st|nd|rd|th|e)?[ .,/–-]*\\b(${M})\\b(?:[ .,/–'’-]*(20\\d\\d)\\b)?`), m => [m[4], mois.get(m[3]), m[2], m[1]]],
  [new RegExp(`(?:\\b(${J})\\b[ .,|/–-]*)?\\b(${M})\\b[ .]*(\\d{1,2})(?:st|nd|rd|th)?\\b(?!:)(?:[ .,/–-]*(20\\d\\d)\\b)?`), m => [m[4], mois.get(m[2]), m[3], m[1]]],
  [new RegExp(`\\b(${J})\\b[ .,|/–-]*(\\d{1,2})[./](\\d{1,2})\\b\\.?(?![./]?\\d)`), m => [null, m[3], m[2], m[1]]],
];
const minuscule = t => String(t || '').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/\s+/g, ' ');
const deux = n => String(n).padStart(2, '0');

// → { jour: « 2027-01-16 », fin de l'endroit où elle est écrite } ou null
export function dateEcrite(texte, maintenant = new Date()) {
  const t = minuscule(texte), trouvees = [];
  for (const [r, lis] of FORMES) {
    const m = t.match(r);
    if (!m) continue;
    let [a, mo, j, js] = lis(m); mo = +mo; j = +j;
    if (!(mo >= 1 && mo <= 12 && j >= 1 && j <= 31)) continue;
    const semaine = js == null ? null : jours.get(js), va = an => { const d = new Date(Date.UTC(an, mo - 1, j)); return d.getUTCMonth() === mo - 1 && (semaine == null || d.getUTCDay() === semaine) ? d : null; };
    let d = null;
    if (a) d = va(String(a).length === 2 ? 2000 + +a : +a);
    else if (semaine != null) d = [maintenant.getUTCFullYear(), maintenant.getUTCFullYear() + 1].map(va).find(x => x && +x > +maintenant - 2 * 864e5) || null;
    trouvees.push({ ou: m.index, apres: m.index + m[0].length, d });
  }
  const p = trouvees.sort((x, y) => x.ou - y.ou || y.apres - x.apres)[0];   // la première date écrite, et sa forme la plus complète
  if (!p?.d || +p.d < +maintenant - 2 * 864e5 || +p.d > +maintenant + 450 * 864e5) return null;
  return { jour: `${p.d.getUTCFullYear()}-${deux(p.d.getUTCMonth() + 1)}-${deux(p.d.getUTCDate())}`, ou: p.ou, apres: p.apres, t };
}

// Tous les jours écrits dans un texte, « 01-16 », avec ou sans année : de quoi voir si un morceau de page parle d'une autre soirée.
const TOUS = [
  [/\b20\d\d-(\d\d)-(\d\d)(?!\d)/g, m => [m[1], m[2]]],
  [/(?<![\d.,:/-])(\d{1,2})([./-])(\d{1,2})\2(?:20)?\d\d(?!\d)/g, m => [m[3], m[1]]],
  [/(?<![\d.,:/-])(?!24\/7)(\d{1,2})(?:\/|\s?\.\s?)(\d{1,2})(?![\d:/]|[.,-]\d|\s?(?:€|eur\b|chf\b|uhr\b|h\b))/g, m => [m[2], m[1]]],
  [new RegExp(`(?<![\\d:.])(\\d{1,2})(?:er|st|nd|rd|th|e)?[ .,/–-]*\\b(${M})\\b`, 'g'), m => [mois.get(m[2]), m[1]]],
  [new RegExp(`\\b(${M})\\b[ .]*(\\d{1,2})(?:st|nd|rd|th)?\\b(?![:.h]\\d|[ .]*(?:€|uhr\\b|h\\b|(?:${M})\\b))`, 'g'), m => [mois.get(m[1]), m[2]]],
];
export function joursEcrits(texte) {
  const t = minuscule(texte), l = new Set();
  for (const [r, lis] of TOUS) for (const m of t.matchAll(r)) { const [mo, j] = lis(m); if (+mo >= 1 && +mo <= 12 && +j >= 1 && +j <= 31) l.add(`${deux(+mo)}-${deux(+j)}`); }
  return l;
}

// « 23:00 – 06:00 », « 23 Uhr », « 23h30 », « Doors 11 PM », « von 22 bis 6 Uhr » : l'heure écrite juste après la date.
// « 13.03 » tout seul est une date, « 23.00 Uhr » une heure : avec un point, il faut « Uhr » derrière, ou au bout de « 22.00 – 05.00 Uhr ».
const H = '(?<![\\d.,/:-])(\\d{1,2})(?:(:|\\.|\\s?h\\s?)(\\d{2}))?(?![./:]?\\d)\\s?(uhr|h\\b|heures?|am\\b|pm\\b|u\\b)?', H2 = H.replace('(?<![\\d.,/:-])', '');
export function heuresEcrites(suite) {
  const lis = (m, sur) => { let h = +m[1]; if (m[4] === 'pm' && h < 12) h += 12; if (m[4] === 'am' && h === 12) h = 0; return h < 24 && +(m[3] || 0) < 60 && (m[4] || m[3] && (m[2] !== '.' || sur)) ? `${deux(h)}:${m[3] || '00'}` : null; };
  for (const m of suite.matchAll(new RegExp(H, 'g'))) {
    const s = suite.slice(m.index + m[0].length).match(new RegExp(`^\\s?(?:uhr )?(?:-|–|—|bis|to|a|tot|until|jusqu'a)\\s?${H2}`)), debut = lis(m, s?.[4]);
    if (!debut) continue;
    return { debut, fin: s && lis(s, m[4]) || null };
  }
  return { debut: null, fin: null };
}

// L'heure écrite plus loin, mais avec son étiquette : « Beginn: 22:00 Uhr Ende: 03:00 Uhr », « Doors: 23:00h ».
export function heuresNommees(texte) {
  const t = minuscule(texte), lis = mots => { const m = t.match(new RegExp(`\\b(?:${mots})\\s*:?\\s*(\\d{1,2})[:.h](\\d{2})(?!\\d|[./]\\d)`)); return m && +m[1] < 24 && +m[2] < 60 ? `${deux(m[1])}:${m[2]}` : null; };
  const debut = lis('beginn|start|aanvang|debut|showtime') || lis('einlass|doors?(?: open)?|deuren(?: open)?|ouverture(?: des portes)?|portes');
  return { debut, fin: debut && lis('ende|einde|fin|end') || null };
}
// « 23:00 — 05:00 … samedi 9 janvier » : une plage complète écrite juste avant la date.
const plageAvant = t => { const m = [...t.slice(-90).matchAll(/(?<![\d.:])(\d{1,2}):(\d{2})\s?[–—-]\s?(\d{1,2}):(\d{2})(?![\d:])/g)].at(-1); return m && +m[1] < 24 && +m[3] < 24 ? { debut: `${deux(m[1])}:${m[2]}`, fin: `${deux(m[3])}:${m[4]}` } : { debut: null, fin: null }; };

// Page d'une soirée sans données structurées : son grand titre, et la date écrite tout près.
export function ficheEcrite(html, texteHtml, maintenant = new Date()) {
  const corps = String(html).replace(/<(script|style|noscript|svg|nav|header|footer)\b[\s\S]*?<\/\1>/gi, ' '), h1 = corps.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i), og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i);
  const titre = texteHtml(og?.[1]) || texteHtml(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || null, nom = texteHtml(h1?.[1]) || titre?.split(/\s[|–—]\s/)[0];
  if (!nom || nom.length < 3 || nom.length > 140) return null;
  const ou = h1 ? h1.index : 0, avant = h1 ? texteHtml(corps.slice(Math.max(0, ou - 2500), ou)).slice(-160) : '', apres = texteHtml(corps.slice(h1 ? ou + h1[0].length : 0)).slice(0, 900);
  // La date est dans le grand titre, juste après, ou juste avant. Si le titre de la page en donne une, c'est elle la bonne : le reste peut être une liste d'autres soirées.
  const sure = titre && dateEcrite(titre, maintenant);
  for (const [morceau, suite] of [[nom, apres], [apres.slice(0, 420), ''], [avant, apres], [titre, '']]) {
    const d = morceau && dateEcrite(morceau, maintenant);
    if (!d || sure && d.jour !== sure.jour) continue;
    const { debut, fin } = [heuresEcrites(`${d.t.slice(d.apres)} ${minuscule(suite)}`.slice(0, 160)), plageAvant(d.t.slice(0, d.ou)), heuresNommees(apres)].find(h => h.debut) || {}, lendemain = fin && (!debut || fin <= debut), plus = (j, n) => new Date(Date.parse(j) + n * 864e5).toISOString().slice(0, 10);
    // « Vendredi 8 janvier, 00:30 » ou « 31 décembre, 00:30 » : la nuit qui suit, donc déjà le lendemain.
    const jour = debut && debut < '05:00' && (d.jour.endsWith('12-31') || new Date(d.jour).getUTCDay() === 5 && !d.jour.endsWith('01-01')) ? plus(d.jour, 1) : d.jour;
    return { nom, titre, debut: debut ? `${jour}T${debut}` : jour, fin: debut && fin ? `${lendemain ? plus(jour, 1) : jour}T${fin}` : null, texte: apres.slice(0, 500) };
  }
  return null;
}
// Les noms lus sur les fiches d'un même site : on retire ce qui revient partout (« - Live from Mia Mao », « → GLAZART ») ;
// si le grand titre est le même sur toutes (« Programma ») ou n'est qu'une date (« Fr 08/01 »), c'est le titre de la page qui sert.
const morceaux = t => String(t || '').replace(/&amp\b;?/g, '&').split(/\s+(?:[|–—·•→»-]|\/\/)\s+/).map(x => x.trim()).filter(Boolean);
const OUTILS = new Set('den der die das am le la les the uhr ab um von bis de du at in im on op om tickets ticket kaufen'.split(' '));
const parlant = t => cle(t).split(' ').some(m => m.length > 1 && !/^\d+(st|nd|rd|th|er|h)?$/.test(m) && !mois.has(m) && !jours.has(m) && !OUTILS.has(m));
// « Do 31/12 TANZHAUS SILWESTER … Ab 22 Uhr » : quand ni le grand titre ni celui de la page ne disent rien, le nom est écrit entre la date et l'heure.
const nomDansTexte = f => { const t = String(f.texte || '').replace(/^\p{L}{0,10}\.?,?\s*\d{1,2}[./]\d{1,2}[./]?(?:20\d\d|\d\d)?\s+/u, ''), n = t.split(/\s(?:ab|um|from|vanaf|dès|einlass|beginn|start|doors)\s*:?\s*\d/i)[0].replace(/\s*\btba\b\.?/gi, '').trim(); return t !== f.texte && n.length > 2 && n.length < 100 && parlant(n) ? n : null; };
export function nettoieNoms(fiches) {
  const partout = champ => { const n = new Map(); for (const f of fiches) for (const p of new Set(morceaux(f[champ]).map(cle))) n.set(p, (n.get(p) || 0) + 1); return new Set([...n].filter(([, x]) => x >= 3 && x / fiches.length > 0.4).map(([p]) => p)); };
  const noms = partout('nom'), titres = partout('titre'), garde = (t, banals) => morceaux(t).filter(p => !banals.has(cle(p)) && parlant(p)).join(' – ');
  // « APPETIZER // 22 UHR // Melodic-Techno, House » : le nom d'abord, le reste va dans le texte, où le style est cherché.
  const court = n => n.split(/\s\/\/\s/)[0].trim();
  return fiches.filter(f => !/^(tickets?|program|programm|programme|programma|programmation|agenda|kalender|calendar|events?)\b/i.test(f.nom) || garde(f.titre, titres)).map(({ titre, ...f }) => {
    const utile = /^(program|programm|programme|programma|programmation|agenda)\b/i.test(f.nom) ? garde(titre, titres) : garde(court(f.nom), noms) || garde(titre, titres) || nomDansTexte(f);
    return { ...f, nom: utile, texte: `${f.nom.includes(' // ') ? f.nom + ' ' : ''}${f.texte || ''}`.slice(0, 600) };
  }).filter(f => f.nom && !/^(tickets?|program|programm|programme|programma|programmation|agenda)\b/i.test(f.nom));
}
export const nomDuJour = d => JOURS[new Date(d + 'T12:00Z').getUTCDay()][0];

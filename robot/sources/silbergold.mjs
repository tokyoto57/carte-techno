// Silbergold (Francfort) : tout le programme du mois tient sur la page d'accueil du club, avec le style, les artistes et le prix. robots.txt ouvert.
// « Fr — 08.01. — 23:59 PHANTOM FREQUENCIES », puis « Techno Groove: Siinisteerrr, Tazman & POIZN » et « 12 Euro — Studierende 7 Euro ».
import { telecharge, texteHtml, verifieRobots } from '../outils.mjs';
import { classe } from '../../lib/styles.js';
import { dateEcrite } from '../date-ecrite.mjs';

const SITE = 'https://silbergold-club.de/';

export default {
  id: 'silbergold', nom: 'Silbergold (Francfort)', site: SITE, acces: 'programme public du club',
  async lis() { await verifieRobots(SITE); return telecharge(SITE, { type: 'texte' }); },
  traduis: html => html.split(/<h3\b[^>]*>/i).slice(1).map(b => traduis(texteHtml(b.split(/<\/h3>/i)[0]), texteHtml(b.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]))).filter(Boolean),
};

const AILLEURS = /\b(hip ?hop|rap|r ?n ?b|indie|rock|pop|metal|punk|reggae|dancehall|latin|schlager)\b/i;
// « Techno Groove », « Hardtrance Bounce », « Jungle Drum & Bass », « Techno Dark Disko »
export const styles = t => {
  const l = [];
  let reste = t.replace(/drum\s*(?:&|and|n)\s*bass/i, () => { l.push('Drum & bass'); return ' '; }).replace(/dark dis[ck]o/i, () => { l.push('Dark disco'); return ' '; });
  if (/techno/i.test(reste)) reste = reste.replace(/\bgroove\b/i, () => { l.push('Groove techno'); return ' '; });
  return classe([...reste.split(/[\s,/]+/).filter(m => m.length > 2), ...l]);
};

export function traduis(titre, texte, maintenant = new Date()) {
  const m = titre.match(/^(\p{L}{2})\s*[—–-]\s*(\d{1,2}\.\d{1,2}\.)\s*[—–-]\s*(\d{1,2}:\d\d)\s+(.+)$/u), jour = m && dateEcrite(`${m[1]} ${m[2]}`, maintenant)?.jour;
  if (!jour || !texte) return null;
  // Au Nouvel An : « Achtung, Einlass ab 0:30 (am 01.01.) », donc le lendemain.
  const tard = texte.match(/Einlass ab (\d{1,2}):(\d\d) \(am (\d\d)\.(\d\d)\.\)/), corps = texte.replace(/^Achtung,.*?\)\s*/, ''), g = corps.match(/^([^:]{3,60}):\s+(.+)$/), lendemain = new Date(Date.parse(jour) + 864e5).toISOString().slice(0, 10);
  if (!g || AILLEURS.test(g[1])) return null;
  const prix = g[2].match(/(\d+)(?:,(\d\d))? Euro(?:\s*[—–-]\s*Studierende (\d+) Euro)?/), sansPrevente = /kein Vorverkauf/i.test(texte);
  const noms = g[2].replace(/\s*\d+(?:,\d\d)? Euro.*$/, '').replace(/\s*\([^)]*\)/g, '').split(/\s*,\s*|\s+&\s+|\s+b2b\s+/i).map(n => n.trim()).filter(n => n && n.length < 60 && !/^tba$/i.test(n));
  return {
    nom: m[4], debut: tard && lendemain.endsWith(`${tard[4]}-${tard[3]}`) ? `${lendemain}T${tard[1].padStart(2, '0')}:${tard[2]}` : `${jour}T${m[3].padStart(5, '0')}`, fin: null,
    lieu: 'Silbergold', adresse: 'Heiligkreuzgasse 22, 60313 Frankfurt am Main', ville: 'Francfort', dep: null, pays: 'DE', lat: null, lon: null, precision: 'ville', ...styles(g[1]), lineup: noms, orga: [],
    prix: prix ? `${prix[1]}${prix[2] && prix[2] !== '00' ? ',' + prix[2] : ''} €${prix[3] ? ` (étudiants ${prix[3]} €)` : ''}${sansPrevente ? ', sur place' : ''}` : null, billetterie: null, site: SITE, statut: /\b(abgesagt|fällt aus)\b/i.test(`${titre} ${texte}`) ? 'annule' : null,
    source: { nom: 'silbergold-club.de', url: SITE },
  };
}

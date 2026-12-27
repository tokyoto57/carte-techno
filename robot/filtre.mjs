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
const PARLE = /\b(techno|tekno|psytrance|trance|rave|electro|electronique|electronica|house|edm|drum bass)\b/;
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
    || (etiquettes && !ailleurs && (styles.length || /\belectroni(que|c)\b/.test(cle(titre))));
  if (!garde) return null;
  if (/\b(metal|punk|metalcore|emo)\b/.test(tout) && styles.every(s => ['hardcore', 'trance'].includes(s))) return null;
  const { autres } = etiquettes?.length ? classe(etiquettes) : { autres: styles.length ? [] : ['electro'] };
  return { styles: styles.length ? [...styles, ...(autres.length ? ['autre'] : [])] : ['autre'], autres: styles.length || autres.length ? autres : ['electro'] };
}

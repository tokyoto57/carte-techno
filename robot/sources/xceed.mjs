// Xceed : la billetterie de beaucoup de clubs (Francfort, Mayence, Darmstadt, Hambourg…), avec une API ouverte et sans clé,
// faite pour montrer ses soirées sur d'autres sites : « Open Event API », https://docs.xceed.me. Elle demande un usage raisonnable :
// une seule lecture par jour, deux secondes entre deux demandes. Ses pages, elles, ne se reprennent pas sans accord (article 11 de ses conditions) :
// le robot ne les ouvre pas, et on ne garde ni texte ni image, seulement nom, dates, salle, line-up et style, avec le lien vers la soirée.
import { readFileSync } from 'node:fs';
import { billetterie, centreVille, codePays, dansPays, distanceKm, heureParis, propre, telecharge } from '../outils.mjs';
import { cle, classe, stylesDansTexte } from '../../lib/styles.js';
import { electro } from '../filtre.mjs';
import { nomme, PAS_UNE_SOIREE, titre } from './boites.mjs';
import { lisAdresse } from './oazis.mjs';
import { court } from './stagedates.mjs';

const API = 'https://events.xceed.me/v1/events', HEURE = 36e5;
export const REGLE = { pause: 2000, parDemande: 100, demandes: 60, entrePassages: 20 * HEURE };

export default {
  id: 'xceed', nom: 'Xceed', site: 'https://xceed.me', acces: 'API ouverte', videOk: true, pages: true,
  luLe: pages => pages.passage?.le,
  async lis(cache = {}) {
    if (cache.passage && Date.now() - cache.passage.le < REGLE.entrePassages) return cache;
    return passe();
  },
  traduis: async pages => (await Promise.all(Object.values(pages).filter(x => x.id).map(x => traduis(x, new Date(pages.passage.le).toISOString())))).filter(Boolean),
};

export async function passe({ pause, parDemande, demandes } = REGLE) {
  const le = Date.now(), pages = {}, depuis = Math.floor((le - 12 * HEURE) / 1000);
  let lues = 0, n = 0;
  while (n < demandes) {
    const { data } = await telecharge(`${API}?startTime=${depuis}&limit=${parDemande}&offset=${lues}`, { pause });
    n++;
    if (!Array.isArray(data)) throw new Error('l’API d’Xceed a changé de format');
    if (!data.length) break;
    lues += data.length;
    for (const e of data) { const x = garde(e); if (x) pages[x.id] = x; }
  }
  pages.passage = { le, demandes: n, lues };
  console.log(`· xceed : ${lues} soirées à venir en ${n} demandes, dont ${Object.keys(pages).length - 1} dans les 6 pays`);
  return pages;
}

// Ce qu'on garde d'une soirée : les faits, rien d'autre.
export function garde(e) {
  const v = e.venue || {}, pays = codePays(v.city?.country?.isoCode), noms = l => [...new Set((l || []).map(x => propre(x.name)).filter(Boolean))];
  if (!pays || !e.legacyId || !e.startingTime || !propre(e.name)) return null;
  const artistes = (e.lineup || []).filter(a => !a.isGeneric);
  return Object.fromEntries(Object.entries({
    id: e.legacyId, nom: propre(e.name), slug: e.slug, debut: e.startingTime, fin: e.settings?.hideEndingTime ? null : e.endingTime,
    lieu: e.venueIsSecret ? null : propre(v.name), adresse: e.venueIsSecret ? null : propre(v.address), ville: propre(v.city.name), chemin: v.city.slug, pays,
    geo: e.venueIsSecret || !v.coordinates ? null : [v.coordinates.latitude, v.coordinates.longitude],
    vente: e.externalSalesUrl, lineup: noms(artistes), genres: noms(e.musicGenres), jouent: noms(artistes.flatMap(a => a.musicGenres || [])),
  }).filter(([, x]) => x != null && x !== '' && !(Array.isArray(x) && !x.length)));
}

// ---------- Est-ce une soirée pour nous, et de quel style ? ----------
// Xceed vend aussi du rap, du reggaeton et des dîners : il faut un style de la liste, donné par l'orga, écrit dans le nom, ou celui de la boîte.
const AUTRE_MONDE = /\b(hip hop|rap|r b|afrobeats?|amapiano|pop|hits|latin|reggaeton|salsa|bachata|dancehall|trap|rock|metal|punk|folk|jazz|blues|soul|funk|classical|70s|80s|90s|80 s)\b/;
const PAS_ICI = /\b(dinner|diner|brunch|quiz|teens?|spa|table reservations?|full pass|\d{4} pass|showcase)\b/;
let clubs = null;
export function style(x, nom) {
  const genres = (x.genres || []).map(g => /^drum and bass$/i.test(g) ? 'Drum & bass' : g), { styles, autres } = classe(genres), connus = styles.filter(s => s !== 'autre'), dits = stylesDansTexte(nom);
  const ailleurs = genres.filter(g => AUTRE_MONDE.test(cle(g))).length;
  if (dits.length && ailleurs <= 1) return { styles: [...new Set([...connus, ...dits])], autres: [] };
  // « Melodic House & Techno » à côté d'« Afro House » : c'est de la house.
  if (connus.length && !ailleurs && !(String(connus) === 'melodic' && genres.some(g => /afro/i.test(g))) || connus.length > ailleurs && ailleurs) return { styles, autres };
  if (ailleurs || AUTRE_MONDE.test(cle(nom))) return null;
  clubs ??= JSON.parse(readFileSync(new URL('../../data/annuaire.json', import.meta.url))).filter(b => b.genre === 'club');
  const chez = clubs.find(b => nomme(x, b) && (codePays(b.pays) || 'FR') === x.pays && villes(b.ville).some(v => villes(x.ville, lisAdresse(x.adresse).ville).includes(v)));
  if (chez) return genres.length ? { styles: ['autre'], autres: genres } : { ...classe(chez.styles), deduit: 'le club' };
  if (genres.length) return null;
  const artistes = electro([nom, ...(x.lineup || [])].join(' + '), (x.jouent || []).filter(g => !/minimal|tech house|microhouse/.test(g)).join(', '));
  return artistes?.styles.some(s => s !== 'autre') ? { ...artistes, deduit: 'les artistes' } : null;
}
const villes = (...l) => l.filter(Boolean).map(cle);

export async function traduis(x, vu) {
  const [lat, lon] = x.geo || [], ici = dansPays(lat, lon, x.pays), complet = /\s*[|·•–—-]\s*(?:sold ?out|ausverkauft|complet)\s*$/i;
  if (!x.lieu && !ici) return null;   // ni salle ni position : on ne sait pas où c'est
  const nom = titre(court(x.nom.replace(complet, ''), { lieu: x.lieu, ville: x.ville }), { nom: x.lieu || '?' }), dit = ` ${cle(nom)} `.replace(` ${cle(x.lieu)} `, ' ');   // « Comedy Hall » est une salle, pas un spectacle
  const s = PAS_UNE_SOIREE.test(dit) || PAS_ICI.test(dit) ? null : style(x, nom);
  if (!s) return null;
  // La ville de l'adresse d'abord : Xceed range Offenbach avec Francfort. Une commune inconnue ne compte que si la salle est loin de la ville annoncée.
  const a = lisAdresse(x.adresse), sienne = a.ville && await centreVille(a.ville, null, x.pays), dite = await centreVille(x.ville, null, x.pays);
  const v = sienne || dite, ville = !sienne && a.ville && ici && dite && distanceKm(dite, { lat, lon }) > 25 ? a.ville : v?.nom || x.ville, page = `https://xceed.me/fr/${x.chemin}/event/${x.slug}/${x.id}`;
  return {
    nom, debut: heureParis(x.debut * 1000), fin: x.fin > x.debut ? heureParis(x.fin * 1000) : null, lieu: x.lieu || null, adresse: a.adresse && (a.ville ? a.adresse : `${a.adresse}${/\d{4,5}$/.test(a.adresse) ? ' ' : ', '}${ville}`), ville, dep: v?.dep || null, pays: x.pays,
    lat: ici ? lat : null, lon: ici ? lon : null, precision: ici && x.lieu ? 'exact' : 'ville', ...s, lineup: (x.lineup || []).map(n => n.replace(/^[^\p{L}\p{N}$!.]+/u, '').trim()).filter(n => n && n.length < 60), orga: [], prix: null,
    billetterie: billetterie(x.vente) || page, statut: complet.test(x.nom) ? 'complet' : null, vu, source: { nom: 'Xceed', url: page },
  };
}

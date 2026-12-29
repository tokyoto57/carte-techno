// Xceed : la billetterie de beaucoup de clubs (Francfort, Mayence, Darmstadt, Hambourg…), avec une API ouverte et sans clé,
// faite pour montrer ses soirées sur d'autres sites : « Open Event API », https://docs.xceed.me. Elle demande un usage raisonnable :
// une seule lecture par jour, deux secondes entre deux demandes. Ses pages, elles, ne se reprennent pas sans accord (article 11 de ses conditions) :
// le robot ne les ouvre pas, et on ne garde ni texte ni image, seulement nom, dates, salle, line-up et style, avec le lien vers la soirée.
import { codePays, propre, telecharge } from '../outils.mjs';

const API = 'https://events.xceed.me/v1/events', HEURE = 36e5;
export const REGLE = { pause: 2000, parDemande: 100, demandes: 60, entrePassages: 20 * HEURE };

export default {
  id: 'xceed', nom: 'Xceed', site: 'https://xceed.me', acces: 'API ouverte', videOk: true, pages: true,
  luLe: pages => pages.passage?.le,
  async lis(cache = {}) {
    if (cache.passage && Date.now() - cache.passage.le < REGLE.entrePassages) return cache;
    return passe();
  },
  traduis: () => [],   // première lecture : on regarde ce que l'API donne avant de montrer quoi que ce soit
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

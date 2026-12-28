// Ticketmaster : API officielle Discovery (clé gratuite, 5 000 appels par jour). Source en option.
// Clé à créer sur https://developer.ticketmaster.com puis à ranger dans les secrets GitHub : TICKETMASTER_KEY
import { telecharge, propre, billetterie, heureParis, dansPays, codePays, PAYS } from '../outils.mjs';
import { classe, stylesDansTexte, INFOS } from '../../lib/styles.js';
import { argent } from './raveparty.mjs';

const ELECTRO = 'KnvZfZ7vAvF';   // genre « Dance/Electronic »

export default {
  id: 'ticketmaster', nom: 'Ticketmaster', site: 'https://www.ticketmaster.fr', acces: 'API officielle', cles: ['TICKETMASTER_KEY'],
  async lis() {
    const tout = [];
    for (const pays of Object.keys(PAYS)) for (let page = 0, pages = 1; page < pages && page < 5; page++) {
      const q = new URLSearchParams({ apikey: process.env.TICKETMASTER_KEY, countryCode: pays, genreId: ELECTRO, locale: '*', sort: 'date,asc', size: '199', page: String(page) });
      const r = await telecharge(`https://app.ticketmaster.com/discovery/v2/events.json?${q}`);
      pages = r.page?.totalPages || 1;
      tout.push(...(r._embedded?.events || []));
    }
    return tout;
  },
  traduis: liste => liste.map(traduis).filter(Boolean),
};

export function traduis(e) {
  const s = e.dates?.start || {}, v = e._embedded?.venues?.[0] || {};
  if (!s.localDate || s.dateTBA || s.dateTBD) return null;           // pas de date annoncée
  const heure = s.localTime && !s.noSpecificTime && !s.timeTBA ? `T${s.localTime.slice(0, 5)}` : '';
  const sousGenres = (e.classifications || []).map(c => c.subGenre?.name).filter(n => n && !/undefined|other/i.test(n));
  const { styles, autres } = classe([...sousGenres, ...stylesDansTexte(e.name).map(id => INFOS[id].nom)]);
  const lat = Number(v.location?.latitude), lon = Number(v.location?.longitude), pays = codePays(v.country?.countryCode) || 'FR', place = dansPays(lat, lon, pays);
  const p = (e.priceRanges || []).find(x => x.min > 0);
  return {
    nom: propre(e.name), debut: s.localDate + heure, fin: e.dates.end?.dateTime && !e.dates.end.approximate ? heureParis(e.dates.end.dateTime) : null,
    lieu: propre(v.name), adresse: propre(v.address?.line1), ville: propre(v.city?.name), dep: pays === 'FR' ? (v.postalCode || '').slice(0, 2) || null : null, pays,
    lat: place ? lat : null, lon: place ? lon : null, precision: v.name ? 'exact' : 'ville',
    styles, autres, lineup: (e._embedded?.attractions || []).map(a => propre(a.name)).filter(Boolean),
    prix: p ? `À partir de ${argent(p.min, p.currency)}` : null, billetterie: billetterie(e.url),
    statut: { cancelled: 'annule', canceled: 'annule', postponed: 'reporte', rescheduled: 'reporte' }[e.dates.status?.code] || null,
    source: { nom: 'Ticketmaster', url: billetterie(e.url) },
  };
}

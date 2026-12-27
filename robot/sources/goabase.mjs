// Goabase : API officielle sans clé, dédiée à la psytrance. Seule condition : garder le lien vers goabase.net.
// Doc : https://www.goabase.net/api/party/
import { telecharge, propre, billetterie, heureParis, enFrance } from '../outils.mjs';
import { classe } from '../../lib/styles.js';
import { argent } from './raveparty.mjs';

const API = 'https://www.goabase.net/api/party';

export default {
  id: 'goabase', nom: 'Goabase', site: 'https://www.goabase.net', acces: 'API officielle',
  async lis() {
    const { partylist } = await telecharge(`${API}/json/?country=FR`);
    const tout = [];
    for (const p of partylist || []) tout.push({ ...p, detail: await telecharge(`${API}/jsonld/${p.id}`).catch(() => null) });
    return tout;
  },
  traduis: liste => liste.map(traduis),
};

export function traduis(p) {
  const d = p.detail || {}, offre = [d.offers].flat()[0] || {}, nom = propre(d.location?.name), ville = propre(p.nameTown);
  const adresse = /\b\d{5}\b/.test(nom || '') ? nom : null, lieu = adresse ? null : nom;
  const place = enFrance(+p.geoLat, +p.geoLon);
  const mots = [d.keywords || []].flat().flatMap(k => String(k).split(','));
  const { styles, autres } = classe(['psytrance', ...mots]);          // le site ne référence que ce style
  return {
    nom: propre(p.nameParty), debut: heureParis(p.dateStart), fin: p.dateEnd ? heureParis(p.dateEnd) : null,
    lieu: lieu && lieu !== 'Party Place' && lieu !== ville ? lieu : null, adresse, ville, dep: null,
    lat: place ? +p.geoLat : null, lon: place ? +p.geoLon : null, precision: place ? 'exact' : 'ville',
    styles, autres, orga: [propre(p.nameOrganizer)].filter(Boolean),
    prix: offre.price > 0 ? `À partir de ${argent(offre.price, offre.priceCurrency)}` : null,
    billetterie: offre.url && !/goabase\.net/.test(offre.url) ? billetterie(offre.url) : null,
    statut: /cancel/i.test(p.nameStatus) ? 'annule' : /postpon/i.test(p.nameStatus) ? 'reporte' : null,
    source: { nom: 'Goabase', url: p.urlPartyHtml },
  };
}

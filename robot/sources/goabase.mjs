// Goabase : API officielle sans clé, dédiée à la psytrance. Seule condition : garder le lien vers goabase.net.
// Doc : https://www.goabase.net/api/party/
import { telecharge, propre, billetterie, heureParis, dansPays, PAYS } from '../outils.mjs';
import { classe } from '../../lib/styles.js';
import { argent } from './raveparty.mjs';
import { entreeEcrite } from '../billets.mjs';

const API = 'https://www.goabase.net/api/party', V = 2;   // V : à changer quand la lecture change, tout est alors relu

export default {
  id: 'goabase', nom: 'Goabase', site: 'https://www.goabase.net', acces: 'API officielle', pages: true,
  // `cache` garde les fiches déjà lues : seules celles modifiées depuis sont redemandées.
  async lis(cache = {}) {
    const pages = {};
    for (const pays of Object.keys(PAYS)) {
      const { partylist } = await telecharge(`${API}/json/?country=${pays}`);
      for (const p of partylist || []) {
        const avant = cache[p.id];
        if (avant && avant.v === V && avant.modif === p.dateModified) { pages[p.id] = avant; continue; }
        const detail = await telecharge(`${API}/jsonld/${p.id}`).catch(() => null), { party } = await telecharge(`${API}/json/${p.id}`).catch(() => ({}));
        pages[p.id] = { modif: detail && party ? p.dateModified : null, v: V, fiche: traduis({ ...p, detail, texte: party }) };
      }
    }
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche),
};

export function traduis(p) {
  const d = p.detail || {}, offre = [d.offers].flat()[0] || {}, a = d.location?.address || {}, pays = PAYS[p.isoCountry] ? p.isoCountry : 'FR';
  const ville = propre(p.nameTown)?.replace(/, Universitätsstadt$/, '').replace(/^(tba|tbd|tbc|secret.*|geheim.*)$/i, '') || null, nom = propre(d.location?.name), adresseDansNom = /\b\d{4,5}\b/.test(nom || '');
  const lieu = nom && !adresseDansNom && nom !== 'Party Place' && nom !== ville ? nom : null;
  const adresse = adresseDansNom ? nom : a.streetAddress ? propre(`${a.streetAddress}, ${[a.postalCode, a.addressLocality].filter(Boolean).join(' ')}`) : null;
  const lat = +p.geoLat, lon = +p.geoLon;
  // « 52.5, 13.4 » : une position arrondie n'est que le centre de la ville
  const place = dansPays(lat, lon, pays) && (String(p.geoLat).split('.')[1] || '').length > 1;
  const mots = classe([d.keywords || []].flat().flatMap(k => String(k).split(',')));
  const { styles, autres } = mots.styles.some(s => s !== 'autre') ? mots : classe(['psytrance', ...mots.autres]);   // le site est dédié à ce style
  const e = p.texte ? entreeEcrite(p.texte.textEntryFee, p.texte.textMore, { nom: p.nameParty || '', debut: heureParis(p.dateStart) }) : {}, vente = offre.url && !/goabase\.net/.test(offre.url) ? billetterie(offre.url) : e.vente || null;
  return {
    nom: propre(p.nameParty), debut: heureParis(p.dateStart).replace(/T00:00$/, ''), fin: p.dateEnd ? heureParis(p.dateEnd).replace(/T00:00$/, '') : null,   // minuit pile = heure pas saisie
    lieu, adresse, ville, dep: null, pays, lat: place ? lat : null, lon: place ? lon : null, precision: place && (lieu || adresse) ? 'exact' : 'ville',
    styles, autres, orga: [propre(p.nameOrganizer)].filter(Boolean),
    prix: e.prix || (offre.price > 0 ? `À partir de ${argent(offre.price, offre.priceCurrency)}` : null), acces: vente ? null : e.acces || null,
    billetterie: vente,
    statut: /cancel/i.test(p.nameStatus) ? 'annule' : /postpon/i.test(p.nameStatus) ? 'reporte' : null,
    source: { nom: 'Goabase', url: p.urlPartyHtml },
  };
}

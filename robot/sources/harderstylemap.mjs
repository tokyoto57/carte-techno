// HarderstyleMap : API publique (/api/v1/public/), citée dans ses conditions d'utilisation (art. 4).
// Couvre hardstyle, hardcore, frenchcore, uptempo, tribe, hardtek, acid et mental tekno.
// /events donne le vrai lieu, /map donne le line-up, l'orga et la billetterie : on croise les deux.
import { telecharge, propre, billetterie, lienOk, heureParis, dansPays, codePays } from '../outils.mjs';
import { classe } from '../../lib/styles.js';

const SITE = 'https://harderstylemap.com', API = SITE + '/api/v1/public';
const CENTRE_PAR_DEFAUT = '2.3488,48.85341';   // position mise par le site quand il ne connaît pas le lieu exact

export default {
  id: 'harderstylemap', nom: 'HarderstyleMap', site: SITE, acces: 'API publique',
  async lis() {
    const events = [];
    for (let offset = 0, total = 1; offset < total && offset < 5000; offset += 100) {
      const r = await telecharge(`${API}/events?limit=100&offset=${offset}`);
      total = r.count;
      events.push(...r.items.filter(e => codePays(e.country)));
    }
    return { events, carte: await telecharge(`${API}/map?lang=fr`) };
  },
  traduis({ events, carte }) {
    const details = new Map(carte.features.flatMap(f => f.properties.events.map(e => [slug(e.url), e])));
    return events.map(e => traduis(e, details.get(slug(e.url)))).filter(Boolean);
  },
};

const slug = url => url.replace(/\/+$/, '').split('/').pop();

export function traduis(e, d) {
  if (!d) return null;
  const [lon, lat] = e.coordinates || [], ville = propre(e.city), lieu = propre(e.venue?.name);
  const pays = codePays(e.country) || 'FR', place = dansPays(lat, lon, pays) && String(e.coordinates) !== CENTRE_PAR_DEFAUT;
  const debut = heureParis(e.start), fin = e.end ? heureParis(e.end) : null;
  const sansHeure = debut.endsWith('T00:00');   // heure pas annoncée
  const { styles, autres } = classe(d.styles.map(s => s[0]));
  return {
    nom: propre(e.name), debut: sansHeure ? debut.slice(0, 10) : debut, fin: sansHeure && fin ? (fin.slice(0, 10) > debut.slice(0, 10) && Date.parse(e.end) - Date.parse(e.start) > 30 * 36e5 ? fin.slice(0, 10) : null) : fin,
    lieu, ville, dep: null, pays, lat: place ? lat : null, lon: place ? lon : null,
    precision: place && lieu && e.location_precision === 'exact' ? 'exact' : 'ville',
    styles, autres,
    lineup: d.artists.map(a => propre(a[0])).filter(a => a && a.length <= 40 && !/^[^(]*\)/.test(a) && !/\([^)]*$/.test(a)),
    orga: d.organizers.map(o => propre(o[0])).filter(Boolean),
    prix: null, billetterie: billetterie(/shotgun\.live\/.*(events|festivals)\//.test(d.website) ? d.website : d.tickets && SITE + d.tickets),
    insta: /instagram\.com/.test(d.instagram) ? billetterie(d.instagram) : null, siteWeb: lienOk(d.website),
    statut: /\b(annul[ée]e?|cancel+ed)\b/i.test(e.name) ? 'annule' : null,
    source: { nom: 'HarderstyleMap', url: SITE + d.url },
  };
}

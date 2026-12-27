// OpenAgenda, jeu de données ouvert (Licence Ouverte), API officielle sans clé.
// Shotgun y publie lui-même une partie de ses soirées, avec les styles et le lien de billetterie.
// Doc : https://help.opendatasoft.com/apis/ods-explore-v2/
import { telecharge, propre, billetterie, heureParis, enFrance, instant } from '../outils.mjs';
import { classe, cle } from '../../lib/styles.js';

const API = 'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records';
const CHAMPS = ['uid', 'title_fr', 'canonicalurl', 'conditions_fr', 'keywords_fr', 'firstdate_begin', 'lastdate_end', 'timings', 'status',
  'location_name', 'location_address', 'location_city', 'location_department', 'location_postalcode', 'location_coordinates', 'registration', 'originagenda_title'];
const MOTS = ['techno', 'tekno', 'hardtek', 'tribe', 'acidcore', 'mentalcore', 'hardcore', 'gabber', 'frenchcore', 'uptempo', 'hardstyle',
  'rawstyle', 'raw', 'industrial', 'schranz', 'hard bounce', 'hard groove', 'neorave', 'trance', 'psytrance', 'minimal'];
// « hardcore » ou « industrial » à côté de ces mots = concert de metal ou de punk, pas une soirée techno
const METAL = /\b(metal|punk|metalcore|deathcore|hard rock|rock|post punk|emo|screamo)\b/;

const GENRES = /\b(house|electro|edm|drum bass|dnb|jungle|dubstep|bass|breakbeat|disco|dub|ebm|ambient|garage|electronica|wave|hard dance)\b/;

export default {
  id: 'openagenda', nom: 'OpenAgenda (dont Shotgun)', site: 'https://openagenda.com', acces: 'API ouverte, Licence Ouverte',
  async lis() {
    const where = `lastdate_end>=now() and location_countrycode="FR" and (${MOTS.map(m => `search(keywords_fr,"${m}")`).join(' or ')})`;
    const tout = [];
    for (let offset = 0, total = 1; offset < total && offset < 9900; offset += 100) {
      const q = new URLSearchParams({ select: CHAMPS.join(','), where, order_by: 'firstdate_begin', limit: '100', offset: String(offset) });
      const r = await telecharge(`${API}?${q}`);
      total = r.total_count;
      tout.push(...r.results);
    }
    return tout;
  },
  traduis: lignes => lignes.map(traduis).filter(Boolean),
};

export function traduis(r) {
  // Hors Shotgun, les mots-clés mélangent styles, villes et noms de salle : on ne garde que ce qui est de la musique.
  const mc = (r.keywords_fr || []).filter(k => r.originagenda_title === 'Shotgun' || !classe([k]).autres.length || GENRES.test(cle(k)));
  const { styles, autres } = classe(mc);
  const connus = styles.filter(s => s !== 'autre');
  if (!connus.length) return null;                                   // « Craft industries », etc. : pas de la musique
  const mots = (r.keywords_fr || []).map(cle).join(' | ');
  if (METAL.test(mots) && connus.every(s => ['hardcore', 'industrial', 'minimal'].includes(s))) return null;
  const etat = typeof r.status === 'string' && r.status.startsWith('{') ? JSON.parse(r.status).id : r.status;
  if (etat === 3) return null;                                       // passé en ligne
  const seance = prochaineSeance(r);
  const ville = propre(r.location_city), nomLieu = propre(r.location_name), adresse = propre(r.location_address);
  const vague = !nomLieu || ['lieu', 'france', 'secret', 'lieu secret'].includes(cle(nomLieu)) || cle(nomLieu) === cle(ville);
  const c = r.location_coordinates || {};
  const precise = /\d+.*\p{L}+.*\d{5}/u.test(adresse || '');
  const liens = JSON.parse(r.registration || '[]').filter(x => x.type === 'link').map(x => x.value);
  return {
    nom: propre(r.title_fr), ...seance,
    lieu: vague ? null : nomLieu, adresse: precise ? adresse : null, ville, dep: (r.location_postalcode || '').slice(0, 2) || null,
    lat: enFrance(c.lat, c.lon) ? c.lat : null, lon: enFrance(c.lat, c.lon) ? c.lon : null,
    precision: precise || !vague ? 'exact' : 'ville',
    styles, autres, prix: propre(r.conditions_fr)?.replace(/(\d+)(?:[.,](\d{1,2}))? ?€/g, (_, e, c) => `${e}${c ? ',' + c.padEnd(2, '0') : ''} €`) || null, billetterie: liens.map(billetterie).find(Boolean) || null,
    statut: { 2: 'reporte', 4: 'reporte', 5: 'complet', 6: 'annule' }[etat] || null,
    source: { nom: r.originagenda_title === 'Shotgun' ? 'OpenAgenda (Shotgun)' : 'OpenAgenda', url: r.canonicalurl },
  };
}

// OpenAgenda découpe les longues soirées en tranches : on recolle celles qui se suivent (moins de 20 h d'écart).
function prochaineSeance(r) {
  const t = JSON.parse(r.timings || '[]').map(x => [Date.parse(x.begin), Date.parse(x.end)]).sort((a, b) => a[0] - b[0]);
  if (!t.length) return { debut: heureParis(r.firstdate_begin), fin: heureParis(r.lastdate_end) };
  const blocs = [];
  for (const [d, f] of t) {
    const dernier = blocs.at(-1);
    if (dernier && d - dernier[1] < 20 * 36e5) dernier[1] = Math.max(dernier[1], f);
    else blocs.push([d, f]);
  }
  const [d, f] = blocs.find(b => b[1] > Date.now()) || blocs.at(-1);
  return { debut: heureParis(d), fin: f > d ? heureParis(f) : null };
}

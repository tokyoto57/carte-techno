// OpenAgenda, jeu de données ouvert (Licence Ouverte), API officielle sans clé.
// Shotgun y publie lui-même une partie de ses soirées, avec les styles et le lien de billetterie.
// L'agenda officiel de Shotgun est lu en entier : certaines soirées techno n'y ont pas d'étiquette de style.
// Doc : https://help.opendatasoft.com/apis/ods-explore-v2/
import { telecharge, propre, billetterie, heureParis, dansPays, codePays } from '../outils.mjs';
import { classe, cle } from '../../lib/styles.js';
import { electro } from '../filtre.mjs';

export const API = 'https://public.opendatasoft.com/api/explore/v2.1/catalog/datasets/evenements-publics-openagenda/records';
const SHOTGUN = '9969608';
const CHAMPS = 'uid,title_fr,longdescription_fr,canonicalurl,conditions_fr,keywords_fr,firstdate_begin,lastdate_end,timings,status,location_name,location_address,location_city,location_department,location_postalcode,location_coordinates,location_countrycode,registration,originagenda_title';
const MOTS = ['techno', 'tekno', 'hardtek', 'tribe', 'acidcore', 'mentalcore', 'hardcore', 'gabber', 'frenchcore', 'uptempo', 'hardstyle',
  'rawstyle', 'raw', 'industrial', 'schranz', 'hard bounce', 'hard groove', 'neorave', 'trance', 'psytrance', 'minimal'];
// « hardcore » ou « industrial » à côté de ces mots = concert de metal ou de punk, pas une soirée techno
const METAL = /\b(metal|punk|metalcore|deathcore|hard rock|rock|post punk|emo|screamo)\b/;

const GENRES = /\b(house|electro|edm|drum bass|dnb|jungle|dubstep|bass|breakbeat|disco|dub|ebm|ambient|garage|electronica|wave|hard dance)\b/;

// Toutes les pages d'une recherche, événements à venir seulement.
export async function interroge(where, champs) {
  const tout = [];
  for (let offset = 0, total = 1; offset < total && offset < 9900; offset += 100) {
    const r = await telecharge(`${API}?${new URLSearchParams({ select: champs, where: `lastdate_end>=now() and ${where}`, order_by: 'uid', limit: '100', offset: String(offset) })}`);
    total = r.total_count;
    tout.push(...r.results);
  }
  return tout;
}

export default {
  id: 'openagenda', nom: 'OpenAgenda (dont Shotgun)', site: 'https://openagenda.com', acces: 'API ouverte, Licence Ouverte',
  lis: () => interroge(`location_countrycode in ("FR","LU","BE","DE","NL","CH") and (originagenda_uid="${SHOTGUN}" or ${MOTS.map(m => `search(keywords_fr,"${m}")`).join(' or ')})`, CHAMPS),
  traduis: lignes => lignes.map(traduis).filter(Boolean),
};

export function traduis(r) {
  // Hors Shotgun, les mots-clés mélangent styles, villes et noms de salle : on ne garde que ce qui est de la musique.
  const shotgun = r.originagenda_title === 'Shotgun';
  const mc = (r.keywords_fr || []).filter(k => shotgun || !classe([k]).autres.length || GENRES.test(cle(k)));
  let { styles, autres } = classe(mc);
  const connus = styles.filter(s => s !== 'autre'), mots = (r.keywords_fr || []).map(cle).join(' | ');
  if (!connus.length) {                                              // « Craft industries », etc. : pas de la musique
    const genre = shotgun && electro(r.title_fr || '', r.longdescription_fr, r.keywords_fr || []);
    if (!genre) return null;
    ({ styles, autres } = genre);
  } else if (METAL.test(mots) && connus.every(s => ['hardcore', 'industrial', 'minimal'].includes(s))) return null;
  const etat = typeof r.status === 'string' && r.status.startsWith('{') ? JSON.parse(r.status).id : r.status;
  if (etat === 3) return null;                                       // passé en ligne
  const seance = prochaineSeance(r);
  const ville = propre(r.location_city), nomLieu = propre(r.location_name), adresse = propre(r.location_address);
  const vague = !nomLieu || ['lieu', 'france', 'secret', 'lieu secret'].includes(cle(nomLieu)) || cle(nomLieu) === cle(ville);
  const c = r.location_coordinates || {}, pays = codePays(r.location_countrycode) || 'FR', place = dansPays(c.lat, c.lon, pays);
  const precise = /\d+.*\p{L}+.*\d{5}/u.test(adresse || '');
  const liens = JSON.parse(r.registration || '[]').filter(x => x.type === 'link').map(x => x.value);
  return {
    nom: propre(r.title_fr), ...seance,
    lieu: vague ? null : nomLieu, adresse: precise ? adresse : null, ville, dep: pays === 'FR' ? (r.location_postalcode || '').slice(0, 2) || null : null, pays,
    lat: place ? c.lat : null, lon: place ? c.lon : null,
    precision: precise || !vague ? 'exact' : 'ville',
    styles, autres, prix: propre(r.conditions_fr)?.replace(/(\d+)(?:[.,](\d{1,2}))? ?€/g, (_, e, c) => `${e}${c ? ',' + c.padEnd(2, '0') : ''} €`) || null, billetterie: liens.map(billetterie).find(Boolean) || null,
    statut: { 2: 'reporte', 4: 'reporte', 5: 'complet', 6: 'annule' }[etat] || null,
    source: { nom: shotgun ? 'OpenAgenda (Shotgun)' : 'OpenAgenda', url: r.canonicalurl },
  };
}

// OpenAgenda découpe les longues soirées en tranches : on recolle celles qui se suivent (moins de 20 h d'écart).
export function prochaineSeance(r) {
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

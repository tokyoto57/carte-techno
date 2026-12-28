// Fnac Spectacles et See Tickets publient tout leur catalogue sur OpenAgenda : mêmes données ouvertes, même API sans clé.
// Pas d'étiquette de style dedans : robot/filtre.mjs décide si le concert est électro.
import { propre, billetterie, dansPays, codePays, paysVoisin, capitales, VILLES } from '../outils.mjs';
import { cle } from '../../lib/styles.js';
import { electro } from '../filtre.mjs';
import { interroge, prochaineSeance } from './openagenda.mjs';

const AGENDAS = { 1681273: ['fnac', 'Fnac Spectacles'], 9364747: ['see', 'See Tickets'] };
const MOTS = ['techno', 'tekno', 'trance', 'electronique', 'dj set', 'hard dance'];
const CHAMPS = 'uid,title_fr,longdescription_fr,canonicalurl,conditions_fr,firstdate_begin,lastdate_end,timings,status,location_name,location_address,location_city,location_postalcode,location_coordinates,location_countrycode,registration,originagenda_uid';

export default {
  id: 'billetteries', nom: 'Fnac Spectacles et See Tickets', site: 'https://openagenda.com', acces: 'API ouverte, Licence Ouverte',
  lis: () => interroge(`location_countrycode in ("FR","LU","BE","DE","NL","CH") and originagenda_uid in (${Object.keys(AGENDAS).map(u => `"${u}"`).join(',')}) and (${MOTS.map(m => `search(title_fr,"${m}") or search(longdescription_fr,"${m}")`).join(' or ')})`, CHAMPS),
  traduis: lignes => lignes.map(traduis).filter(Boolean),
};

export function traduis(r) {
  const c = r.location_coordinates || {}, ville = capitales(propre(r.location_city));
  // See Tickets écrit « FR » même pour den Atelier ou la Rockhal : on suit les frontières, sauf si la ville existe en France.
  let pays = codePays(r.location_countrycode) || 'FR';
  if (pays === 'FR' && !VILLES.some(v => v.cle === cle(ville))) pays = paysVoisin(c.lat, c.lon) || 'FR';
  // Hors de France, peu d'artistes sont dans la liste : un style écrit en toutes lettres suffit.
  const titre = propre(r.title_fr), genre = electro(titre, r.longdescription_fr, pays === 'FR' ? undefined : []);
  if (!genre) return null;
  if (/theatre|opera|cinema|comedie|scene nationale/.test(cle(r.location_name)) && !/\btechno\b/i.test(titre)) return null;
  if (JSON.parse(r.timings || '[]').length > 6) return null;         // expo ou spectacle à l'affiche des semaines, pas une soirée
  const [sous, vendeur] = AGENDAS[r.originagenda_uid], place = dansPays(c.lat, c.lon, pays);
  const etat = typeof r.status === 'string' && r.status.startsWith('{') ? JSON.parse(r.status).id : r.status;
  const prix = [...String(r.conditions_fr || '').matchAll(/(\d+(?:[.,]\d+)?) ?€/g)].map(m => m[1].replace('.', ',').replace(/,00$/, ''));
  return {
    sous, nom: titre.replace(/\s[-–]\s(tourn[ée]e|european tour.*|arena tour)$/i, ''),
    debut: prochaineSeance(r).debut, fin: null,                 // la fin affichée par ces sites est une durée standard, pas l'horaire réel
    lieu: propre(r.location_name), adresse: propre(r.location_address), ville, dep: pays === 'FR' ? (r.location_postalcode || '').slice(0, 2) || null : null, pays,
    lat: place ? c.lat : null, lon: place ? c.lon : null, precision: place ? 'exact' : 'ville',
    ...genre,
    prix: !prix.length ? null : prix.length === 1 || prix[0] === prix.at(-1) ? `${prix[0]} €` : `De ${prix[0]} € à ${prix.at(-1)} €`,
    billetterie: JSON.parse(r.registration || '[]').filter(x => x.type === 'link').map(x => billetterie(x.value)).find(Boolean) || null,
    statut: { 2: 'reporte', 4: 'reporte', 5: 'complet', 6: 'annule' }[etat] || null,
    source: { nom: `OpenAgenda (${vendeur})`, url: r.canonicalurl },
  };
}

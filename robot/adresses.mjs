// Adresse → position exacte, par Nominatim (OpenStreetMap), gratuit et sans clé.
// Règles du service : une demande par seconde au plus, l'appli s'identifie, une réponse obtenue n'est jamais redemandée
// (gardée dans cache/adresses.json). En cas de refus ou de panne, la soirée reste au centre de la ville.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { telecharge, distanceKm, dansPays } from './outils.mjs';
import { cle } from '../lib/styles.js';

const FICHIER = new URL('cache/adresses.json', import.meta.url), MAX = 90;   // nouvelles adresses par passage
const API = 'https://nominatim.openstreetmap.org/search';
// Cherché par son nom, un lieu doit être une salle ou un endroit où on fait la fête : « Garage » n'est pas un garage auto.
const VOIE = /^(rue|place|avenue|quai|route|all[ée]e|boulevard|chemin|esplanade|square|cours)\b|(stra(ss|ß)e|straat|laan|plein|platz|weg|kaai)\b/i;
const SALLES = new Set(['nightclub', 'music_venue', 'events_venue', 'event_venue', 'arts_centre', 'theatre', 'community_centre', 'conference_centre', 'exhibition_centre', 'concert_hall', 'bar', 'pub', 'stadium', 'sports_centre', 'festival_grounds', 'social_centre', 'dance', 'cafe', 'restaurant', 'attraction', 'museum', 'park', 'theme_park', 'castle', 'townhall', 'convention_centre', 'camp_site', 'horse_racing', 'raceway', 'hall']);

export async function placeAdresses(fiches) {
  let memoire = {};
  try { memoire = JSON.parse(readFileSync(FICHIER)); } catch { /* premier passage */ }
  let nb = 0, panne = false;
  for (const f of fiches) {
    if ((f.precision === 'exact' && f.lat != null) || !(f.adresse || f.lieu)) continue;
    const pays = f.pays || 'FR', ville = f.ville || (pays === 'LU' ? 'Luxembourg' : null);
    if (!ville) continue;
    const rue = (f.adresse || '').replace(/^(\d+[a-z]?)\s*,\s*/i, '$1 ').split(/\s*,\s*/).find(b => (/\d/.test(b) || VOIE.test(b)) && !/^(?:[A-Z]{1,2}[- ])?\d{4,5}\b/.test(b));   // « 54 rue de Hollerich », sans le code postal
    const q = `${rue || f.lieu}, ${ville}`, k = `${pays} ${cle(q)}`;
    if (!rue && !f.lieu) continue;
    if (!(k in memoire)) {
      if (panne || nb >= MAX) continue;
      nb++;
      try {
        const r = await telecharge(`${API}?${new URLSearchParams({ q, countrycodes: pays.toLowerCase(), format: 'jsonv2', limit: '3', 'accept-language': 'fr' })}`, { pause: 1200, essais: 2, delai: 15000 });
        const x = r.find(x => rue ? x.place_rank >= 26 : SALLES.has(x.type));
        memoire[k] = x ? [+(+x.lat).toFixed(5), +(+x.lon).toFixed(5)] : null;
      } catch (e) { panne = true; console.error(`· adresses : ${e.message}, positions au centre-ville pour cette fois`); continue; }
    }
    const p = memoire[k] && { lat: memoire[k][0], lon: memoire[k][1] };
    if (p && dansPays(p.lat, p.lon, pays) && (f.lat == null || distanceKm(p, f) < 25)) Object.assign(f, p, { precision: 'exact' });
  }
  if (nb) {
    mkdirSync(new URL('cache', import.meta.url), { recursive: true });
    writeFileSync(FICHIER, '{\n' + Object.entries(memoire).sort((a, b) => a[0].localeCompare(b[0])).map(([k, p]) => `${JSON.stringify(k)}:${JSON.stringify(p)}`).join(',\n') + '\n}\n');
    console.log(`· adresses : ${nb} cherchées, ${Object.values(memoire).filter(Boolean).length} connues`);
  }
}

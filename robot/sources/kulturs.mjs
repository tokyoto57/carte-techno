// 7kulturs : agenda belge du hard, de la tekno et de la bass. Calendrier public (ICS) proposé par le site.
import { telecharge, verifieRobots, propre, billetterie, heureParis, decoupeLieu, lienOk } from '../outils.mjs';
import { classe } from '../../lib/styles.js';

const SITE = 'https://www.7kulturs.com';

export default {
  id: 'kulturs', nom: '7kulturs (Belgique)', site: SITE, acces: 'calendrier public (ICS)',
  async lis() {
    await verifieRobots(`${SITE}/events.ics`);
    return lisIcs(await telecharge(`${SITE}/events.ics`, { type: 'texte' }));
  },
  async traduis(evenements) {
    const l = [];
    for (const e of evenements) l.push(await traduis(e));
    return l.filter(Boolean);
  },
};

// Format iCalendar (RFC 5545) : lignes repliées, virgules échappées.
export function lisIcs(texte) {
  if (!/BEGIN:VCALENDAR/.test(texte)) throw new Error('le calendrier 7kulturs a changé de format');
  const lisible = v => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  return texte.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1).map(bloc => {
    const e = {};
    for (const ligne of bloc.split('END:VEVENT')[0].split(/\r?\n/)) {
      const m = ligne.match(/^([A-Z-]+)(?:;[^:]*)?:(.*)$/);
      if (m && !(m[1] in e)) e[m[1]] = m[1] === 'CATEGORIES' ? m[2].split(/(?<!\\),/).map(lisible) : lisible(m[2]);
    }
    return e;
  });
}

const date = v => {
  const m = String(v || '').match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)\d\d(Z)?)?$/);
  if (!m) return null;
  const jour = `${m[1]}-${m[2]}-${m[3]}`;
  return !m[4] ? jour : m[6] ? heureParis(`${jour}T${m[4]}:${m[5]}:00Z`) : `${jour}T${m[4]}:${m[5]}`;
};

export async function traduis(e) {
  const debut = date(e.DTSTART), fin = date(e.DTEND), url = lienOk(e.URL);
  if (!e.SUMMARY || !debut || !url) return null;
  // Quand la salle n'est pas saisie, le site met le lien de billetterie à la place du lieu.
  const lien = /^https?:/.test(e.LOCATION || '') ? billetterie(e.LOCATION) : null;
  const place = lien || !e.LOCATION ? { lieu: null, adresse: null, ville: null, dep: null, pays: null } : await decoupeLieu(e.LOCATION, 'BE');
  if (!place.ville) place.pays = null;                 // l'agenda est belge, mais annonce aussi Marseille ou Utrecht
  const { styles, autres } = classe((e.CATEGORIES || []).map(propre).filter(c => c && !/7kulturs/i.test(c)));
  const minuit = debut.endsWith('T00:00');   // heure pas saisie
  return {
    nom: propre(e.SUMMARY), debut: minuit ? debut.slice(0, 10) : debut, fin: !fin || fin === debut || fin.slice(0, 10) === debut.slice(0, 10) && fin.length === 10 ? null : fin,
    ...place, lat: null, lon: null, precision: 'ville', styles, autres, prix: null, billetterie: lien, site: null, statut: /\b(annul[ée]e?|cancel+ed)\b/i.test(e.SUMMARY) ? 'annule' : null,
    incomplet: !place.ville,                         // sans ville, la fiche ne sert qu'à compléter celle d'une autre source
    source: { nom: '7kulturs', url },
  };
}

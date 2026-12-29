// WE ARE ONE (Francfort) : un collectif techno qui joue au MTW, au K39, au Pracht, au Tanzhaus West… Il propose lui-même tout son agenda en calendrier (ICS).
// robots.txt ouvert, et ses conditions ne parlent que de sa boutique de vêtements.
import { decoupeLieu, lienOk, propre, telecharge, verifieRobots } from '../outils.mjs';
import { date, lisIcs } from './kulturs.mjs';

const SITE = 'https://www.weareonekollektiv.de', CALENDRIER = `${SITE}/events/termine.ics`;

export default {
  id: 'weareone', nom: 'WE ARE ONE (Francfort, Offenbach)', site: `${SITE}/events/`, acces: 'calendrier public (ICS)',
  async lis() { await verifieRobots(CALENDRIER); return lisIcs(await telecharge(CALENDRIER, { type: 'texte' })); },
  traduis: async l => (await Promise.all(l.map(traduis))).filter(Boolean),
};

export async function traduis(e) {
  const debut = date(e.DTSTART), fin = date(e.DTEND), url = lienOk(e.URL), brut = propre(e.SUMMARY);
  if (!brut || !debut || !url) return null;
  // « WE ARE ONE x MTW - TITAN w/ AVE » : la fin du nom est le line-up. « HARD FEIERABEND. » : on enlève le point.
  const [, nom, avec] = brut.match(/^(.+?)(?:\s+w\/\s*(.+))?$/), minuit = debut.endsWith('T00:00');
  return {
    nom: nom.replace(/\.$/, ''), debut: minuit ? debut.slice(0, 10) : debut, fin: fin && fin > debut && !minuit ? fin : null, ...await decoupeLieu(e.LOCATION, 'DE'), lat: null, lon: null, precision: 'ville',
    styles: ['techno'], autres: [], deduit: 'l’orga', lineup: (avec || '').split(/\s*,\s*/).map(n => n.trim()).filter(n => n && !/^(tba|more|mehr|uvm\.?)$/i.test(n)), orga: ['WE ARE ONE'], prix: null, billetterie: null, site: url,
    statut: /\b(abgesagt|cancel+ed)\b/i.test(`${brut} ${e.STATUS || ''}`) ? 'annule' : null, source: { nom: 'weareonekollektiv.de', url },
  };
}

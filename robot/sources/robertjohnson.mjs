// Robert Johnson (Offenbach) : son site affiche tout son programme, chargé depuis son propre fichier public (/wpbe/wpbe/?json=1).
// Une ligne par nuit : « 22/01 Electric Friday / Âme Dj / JAMIIE », l'année en titre. L'heure n'est pas écrite : elle reste « non précisée ».
import { telecharge, texteHtml, verifieRobots } from '../outils.mjs';
import { classe } from '../../lib/styles.js';
import { electro } from '../filtre.mjs';

const SITE = 'https://www.robert-johnson.de', DONNEES = `${SITE}/wpbe/wpbe/?json=1`, MAISON = ['House', 'techno'];

export default {
  id: 'robertjohnson', nom: 'Robert Johnson (Offenbach)', site: `${SITE}/#events`, acces: 'programme public du club',
  async lis() {
    await verifieRobots(DONNEES);
    const { posts } = await telecharge(DONNEES), programme = posts?.find(p => p.categories?.some(c => c.slug === 'programm'));
    if (!programme?.content) throw new Error('le programme de Robert Johnson a changé de format');
    return programme;
  },
  traduis: p => nuits(p.content, p.modified).filter(n => Date.parse(n.jour) > Date.now() - 2 * 864e5).map(traduis),
};

// Le texte du programme → [{ jour, nom, lineup }]. L'année vient du titre « 2027 », et de l'ordre des mois.
export function nuits(html, modifie) {
  const l = [], [an0, mois0] = String(modifie).split('-').map(Number);
  let an = null, avant = null;
  for (const [, p] of html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)) {
    const lignes = p.split(/<br\s*\/?>/i).map(texteHtml).filter(Boolean), titre = lignes[0]?.match(/^(20\d\d)$/), d = lignes[0]?.match(/^(\d{1,2})\/(\d{1,2})\.?$/);
    if (titre) { an = +titre[1]; avant = null; continue; }
    if (!d || lignes.length < 2 || +d[2] > 12 || +d[1] > 31) continue;
    const mois = +d[2];
    an ??= mois - mois0 > 6 ? an0 - 1 : mois0 - mois > 6 ? an0 + 1 : an0;
    if (avant && mois < avant) an++;
    avant = mois;
    l.push({ jour: `${an}-${String(mois).padStart(2, '0')}-${d[1].padStart(2, '0')}`, ...nomEtArtistes(lignes.slice(1)) });
  }
  return l;
}
// « Electric Friday / Arno / Cap b2b Raresh », « sunday service.: Kuyateh / Olga Korol », ou le nom seul puis « Robert Johnson: Cosima / Malugi ».
export function nomEtArtistes([premiere, ...suite]) {
  const net = n => n.replace(/\s*[–—-]\s*(?:all night long|live|dj set)\b.*$/i, '').trim(), duo = t => t.split(/\s+b2b\s+/i).map(net).filter(Boolean);
  const etiquette = premiere.match(/^([^/:]{3,40}):\s+(.+)$/), [nom, ...noms] = etiquette ? [etiquette[1], ...etiquette[2].split(' / ')] : premiere.split(' / ');
  const autres = noms.length ? [] : suite.filter(s => / \/ /.test(s)).flatMap(s => s.replace(/^[^/:]{2,30}:\s+/, '').split(' / '));
  return { nom: net(nom), lineup: [...noms, ...autres].flatMap(duo) };
}
export function traduis({ jour, nom, lineup }) {
  // Le style n'est pas écrit : celui des artistes connus, sinon celui de la maison. L'appli le dit.
  const artistes = electro(lineup.join(' + '), 'techno'), style = artistes ? { styles: ['techno'], autres: [], deduit: 'les artistes' } : { ...classe(MAISON), deduit: 'le club' };
  return {
    nom, debut: jour, fin: null, lieu: 'Robert Johnson', adresse: 'Nordring 131, 63067 Offenbach am Main', ville: 'Offenbach', dep: null, pays: 'DE', lat: null, lon: null, precision: 'ville',
    ...style, lineup, orga: [], prix: null, billetterie: 'https://robertjohnson.ticket.io/', site: `${SITE}/#events`, statut: null, source: { nom: 'robert-johnson.de', url: `${SITE}/#events` },
  };
}

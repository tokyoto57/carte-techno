// toxicfamily.de : l'agenda techno de Francfort et du Rhin-Main (Tanzhaus West, Robert Johnson, Silbergold, Mayence, Darmstadt…), tenu depuis 1999 par la Toxic Family.
// API publique du calendrier WordPress, robots.txt ouvert. Mentions légales : textes et images protégés, copie privée et non commerciale admise.
// On ne reprend que les faits (nom, date, lieu, line-up, style), avec le lien vers leur page.
import { telecharge, verifieRobots, propre, texteHtml, billetterie, instant } from '../outils.mjs';
import { cle } from '../../lib/styles.js';
import { sortieElectro } from '../filtre.mjs';

const SITE = 'https://www.toxicfamily.de', API = `${SITE}/wp-json/tribe/events/v1/events`;
const CLUBS = [[/tanzhaus west/, 'techno'], [/dora brilliant/, 'techno']];   // ce que joue le club quand la fiche ne dit rien

export default {
  id: 'toxicfamily', nom: 'Toxic Family (Francfort, Rhin-Main)', site: `${SITE}/events/`, acces: 'API publique du calendrier',
  async lis() {
    await verifieRobots(API);
    const tout = [];
    for (let page = 1; page <= 12; page++) {
      const { events, total_pages: pages } = await telecharge(`${API}?per_page=50&start_date=${new Date().toISOString().slice(0, 10)}&page=${page}`);
      tout.push(...(events || []));
      if (page >= (pages || 1)) break;
    }
    return tout;
  },
  traduis: l => l.map(traduis).filter(Boolean),
};

export function traduis(e) {
  const nom = propre(e.title), html = String(e.description || ''), texte = texteHtml(html.replace(/<\/(p|li|div)>|<br\s*\/?>/g, ' $&')), v = e.venue || {}, salle = propre(v.venue), t = cle(`${nom} ${texte}`);
  if (!nom || !e.start_date || /\b(bustour|bus tour|flohmarkt|lesung|ausstellung|workshop)\b/.test(cle(nom))) return null;
  const date = d => d.slice(0, 16).replace(' ', 'T'), debut = e.all_day ? e.start_date.slice(0, 10) : date(e.start_date), club = CLUBS.find(([r]) => r.test(cle(salle)));
  const trouve = sortieElectro(nom, texte, { club: true }), precis = trouve?.styles.some(s => s !== 'autre');
  // Tout ce qui est dans cet agenda est de l'électro ; sans style écrit, on le dit plutôt que de deviner.
  const style = precis || (trouve && !club) ? trouve : club ? { styles: [club[1]], autres: trouve?.autres || [], deduit: 'le club' } : { styles: ['autre'], autres: ['Électronique'], deduit: 'l’agenda' };
  const liste = html.match(/line[\s-]?up\s*:?\s*(?:<[^>]+>\s*)*<ul[^>]*>([\s\S]*?)<\/ul>/i)?.[1] || '', prix = texte.match(/(?:Eintritt|Abendkasse|AK|VVK)\b[^\d€]{0,25}(\d{1,3})(?:[.,](\d{2}))?\s?(?:€|Euro)/i);
  const vente = [...html.matchAll(/href="([^"]+)"/g)].map(m => propre(m[1])).find(u => /ticket|eventim|eventbrite|shop|paylogic|weeztix/i.test(u) && !/toxicfamily\.de/.test(u));
  return {
    nom, debut, fin: !e.all_day && e.end_date && instant(date(e.end_date)) > instant(debut) ? date(e.end_date) : null,
    lieu: salle?.replace(/\s*\((?:Frankfurt|Offenbach|Mainz|Darmstadt|Wiesbaden|Hanau)[^)]*\)$/i, '') || null, adresse: v.address && v.city ? `${propre(v.address)}, ${v.zip ? v.zip + ' ' : ''}${propre(v.city)}` : null,
    ville: propre(v.city), dep: null, pays: 'DE', lat: null, lon: null, precision: 'ville', ...style,
    lineup: [...liste.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(m => texteHtml(m[1]).replace(/\s*[([].*$/, '').trim()).filter(n => n && n.length < 60), orga: [e.organizer].flat().map(o => propre(o?.organizer)).filter(Boolean),
    prix: /\beintritt frei\b/.test(t) || (e.categories || []).some(c => /frei/i.test(c.name)) ? 'Gratuit' : prix ? `${+prix[1]}${prix[2] && prix[2] !== '00' ? ',' + prix[2] : ''} €` : null,
    billetterie: billetterie(vente), statut: /\b(abgesagt|faellt aus|fallt aus)\b/.test(t) ? 'annule' : /\bausverkauft\b/.test(cle(nom)) ? 'complet' : null,
    source: { nom: 'Toxic Family', url: propre(e.url) },
  };
}

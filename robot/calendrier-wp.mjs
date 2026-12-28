// Beaucoup de clubs tiennent leur programme avec le même module WordPress (« The Events Calendar »), qui a une API publique.
// Une seule lecture pour tous : wp-json/tribe/events/v1/events, avec des champs toujours au même format.
import { telecharge, verifieRobots, propre, texteHtml, billetterie, instant } from './outils.mjs';
import { cle } from '../lib/styles.js';

export async function lisCalendrier(site, pagesMax = 12) {
  const api = `${site}/wp-json/tribe/events/v1/events`, tout = [];
  await verifieRobots(api);
  for (let page = 1; page <= pagesMax; page++) {
    const { events, total_pages: pages } = await telecharge(`${api}?per_page=50&start_date=${new Date().toISOString().slice(0, 10)}&page=${page}`);
    if (!Array.isArray(events)) throw new Error('le calendrier a changé de format');
    tout.push(...events);
    if (page >= (pages || 1)) break;
  }
  return tout;
}

const date = d => d.slice(0, 16).replace(' ', 'T');
const aere = html => texteHtml(String(html || '').replace(/<\/(p|li|div)>|<br\s*\/?>/g, ' $&')) || '';

// Les faits d'une fiche : nom, dates, lieu, prix, billetterie. Rien n'est deviné, un champ absent reste vide.
export function faits(e) {
  const nom = propre(e.title), html = String(e.description || ''), resume = aere(e.excerpt), texte = aere(html), v = e.venue || {}, salle = propre(v.venue), ville = propre(v.city), t = cle(`${nom} ${resume} ${texte}`);
  if (!nom || !e.start_date) return null;
  const debut = e.all_day ? e.start_date.slice(0, 10) : date(e.start_date);
  const liste = html.match(/line[\s-]?up\s*:?\s*(?:<[^>]+>\s*)*<ul[^>]*>([\s\S]*?)<\/ul>/i)?.[1], phrase = resume.match(/line[\s-]?up\s*:\s*([^.!?]*,[^.?]*)/i)?.[1];
  const noms = liste ? [...liste.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map(m => texteHtml(m[1])) : phrase ? phrase.replace(/\s*[([][^)\]]*[)\]]/g, '').split(/\s*,\s*|\s+(?:und|and)\s+/) : [];
  const prix = texte.match(/(?:Eintritt|Abendkasse|AK|VVK)\b[^\d€]{0,25}(\d{1,3})(?:[.,](\d{2}))?\s?(?:€|Euro)/i);
  const vente = [e.website, ...[...html.matchAll(/href="([^"]+)"/g)].map(m => propre(m[1]))].find(u => u && /ticket|eventim|eventbrite|shop|paylogic|weeztix/i.test(u) && new URL(u, e.url).host !== new URL(e.url).host);
  return {
    texte: `${resume} ${texte}`, salle, etiquettes: [...(e.tags || []), ...(e.categories || [])].map(x => propre(x.name)).filter(Boolean),
    fiche: {
      nom, debut, fin: !e.all_day && e.end_date && instant(date(e.end_date)) > instant(debut) ? date(e.end_date) : null,
      lieu: salle?.replace(/\s*\(([^)]*)\)$/, (tout, x) => v.city && (cle(ville).includes(cle(x)) || cle(x) === 'mannheim') ? '' : tout) || null,
      adresse: v.address && ville ? `${propre(v.address)}, ${v.zip ? v.zip + ' ' : ''}${ville}` : null, ville, dep: null, lat: null, lon: null, precision: 'ville',
      lineup: noms.map(n => (n || '').replace(/\s*[([].*$/, '').replace(/\s*\b(uvm|u\.v\.m|u\.a|and more|& more|tba)\b.*$/i, '').trim()).filter(n => n && n.length < 60),
      orga: [e.organizer].flat().map(o => propre(o?.organizer)).filter(Boolean),
      prix: /\beintritt frei\b/.test(t) || (e.categories || []).some(c => /frei/i.test(c.name)) ? 'Gratuit' : prix ? `${+prix[1]}${prix[2] && prix[2] !== '00' ? ',' + prix[2] : ''} €` : null,
      billetterie: billetterie(vente), statut: /\b(abgesagt|faellt aus|fallt aus)\b/.test(t) ? 'annule' : /\bausverkauft\b/.test(cle(nom)) ? 'complet' : null,
    },
  };
}

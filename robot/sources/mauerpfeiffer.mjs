// Mauerpfeiffer (Sarrebruck, à une heure de Metz) : le programme public du club, avec les styles, le line-up et la billetterie.
// On ne reprend que des faits (nom, date, styles, artistes) et le lien vers la page.
import { telecharge, verifieRobots, propre, texteHtml, billetterie } from '../outils.mjs';
import { classe } from '../../lib/styles.js';
import { genresDansTexte } from '../filtre.mjs';

const SITE = 'https://mauerpfeiffer.de', PERIME = 2 * 864e5;

export default {
  id: 'mauerpfeiffer', nom: 'Mauerpfeiffer (Sarrebruck)', site: `${SITE}/events/`, acces: 'programme public du club', pages: true,
  async lis(cache = {}) {
    await verifieRobots(`${SITE}/events/`);
    const html = await telecharge(`${SITE}/events/`, { type: 'texte' }), pages = {};
    if (!/Events/.test(html)) throw new Error('le programme du Mauerpfeiffer a changé de format');
    for (const url of aVenir(html)) {
      const avant = cache[url];
      if (avant && Date.now() - avant.lu < PERIME) { pages[url] = avant; continue; }
      await verifieRobots(url);
      pages[url] = { lu: Date.now(), fiche: traduis(await telecharge(url, { type: 'texte' }), url) };
    }
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche).filter(Boolean),
};

// Les liens du haut de la page : tout ce qui suit « Vergangene Events » est passé.
export const aVenir = html => [...new Set([...html.split(/Vergangene Events/i)[0].matchAll(/href="(https:\/\/mauerpfeiffer\.de\/events\/[^"/?#]+\/?)"/g)].map(m => m[1]))]
  .filter(u => !/\/events\/(feed|page)\/?$/.test(u));

export function traduis(html, url) {
  const titre = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i), nom = titre && propre(texteHtml(titre[1]));
  if (!nom) return null;
  const suite = html.slice(titre.index + titre[0].length), t = texteHtml(suite);
  const d = t.match(/\b(\d{2})\.(\d{2})\.(20\d\d)\s+(\d{1,2}):(\d{2})\b/);
  if (!d) return null;
  let jour = `${d[3]}-${d[2]}-${d[1]}`, heure = `${d[4].padStart(2, '0')}:${d[5]}`;
  // « 31.12. à 23:59 » puis « OPEN DOORS 0:30 » dans le texte : les portes ouvrent après minuit
  const portes = t.match(/(?:open )?doors?:?\s*(\d{1,2})[:.](\d{2})\b/i);
  if (portes && +portes[1] < 8 && +d[4] >= 20) { jour = new Date(Date.parse(jour) + 864e5).toISOString().slice(0, 10); heure = `${portes[1].padStart(2, '0')}:${portes[2]}`; }
  // Étiquettes du club : une liste courte juste sous le titre, avant le bouton « Ticket kaufen ».
  const etiquettes = [...suite.slice(0, 12000).split(/Ticket kaufen|<h4/i)[0].matchAll(/<li[^>]*>([\s\S]*?)<\/li>/gi)].map(m => texteHtml(m[1])).filter(x => x && x.length < 25);
  const connus = etiquettes.filter(x => !classe([x]).autres.length).filter(Boolean), genres = genresDansTexte(etiquettes.join(' | '));
  const { styles, autres } = classe([...connus, ...genres]);
  const affiche = suite.match(/line-?up\s*:?\s*(?:<\/[^>]+>\s*)*<p[^>]*>([\s\S]*?)<\/p>/i)?.[1];
  const lineup = (affiche || '').split(/<br\s*\/?>/i).map(x => propre(texteHtml(x))).filter(x => x && x.length <= 40 && !/\?\?|https?:|eventim/i.test(x)).map(x => x.replace(/\s+\d+h extended set$/i, ''));
  const achat = [...suite.matchAll(/<a[^>]*href="([^"]+)"[^>]*>(?:\s|<[^>]+>)*Ticket kaufen/gi)][0]?.[1];
  return {
    nom, debut: `${jour}T${heure}`, fin: null, lieu: 'Mauerpfeiffer', adresse: 'Lebacher Straße 1-7, 66113 Saarbrücken', ville: 'Saarbrücken', dep: null, pays: 'DE', lat: null, lon: null, precision: 'ville',
    styles, autres, lineup, orga: [], prix: null, billetterie: billetterie(propre(achat)), site: url,
    statut: /\b(abgesagt|cancell?ed)\b/i.test(nom) ? 'annule' : /\bverschoben\b/i.test(nom) ? 'reporte' : /\b(ausverkauft|sold out)\b/i.test(nom) ? 'complet' : null,
    source: { nom: 'Mauerpfeiffer', url },
  };
}

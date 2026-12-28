// den Atelier (Luxembourg-Ville) : l'API publique de son site donne la liste des dates et leur genre,
// la page de chaque date donne le jour, l'heure d'ouverture, la salle et la billetterie.
import { telecharge, verifieRobots, propre, texteHtml, billetterie, dateAnglaise, heure24, decoupeLieu } from '../outils.mjs';
import { sortieElectro, genresDansTexte } from '../filtre.mjs';

const SITE = 'https://www.atelier.lu', API = `${SITE}/wp-json/wp/v2/show`;
const GENRES = /^(techno|house|electro.*|dance|trance|drum.*|club.*|dj.*|rave|edm|party)$/;

export default {
  id: 'atelier', nom: 'den Atelier (Luxembourg)', site: SITE, acces: 'API publique du site', pages: true,
  async lis(cache = {}) {
    await verifieRobots(API);
    const pages = {};
    for (let page = 1; page <= 3; page++) {
      const liste = await telecharge(`${API}?${new URLSearchParams({ per_page: '100', page: String(page), orderby: 'date', order: 'desc', _fields: 'slug,link,title,class_list,modified' })}`)
        .catch(e => { if (page > 1 && e.code === 400) return []; throw e; });   // plus de page
      for (const s of liste) {
        const genres = (s.class_list || []).filter(c => c.startsWith('ate_show_genre-')).map(c => c.slice(15));
        if (!genres.some(g => GENRES.test(g))) continue;
        const avant = cache[s.link];
        if (avant && avant.modif === s.modified) { pages[s.link] = avant; continue; }
        await verifieRobots(s.link);
        const etat = (s.class_list || []).find(c => c.startsWith('ate_show_status-'))?.slice(16);
        pages[s.link] = { modif: s.modified, fiche: await traduis(await telecharge(s.link, { type: 'texte' }), { nom: s.title?.rendered, url: s.link, genres, etat }) };
      }
      if (liste.length < 100) break;
    }
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche).filter(Boolean),
};

export async function traduis(html, { nom, url, genres, etat }) {
  const t = texteHtml(html), jour = dateAnglaise(t), h = heure24(t.match(/\bDoors:\s*([\d:.]+\s*(?:am|pm)?)/i)?.[1]);
  if (!jour) return null;
  const titre = propre(nom), bio = t.match(/BIOGRAPHY\s+(.*?)(?:ARTIST\s+LINKS|PRACTICAL\s+INFORMATION|You may also like)/i)?.[1] || '';
  if (/after\s?work/i.test(titre)) return null;
  // « Party » seul couvre aussi les soirées années 90 : il faut que le texte parle d'électro.
  const precis = genres.filter(g => g !== 'party' && GENRES.test(g)).map(g => g.replace(/-/g, ' '));
  const genre = sortieElectro(`${titre} ${precis.join(' ')}`, bio) || (precis.length ? { styles: ['autre'], autres: genresDansTexte(precis.join(' ')).length ? genresDansTexte(precis.join(' ')) : precis } : null);
  if (!genre) return null;
  const salle = propre(t.match(/Venue:\s*(.+?)\s*Where:/i)?.[1]), ou = t.match(/Where:\s*(.+?)\s*(?:Doors:|Promoter:|Schedule:)/i)?.[1];
  const place = await decoupeLieu([salle, ou, 'Luxembourg'].filter(Boolean).join(', '), 'LU');
  const achat = [...html.matchAll(/href="(https:\/\/apps\.ticketmatic\.com\/widgets\/[^"]*event=\d+[^"]*)"/g)][0]?.[1];
  return {
    nom: titre, debut: jour + (h ? 'T' + h : ''), fin: null, ...place, lieu: salle || place.lieu, lat: null, lon: null, precision: 'ville', ...genre,
    prix: null, billetterie: billetterie(propre(achat)), site: url,
    statut: /cancel/.test(etat) ? 'annule' : /postpon|resched/.test(etat) ? 'reporte' : /sold/.test(etat) ? 'complet' : null,
    source: { nom: 'den Atelier', url },
  };
}

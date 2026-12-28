// RaveParty.fr : pas d'API, donc données structurées JSON-LD des pages publiques.
// robots.txt autorise /pays/, /event/ et /festival/ (contrôlé à chaque passage) ; aucune interdiction dans les mentions légales.
import { telecharge, verifieRobots, jsonLd, propre, billetterie, heureParis, dansPays, codePays } from '../outils.mjs';
import { classe } from '../../lib/styles.js';

const SITE = 'https://www.raveparty.fr';
const PERIME = 6 * 864e5;   // une page inchangée est quand même relue tous les 6 jours

export default {
  id: 'raveparty', nom: 'RaveParty.fr', site: SITE, acces: 'JSON-LD des pages publiques', pages: true,
  // `cache` garde ce qui a déjà été lu : seules les pages modifiées depuis sont redemandées.
  async lis(cache = {}) {
    const adresses = [];
    for (const pays of ['france', 'luxembourg', 'belgique', 'allemagne']) {
      await verifieRobots(`${SITE}/pays/${pays}`);
      const liste = jsonLd(await telecharge(`${SITE}/pays/${pays}`, { type: 'texte' })).find(b => b['@type'] === 'ItemList');
      if (liste) adresses.push(...liste.itemListElement.map(x => x.url));
      else if (pays === 'france') throw new Error('la page France de RaveParty a changé de format');
    }
    const plan = await telecharge(`${SITE}/sitemap.xml`, { type: 'texte' });
    const modif = new Map([...plan.matchAll(/<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<lastmod>([^<]+)<\/lastmod>/g)].map(m => [m[1], m[2]]));
    const pages = {};
    for (const url of new Set(adresses)) {
      const avant = cache[url], lastmod = modif.get(url) || null;
      if (avant && lastmod && avant.lastmod === lastmod && Date.now() - avant.lu < PERIME) { pages[url] = avant; continue; }
      try {
        await verifieRobots(url);
        const fiche = traduis(jsonLd(await telecharge(url, { type: 'texte' })), url);
        if (fiche) pages[url] = { lastmod, lu: Date.now(), fiche };
      } catch (e) {
        if (!avant) { if (e.constructor.name === 'Refus') throw e; continue; }
        pages[url] = avant;
      }
    }
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche),
};

export function traduis(blocs, url) {
  const e = blocs.find(b => b.startDate && /Event|Festival/.test(b['@type']));
  const pays = codePays(e?.location?.address?.addressCountry || 'France');
  if (!e || !pays) return null;
  const reponse = motif => blocs.find(b => b['@type'] === 'FAQPage')?.mainEntity.find(q => motif.test(q.name))?.acceptedAnswer.text || '';
  const texteStyles = reponse(/style de musique/).match(/^(.*?)(?:, selon les styles|\.)/)?.[1] || '';
  const offre = [e.offers].flat()[0] || {};
  // « ≈ 17 €, montant indicatif » : c'est une estimation du site, pas un prix publié → non précisé.
  const estime = /≈|indicatif|estim/i.test(reponse(/co[ûu]tent les billets/));
  const debut = heureParis(e.startDate), heure = debut.slice(11);
  // Le site met 12:00 sur les festivals et 00:00 sur certains clubs quand l'heure n'est pas connue.
  const heureConnue = heure !== '00:00' && !(heure === '12:00' && e.endDate);
  const g = e.location?.geo || {}, place = dansPays(+g.latitude, +g.longitude, pays);
  const lieu = propre(e.location?.name), ville = propre(e.location?.address?.addressLocality);
  const { styles, autres } = classe(texteStyles.split(/, | et /).filter(Boolean));
  const lien = billetterie(offre.url);
  return {
    nom: propre(e.name), debut: heureConnue ? debut : debut.slice(0, 10),
    fin: !e.endDate ? null : e.endDate.length > 10 ? heureParis(e.endDate) : e.endDate,
    lieu: !lieu || lieu === ville || /^(plusieurs lieux|france)$/i.test(lieu) ? null : lieu, ville, dep: null, pays,
    lat: place ? +g.latitude : null, lon: place ? +g.longitude : null, precision: lieu && lieu !== ville ? 'exact' : 'ville',
    styles, autres, lineup: [e.performer || []].flat().map(p => propre(p.name)).filter(Boolean), orga: [],
    prix: e.isAccessibleForFree === true ? 'Gratuit' : offre.price > 0 && !estime ? `À partir de ${argent(offre.price, offre.priceCurrency)}` : null,
    billetterie: lien && !lien.startsWith(SITE) ? lien : null,
    statut: { EventCancelled: 'annule', EventPostponed: 'reporte', EventRescheduled: 'reporte' }[String(e.eventStatus || '').split('/').pop()] || null,
    source: { nom: 'RaveParty.fr', url },
  };
}

export const argent = (n, devise = 'EUR') => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: devise, minimumFractionDigits: Number.isInteger(+n) ? 0 : 2 }).format(n).replace(/\s/g, ' ');

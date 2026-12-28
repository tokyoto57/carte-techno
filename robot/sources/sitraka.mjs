// sitraka.lu : agenda ouvert du Luxembourg et de la Grande Région (Trèves, Sarrebruck, Arlon, Metz…).
// Fichier public prévu pour être réutilisé, licence CC BY 4.0 : il suffit de citer sitraka.lu.
// Il n'y a que des faits, pas de style : on ouvre la fiche des dates qui peuvent être de l'électro, et on lit son texte.
import { telecharge, verifieRobots, propre, texteHtml, jsonLd, heureParis, lienOk, billetterie, decoupeLieu, instant } from '../outils.mjs';
import { cle, stylesDansTexte } from '../../lib/styles.js';
import { sortieElectro } from '../filtre.mjs';

const SITE = 'https://sitraka.lu', PERIME = 10 * 864e5, MAX = 150;   // fiches ouvertes par passage, au plus ; une fiche écartée n'est relue que si sa date ou son lieu change
const PISTE = /\b(dj|djs|rave|raves|club|clubbing|party|soiree|soirees|night|nights|nuit|nacht|session|sessions|after|afterparty|electro\w*|elektro\w*|house|open air|beats?|bass|loa|festival)\b/;
const LIEUX = /\b(den atelier|gudde wellen|buvette|rockhal|rotondes|kulturfabrik|ratelach|opderschmelz|encore|gotham|ground|lenox|melusina|rocas|black belval|bouneweger|schungfabrik|flying dutchman|luxexpo|mauerpfeiffer|silodom|sektor heimat|kufa|garage|studio 30|mergener hof|villa wuller|metropolis|entrepot|trinitaires|boite a musiques?|bam|nec|kammgarn)\b/;
const HORS = /\b(kids?|enfants?|kinder|baby|bebe|famil\w*|workshop|cours|course|yoga|quiz|karaoke|opera|theat\w*|ballet|orchest\w*|orchester|philharmoni\w*|comedy|stand up|exhibition|expo\w*|market|marche|flohmarkt|brocante|run|lauf|trail|walk|marathon|brunch|dinner|gala|latin\w*|salsa|kizomba|bachata|reggaeton|afro\w*|80s|90s|80er|90er|2000er|ue30|u30|ue40|disco fox|schlager|karneval|carnival|cavalcade|fuesent|afterwork|after work|vs|handball|basket\w*|football)\b/;
const VENTE = /(^|\.)(weezevent\.com|shotgun\.live|xceed\.me|eventbrite\.\w+|ticket-regional\.de|ticketmatic\.com|seetickets\.com|ticketmaster\.\w+|eventim\.\w+|reservix\.de|tixforgigs\.com|dice\.fm|billetweb\.fr|helloasso\.com|paylogic\.com|luxembourg-ticket\.lu)$/;

export default {
  id: 'sitraka', nom: 'sitraka.lu (Luxembourg et alentours)', site: `${SITE}/events/`, acces: 'données ouvertes, licence CC BY 4.0', pages: true,
  async lis(cache = {}) {
    await verifieRobots(`${SITE}/events-open.json`);
    const { events } = await telecharge(`${SITE}/events-open.json`), pages = {};
    if (!Array.isArray(events)) throw new Error('le fichier ouvert de sitraka.lu a changé de format');
    let ouvertes = 0;
    for (const e of events) {
      if (!candidate(e)) continue;
      const avant = cache[e.slug], signature = `${e.date}|${e.endDate || ''}|${e.location}`;
      if (avant && avant.signature === signature && (!avant.fiche || Date.now() - avant.lu < PERIME)) { pages[e.slug] = avant; continue; }
      if (ouvertes++ >= MAX) { if (avant) pages[e.slug] = avant; continue; }
      let texte = '';
      try {
        await verifieRobots(e.detail);
        texte = recit(await telecharge(e.detail, { type: 'texte', essais: 2 }));
      } catch (x) { if (x.constructor.name === 'Refus') throw x; if (avant) { pages[e.slug] = avant; continue; } }
      pages[e.slug] = { signature, lu: Date.now(), fiche: await traduis(e, texte) };
    }
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche).filter(Boolean),
};

// Faut-il ouvrir la fiche ? Une date à venir, le soir ou sur plusieurs jours, dans un titre ou un lieu de fête.
export function candidate(e) {
  const t = cle(e.title), heure = +String(e.date).slice(11, 13);
  if (!e.title || !e.date || !e.detail || e.category === 'Sport' || HORS.test(t)) return false;
  if (Date.parse(e.endDate || e.date) < Date.now() - 864e5) return false;
  if (e.endDate && Date.parse(e.endDate) - Date.parse(e.date.slice(0, 10)) > 5 * 864e5) return false;   // expo, saison…
  const sansHeure = e.date.length === 10 || /T00:00/.test(e.date);
  if (!sansHeure && heure < 12) return false;
  return stylesDansTexte(e.title).length > 0 || PISTE.test(t) || LIEUX.test(cle(e.location));
}

const recit = html => {
  const ld = jsonLd(html).find(b => /Event|Festival/.test(String(b['@type'])))?.description;
  return texteHtml(html.match(/about the event<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/i)?.[1]) || propre(ld) || '';
};

export async function traduis(e, texte) {
  const titre = propre(e.title), genre = sortieElectro(titre, texte);
  if (!genre) return null;
  const connue = e.date.length > 10 && !/T00:00/.test(e.date), debut = connue ? heureParis(e.date) : e.date.slice(0, 10);
  const place = await decoupeLieu(e.location, 'LU');
  // « endDate » n'a pas d'heure : on ne la garde que pour un vrai festival sur plusieurs jours, pas pour une nuit qui finit le lendemain.
  const jours = e.endDate ? Math.round((Date.parse(e.endDate) - Date.parse(debut.slice(0, 10))) / 864e5) : 0;
  const fin = jours > 1 || (jours === 1 && !(connue && +debut.slice(11, 13) >= 18)) ? e.endDate.slice(0, 10) : null;
  const officielle = lienOk(e.url), vente = officielle && VENTE.test(new URL(officielle).host);
  return {
    nom: court(titre, place), debut, fin: fin && instant(fin) > instant(debut) ? fin : null, ...place, lat: null, lon: null, precision: 'ville', ...genre,
    prix: null, billetterie: vente ? billetterie(officielle) : null, site: vente ? null : officielle,
    statut: /\b(cancelled|canceled|annul[ée]e?|abgesagt)\b/i.test(titre) ? 'annule' : /\b(postponed|report[ée]e?|verschoben)\b/i.test(titre) ? 'reporte' : null,
    source: { nom: 'sitraka.lu', url: e.detail },
  };
}

// « Afro Vibes 2027 at Vanity, Foetz » → « Afro Vibes »
function court(titre, { lieu, ville }) {
  let t = titre;
  for (const l of [lieu, ville].filter(Boolean)) t = t.replace(new RegExp(`\\s+(?:at|@|in|im|à|au|chez)\\s+(?:the\\s+|la\\s+|le\\s+)?${l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}.*$`, 'i'), '');
  return t.replace(/\s+20\d\d$/, '') || titre;
}

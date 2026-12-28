// ticket.io : la billetterie officielle de beaucoup de clubs et d'organisateurs allemands (Gotec, Lehmann, Heat, Schrotty…).
// Chaque boutique décrit ses soirées en JSON-LD sur sa page d'accueil : nom, date, salle, prix, complet ou pas.
// robots.txt : « Allow: / ». Conditions d'utilisation : l'achat de billets seulement, rien contre la lecture.
// Les pages de vente, elles, contrôlent que le visiteur est humain : le robot n'y va jamais, il garde juste le lien.
import { telecharge, verifieRobots, propre, texteHtml, jsonLd, heureParis, codePays, dors, Refus } from '../outils.mjs';
import { classe, cle, stylesDansTexte } from '../../lib/styles.js';
import { sortieElectro, connu } from '../filtre.mjs';

const V = 1, RELIRE = 20 * 36e5, GARDE = 5 * 864e5, HABITUDE = 'les habitudes de l’organisateur';

// Nom devant « .ticket.io » → ce qui s'y joue d'habitude, quand la fiche ne le dit pas.
// null : la boutique vend aussi autre chose que de l'électro, il faut un style ou un artiste connu écrit sur la fiche.
export const BOUTIQUES = {
  // Sarre, Trèves, Bade, Stuttgart
  schmelzpegel: ['techno'], 'ferra-festival': ['techno', 'hard techno'], cloudskollektiv: ['techno'], gotogotec: ['techno'], hasardeurfestival: ['techno'], '44labelgroup': ['techno', 'hard techno'],
  'electric-horizon': ['techno'], oldbutgold: null, lehmannclub: ['techno'], 'lehmann-discotronic': null, 'proton-the-club': null, hardevents: ['hardtekk', 'hard techno'],
  // Francfort, Mayence, Offenbach
  watxheat069: ['hard techno'], technoclub: ['techno', 'trance'], weareone: null, pure: ['psytrance'], schlachthofwiesbaden: null,
  // Cologne, Düsseldorf, la Ruhr
  'bootshaus-club': null, bootshaus: null, koelnparty: null, schrotty: ['techno'], '303': ['hard techno'], hardfusion: ['hard techno'], tagesraver: ['hard techno'], 'unreal-events': ['hard techno'],
  kiesgrube: ['techno', 'house'], area51events: ['techno'], outworld: ['hard techno'], 'taktlos-events': ['techno'], junkyard: null, 'nibirii-festival': ['techno', 'hard techno'],
  // Plus loin
  ellennoir: ['hardtekk'], 'hive-festival': ['techno', 'hard techno'], 'raverepeat-kempten': ['techno'], 'parktheater-kempten': null, poweroftechno: ['techno'], dreamdalefestival: null, musicalmadness: null,
};

export default {
  id: 'ticketio', nom: 'ticket.io (billetterie de clubs allemands)', site: 'https://www.ticket.io', acces: 'données publiées sur la page de chaque club', pages: true, videOk: true,
  async lis(cache = {}) {
    const pages = {};
    let lues = 0, ratees = 0, vues = 0;
    for (const b of Object.keys(BOUTIQUES)) {
      const deja = cache[b], url = `https://${b}.ticket.io/`;
      if (deja?.v === V && Date.now() - deja.lu < RELIRE) { pages[b] = deja; continue; }
      try {
        await dors(1500);
        await verifieRobots(url);
        const soirees = lisBoutique(await telecharge(url, { type: 'texte', essais: 2, delai: 20000, entetes: { 'accept-language': 'de' } }));
        lues++; vues += soirees.length;
        pages[b] = { v: V, lu: Date.now(), soirees };
      } catch (e) {
        if (e instanceof Refus) throw e;
        ratees++;
        if (deja && Date.now() - deja.lu < GARDE) pages[b] = deja;   // panne passagère : on garde ce qu'on savait
      }
    }
    if (lues > 8 && !vues) throw new Error('les pages de ticket.io ont changé de format');
    if (ratees > Object.keys(BOUTIQUES).length / 2) throw new Error('ticket.io ne répond pas');
    return pages;
  },
  traduis: pages => Object.entries(pages).flatMap(([b, p]) => (p.soirees || []).map(s => traduis(s, b, p.lu)).filter(Boolean)),
};

// Les événements d'une page, où qu'ils soient dans le JSON-LD, réduits aux champs utiles.
export function lisBoutique(html) {
  if (/<title>\s*(security check|sicherheits(über)?prüfung)/i.test(html)) throw new Refus('ticket.io demande une vérification anti-robot');
  const trouves = new Map(), fouille = x => {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) return x.forEach(fouille);
    if (x.startDate && x.name && /Event|Festival/.test([x['@type']].flat().join())) {
      const l = [x.location].flat()[0] || {}, a = typeof l.address === 'string' ? { streetAddress: l.address } : l.address || {}, o = [x.offers].flat().filter(Boolean), prix = o.map(p => +(p.lowPrice ?? p.price)).filter(p => p > 0);
      const s = {
        nom: propre(x.name), debut: x.startDate, fin: x.endDate, etat: String(x.eventStatus || '').split('/').pop(), url: x.url || o[0]?.url, texte: texteHtml(String(x.description || '').replace(/<\/(p|li|div)>|<br\s*\/?>|\n/g, ' • ')).slice(0, 1500),
        salle: propre(l.name), rue: propre(a.streetAddress), cp: propre(a.postalCode), ville: propre(a.addressLocality), pays: propre(a.addressCountry?.name || a.addressCountry), prix: prix.length ? Math.min(...prix) : null, complet: o.length > 0 && o.every(p => /SoldOut/.test(p.availability)),
      };
      for (const k of Object.keys(s)) if (!s[k]) delete s[k];
      trouves.set(`${s.nom}|${s.debut}`, s);
    } else Object.values(x).forEach(fouille);
  };
  fouille(jsonLd(html));
  return [...trouves.values()];
}

const PAS_UNE_SOIREE = /\b(gutscheine?|vouchers?|geschenk\w*|warteliste|waiting ?list|shuttle\w*|bustour|busticket\w*|parkticket\w*|parken|garderobe|spind\w*|merch\w*|upgrade|inner circle session)\b/;
const PAS_UN_NOM = /^(tba|tbd|special\b.*|secret\b.*|surprise\b.*|support|guests?|residents?|friends|more|mehr|uvm|live|opening|closing|line ?up|main ?floor|floor.*|b2b|dj|djs|host|raum.*|start|einlass|ende)$/;
const ICONES = /[\p{Extended_Pictographic}\u2500-\u25ff\u2600-\u27bf\ufe0f]+/gu;

// Line-up : seulement les noms déjà vus dans d'autres line-ups, écrits seuls entre deux séparateurs. Le reste n'est pas deviné.
export function artistesDans(...textes) {
  const vus = new Map();
  for (const m of textes.join(' • ').replace(ICONES, ' • ').split(/\s*(?:[•·|,;:/+&()[\]–—✧➤►]|\s-\s|\b(?:b2b|vs\.?|w\/|with|mit|and|und|pres\.|feat\.?|ft\.?)(?=\s)|\s[x×]\s)\s*/i)) {
    const n = m.trim(), k = cle(n);
    if (k.length > 3 && n.length < 40 && !PAS_UN_NOM.test(k) && !stylesDansTexte(n).length && connu(n) && !vus.has(k)) vus.set(k, n);
  }
  return [...vus.values()].slice(0, 40);
}

export function traduis(s, boutique, lu) {
  const pays = s.pays ? codePays(s.pays) : 'DE', debut = Date.parse(s.debut), fin = Date.parse(s.fin);
  const nom = propre(s.nom.replace(ICONES, ' ').replace(/\s*[/|•-]\s*\d+\s*(?:floors?|acts?|djs?|artists?)\b.*$/i, '').replace(/^[\s|•/-]+|[\s|•/-]+$/g, ''));
  if (!pays || !nom || !debut || PAS_UNE_SOIREE.test(cle(nom))) return null;
  const texte = `${s.nom} • ${s.texte || ''}`, dits = stylesDansTexte(texte), defaut = BOUTIQUES[boutique];
  const style = defaut ? dits.length ? { styles: dits, autres: [] } : { ...classe(defaut), deduit: HABITUDE } : sortieElectro(s.nom, s.texte || '', { club: true });
  if (!style) return null;
  const lien = new RegExp(`^https://${boutique}\\.ticket\\.io/`).test(s.url || '') ? s.url.split('?')[0] : `https://${boutique}.ticket.io/`, ville = s.ville || null;
  return {
    sous: boutique, nom, debut: /T/.test(s.debut) ? heureParis(debut) : s.debut, fin: fin > debut && fin - debut < 6 * 864e5 ? /T/.test(s.fin) ? heureParis(fin) : s.fin : null,
    lieu: s.salle?.replace(/\.$/, '').replace(new RegExp(`\\s*[-,]\\s*${ville ? ville.replace(/[^\p{L}\d ]/gu, '.') : '$^'}$`, 'iu'), '') || null, adresse: s.rue && ville ? `${s.rue}, ${s.cp ? s.cp + ' ' : ''}${ville}` : null, ville, dep: null, pays,
    lat: null, lon: null, precision: 'ville', ...style, lineup: artistesDans(s.nom, s.texte || ''), orga: [], prix: s.prix ? `À partir de ${String(s.prix).replace('.', ',').replace(/(,\d)$/, '$10')} €` : null, billetterie: lien,
    statut: { EventCancelled: 'annule', EventPostponed: 'reporte' }[s.etat] || (s.complet ? 'complet' : null), vu: new Date(lu || Date.now()).toISOString(), source: { nom: 'ticket.io', url: lien }, ...(ville ? {} : { incomplet: true }),
  };
}

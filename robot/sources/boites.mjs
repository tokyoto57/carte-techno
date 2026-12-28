// Les programmes officiels des boîtes de l'annuaire (data/annuaire.json), lus sur leur propre site quand il publie ses dates
// en données structurées : JSON-LD schema.org sur la page du programme ou sur chaque soirée, ou calendrier WordPress à API publique.
// robots.txt contrôlé pour chaque site, une page par seconde au plus. Un site sans données structurées n'est réessayé qu'une fois par semaine.
import { readFileSync } from 'node:fs';
import { billetterie, codePays, heureParis, instant, jsonLd, lienOk, propre, telecharge, texteHtml, verifieRobots } from '../outils.mjs';
import { cle, classe } from '../../lib/styles.js';
import { sortieElectro } from '../filtre.mjs';
import { lisCalendrier, faits } from '../calendrier-wp.mjs';
import { argent } from './raveparty.mjs';

const lis = p => { try { return JSON.parse(readFileSync(new URL(p, import.meta.url))); } catch { return []; } };
const HEURE = 36e5, BUDGET = 9 * 6e4, ENSEMBLE = 16, MAX_FICHES = 30;
const page = b => b.programme || b.site;

export default {
  id: 'boites', nom: 'Programmes officiels des boîtes', site: null, acces: 'JSON-LD ou calendrier public de chaque site', videOk: true, pages: true,
  async lis(cache = {}) {
    const annuaire = lis('../../data/annuaire.json').filter(b => page(b) && b.auto !== false), pages = {}, depart = Date.now(), file = [...new Set(annuaire.map(page))];
    const ouvrier = async () => {
      for (let url; (url = file.shift());) {
        const avant = cache[url], frais = avant && Date.now() - avant.essai < (avant.moyen ? 20 * HEURE : 156 * HEURE);
        if (frais || Date.now() - depart > BUDGET) { if (avant) pages[url] = avant; continue; }
        try {
          await verifieRobots(url);
          const html = await telecharge(url, { type: 'texte', essais: 1, delai: 15000 });
          pages[url] = { essai: Date.now(), ...(await parCalendrier(url, html) || parPage(url, html) || await parFiches(url, html, avant?.fiches || {}) || { moyen: null, evenements: [] }) };
        } catch (e) { pages[url] = { evenements: [], ...avant, essai: Date.now(), souci: e.message }; }
      }
    };
    await Promise.all(Array.from({ length: ENSEMBLE }, ouvrier));
    const lus = Object.entries(pages).filter(([, p]) => p.moyen);
    console.log(`· programmes des boîtes : ${lus.length} sites lisibles sur ${Object.keys(pages).length}. ${lus.map(([u, p]) => `${new URL(u).host.replace(/^www\./, '')} ${p.evenements.length} (${p.moyen})`).join(', ')}`);
    return { annuaire, pages };
  },
  traduis({ annuaire, pages }) {
    const places = new Map(lis('../../data/boites.json').map(b => [`${b.nom}|${b.pays || 'FR'}`, b]));
    return annuaire.flatMap(b => (pages[page(b)]?.evenements || []).map(e => traduis(e, b, places.get(`${b.nom}|${codePays(b.pays) || 'FR'}`)))).filter(Boolean);
  },
};

// 1. « The Events Calendar », le module WordPress le plus courant : une seule adresse donne tout le programme.
async function parCalendrier(url, html) {
  if (!/tribe[-_]events|tribe\/events\/v1/.test(html)) return null;
  try {
    const l = (await lisCalendrier(new URL(url).origin, 4)).map(e => { const f = faits(e); return f && { ...f.fiche, texte: `${f.etiquettes.join(', ')} ${f.texte}`.slice(0, 500), url: e.url }; }).filter(Boolean);
    return l.length ? { moyen: 'calendrier', evenements: l } : null;
  } catch { return null; }
}

// 2. Le programme décrit lui-même ses soirées en JSON-LD.
function parPage(url, html) {
  const l = evenements(html, url);
  return l.length ? { moyen: 'JSON-LD', evenements: l } : null;
}

// 3. Ce sont les pages de chaque soirée qui portent le JSON-LD. Trois pages sans rien : on n'insiste pas.
const FICHE = /\/(events?|evenements?|veranstaltung(en)?|programm?e?|agenda|termine?|part(y|ies)|kalender|calendar|shows?|concerts?|soirees?|nights?|dates?|gigs?|club-?nights?|tickets?)\/(?!category|tag|page|archive|list|month|today)[^?#]{4,}/i;
async function parFiches(url, html, avant) {
  const ici = new URL(url), liens = new Set();
  for (const [, h] of html.matchAll(/<a\b[^>]*\shref=["']([^"'#]+)["']/gi)) {
    let u; try { u = new URL(propre(h), url); } catch { continue; }
    if (u.host === ici.host && u.pathname.replace(/\/$/, '') !== ici.pathname.replace(/\/$/, '') && (FICHE.test(u.pathname) || /20(26|27)|[-_/](26|27)([-_/]|$)/.test(u.pathname)) && !/\.(jpe?g|png|webp|pdf|ics)$/i.test(u.pathname)) liens.add(u.origin + u.pathname + u.search);
  }
  const fiches = {};
  let vides = 0;
  for (const u of [...liens].slice(0, MAX_FICHES)) {
    if (avant[u] && Date.now() - avant[u].lu < 60 * HEURE) { fiches[u] = avant[u]; continue; }
    try {
      await verifieRobots(u);
      const l = evenements(await telecharge(u, { type: 'texte', essais: 1, delai: 15000 }), u);
      if (l.length) fiches[u] = { lu: Date.now(), l }; else vides++;
    } catch (e) { if (avant[u]) fiches[u] = avant[u]; else vides++; if (e.constructor.name === 'Refus') break; }
    if (vides >= 3 && !Object.keys(fiches).length) return null;
  }
  const vus = new Set(), l = Object.values(fiches).flatMap(f => f.l).filter(e => { const k = `${e.debut}|${cle(e.nom)}`; return !vus.has(k) && vus.add(k); });
  return l.length ? { moyen: 'fiches', evenements: l, fiches } : null;
}

// Toutes les soirées décrites en JSON-LD dans une page, où qu'elles soient rangées.
export function evenements(html, url) {
  const trouves = [], vus = new Set();
  const visite = (x, n) => {
    if (!x || typeof x !== 'object' || n > 4) return;
    if (Array.isArray(x)) return x.forEach(y => visite(y, n + 1));
    if (/Event|Festival/.test([x['@type']].flat().join()) && x.startDate && x.name) { const e = evenement(x, url), k = e && `${e.debut}|${cle(e.nom)}`; if (e && !vus.has(k)) { vus.add(k); trouves.push(e); } return; }
    for (const c of ['itemListElement', 'item', 'event', 'events', 'subEvent', 'mainEntity', '@graph', 'hasPart']) visite(x[c], n + 1);
  };
  visite(jsonLd(html), 0);
  return trouves;
}

// « 2027-01-16T23:00:00+01:00 », « 2027-01-16T22:00:00Z », « 2027-01-16 23:00 », « 2027-01-16 » ; minuit pile = heure pas saisie.
export function dateLocale(v) {
  const m = String(v || '').trim().match(/^(20\d\d-\d\d-\d\d)(?:[T ](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?\s*(Z|[+-]\d\d:?\d\d)?)?/);
  if (!m) return null;
  const d = m[2] && m[3] ? heureParis(`${m[1]}T${m[2]}:00${m[3].replace(/^([+-]\d\d)(\d\d)$/, '$1:$2')}`) : m[2] ? `${m[1]}T${m[2]}` : m[1];
  return d.endsWith('T00:00') ? d.slice(0, 10) : d;
}
export function evenement(x, url) {
  const nom = propre(texteHtml(x.name)), debut = dateLocale(x.startDate);
  if (!nom || !debut || Date.parse(debut.slice(0, 10)) < Date.now() - 2 * 864e5) return null;
  const fin = dateLocale(x.endDate), lieu = [x.location].flat()[0] || {}, a = lieu.address || {}, offres = [x.offers].flat().filter(Boolean), offre = offres[0] || {};
  const prix = +(offre.lowPrice ?? offre.price), devise = offre.priceCurrency || 'EUR', u = lienOk(x.url) || (x.url ? lienOk(new URL(x.url, url)) : null), vente = billetterie(offres.map(o => o.url).find(Boolean));
  let cout = null;
  try { cout = x.isAccessibleForFree === true ? 'Gratuit' : prix > 0 && prix < 500 ? `À partir de ${argent(prix, devise)}` : null; } catch { /* devise inconnue */ }
  return {
    nom, debut, fin: fin && instant(fin) > instant(debut) ? fin : null,
    lieu: propre(typeof lieu === 'string' ? lieu : lieu.name), adresse: typeof a === 'string' ? propre(a) : a.streetAddress ? propre(`${a.streetAddress}${a.postalCode || a.addressLocality ? ', ' : ''}${[a.postalCode, a.addressLocality].filter(Boolean).join(' ')}`) : null,
    ville: propre(typeof a === 'object' ? a.addressLocality : null),
    lineup: [x.performer, x.performers].flat().filter(Boolean).map(p => propre(typeof p === 'string' ? p : p.name)).filter(n => n && n.length < 60),
    texte: propre([x.genre, x.keywords, texteHtml(x.description)].flat().filter(Boolean).join(' '))?.slice(0, 500) || '',
    prix: cout, billetterie: vente && u && vente.split(/[?#]/)[0].replace(/\/$/, '') === u.replace(/\/$/, '') ? null : vente,
    statut: /Cancel/.test(x.eventStatus) ? 'annule' : /Postpon/.test(x.eventStatus) ? 'reporte' : offres.length && offres.every(o => /SoldOut/.test(o.availability)) || /\b(sold ?out|ausverkauft|uitverkocht|complet)\b/i.test(nom) ? 'complet' : null,
    url: u && new URL(u).host.replace(/^www\./, '') === new URL(url).host.replace(/^www\./, '') ? u : url,
  };
}

// Un programme mélange tout : on ne garde que les soirées électro. Dans une boîte techno, une soirée sans style écrit prend celui de la maison, et l'appli le dit.
const PAS_UNE_SOIREE = /\b(flohmarkt|lesung|poetry|quiz|bingo|workshop|kurs|ausstellung|expo|exposition|brunch|yoga|kinder|enfants|karaoke|comedy|kabarett|theater|theatre|cinema|kino|film|improv|impro|open mic|tatort|bus|shuttle|gutschein|voucher|membership|abonnement|geschlossen|ferme|closed|private|privat|vermietung|location de salle)\b/;
const AILLEURS = /\b(rock|metal|punk|hip hop|rap|reggae|dancehall|r b|rnb|salsa|bachata|latin|reggaeton|afrobeats?|schlager|disco fox|80er|90er|2000er|annees 80|jazz|folk|indie|pop|ska|soul|funk|variete|chanson)\b/;
export function traduis(e, b, place) {
  const t = cle(`${e.nom} ${e.texte}`), maison = classe(b.styles), club = b.genre === 'club';
  if (PAS_UNE_SOIREE.test(cle(e.nom))) return null;
  let style = sortieElectro(`${e.nom} ${(e.lineup || []).join(' + ')}`, e.texte, { club });
  if (!style && club && !AILLEURS.test(t)) style = { styles: maison.styles, autres: maison.autres, deduit: 'le club' };
  if (!style) return null;
  const pays = codePays(b.pays) || 'FR', horsLesMurs = e.ville && e.lieu && !cle(e.lieu).includes(cle(b.nom)) && !cle(b.nom).includes(cle(e.lieu)) && cle(e.ville) !== cle(b.ville) && ![...(place?.villes || [])].includes(cle(e.ville));
  const chez = horsLesMurs ? { lieu: e.lieu, adresse: e.adresse, ville: e.ville, lat: null, lon: null, precision: 'ville' }
    : { lieu: b.nom, adresse: b.adresse || place?.adresse || e.adresse || null, ville: b.ville, dep: b.dep || null, lat: place?.lat ?? null, lon: place?.lon ?? null, precision: place?.precision || 'ville' };
  return {
    nom: e.nom, debut: e.debut, fin: e.fin, dep: null, ...chez, pays, ...style, lineup: e.lineup || [], orga: e.orga || [], prix: e.prix, billetterie: e.billetterie, site: e.url, statut: e.statut,
    source: { nom: new URL(e.url).host.replace(/^www\./, ''), url: e.url },
  };
}

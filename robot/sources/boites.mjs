// Les programmes officiels des boîtes de l'annuaire (data/annuaire.json), lus sur leur propre site quand il publie ses dates
// en données structurées : JSON-LD schema.org sur la page du programme ou sur chaque soirée, ou calendrier WordPress à API publique.
// robots.txt contrôlé pour chaque site, une page par seconde au plus. Un site sans données structurées n'est réessayé qu'une fois par semaine.
// Certains sites n'ont que du texte : le titre de la page et la date écrite à côté (date-ecrite.mjs). Ils ne comptent que si l'annuaire le dit
// (« lecture »: "texte"), donc après avoir été regardés un par un ; les autres restent en attente dans le cache.
import { readFileSync } from 'node:fs';
import { billetterie, cleBillet, codePays, heureParis, instant, jsonLd, lienDeVente, lienOk, propre, sansRobot, telecharge, texteHtml, verifieRobots } from '../outils.mjs';
import { cle, classe, stylesDansTexte } from '../../lib/styles.js';
import { sortieElectro } from '../filtre.mjs';
import { lisCalendrier, faits } from '../calendrier-wp.mjs';
import { argent } from './raveparty.mjs';
import { ficheEcrite, nettoieNoms } from '../date-ecrite.mjs';

const lis = p => { try { return JSON.parse(readFileSync(new URL(p, import.meta.url))); } catch { return []; } };
const HEURE = 36e5, BUDGET = 9 * 6e4, ENSEMBLE = 20, MAX_FICHES = 30, V = 6;   // V : à changer quand la lecture change, tout est alors relu
const page = b => b.programme || b.site;

export default {
  id: 'boites', nom: 'Programmes officiels des boîtes', site: null, acces: 'JSON-LD ou calendrier public de chaque site', videOk: true, pages: true,
  async lis(cache = {}) {
    const annuaire = lis('../../data/annuaire.json').filter(b => page(b) && b.auto !== false && !sansRobot(new URL(page(b)).host.replace(/^www\./, ''))), pages = {}, depart = Date.now(), file = [...new Set(annuaire.map(page))];
    const ouvrier = async () => {
      for (let url; (url = file.shift());) {
        const avant = cache[url], frais = avant && Date.now() - avant.essai < (avant.moyen ? 20 * HEURE : 156 * HEURE);
        if (frais && avant.v === V || Date.now() - depart > BUDGET) { if (avant) pages[url] = avant; continue; }
        try {
          await verifieRobots(url);
          const html = await telecharge(url, { type: 'texte', essais: 1, delai: 15000 });
          pages[url] = { essai: Date.now(), lu: Date.now(), v: V, ...(await parCalendrier(url, html) || parPage(url, html) || await parFiches(url, html, avant?.v === V && avant.fiches || {}) || { moyen: null, evenements: [], indices: indices(html, url) }) };
        } catch (e) { pages[url] = { evenements: [], ...avant, lu: avant?.lu || avant?.essai, essai: Date.now(), souci: e.message }; }
      }
    };
    await Promise.all(Array.from({ length: ENSEMBLE }, ouvrier));
    const lus = Object.entries(pages).filter(([, p]) => p.moyen && p.moyen !== 'texte'), textes = Object.entries(pages).filter(([, p]) => p.moyen === 'texte');
    if (textes.length) console.log(`· programmes en texte : ${textes.map(([u, p]) => `${new URL(u).host.replace(/^www\./, '')} ${p.evenements.length}${annuaire.some(b => page(b) === u && b.lecture === 'texte') ? '' : ' (en attente)'}`).join(', ')}`);
    console.log(`· programmes des boîtes : ${lus.length} sites lisibles sur ${Object.keys(pages).length}. ${lus.map(([u, p]) => `${new URL(u).host.replace(/^www\./, '')} ${p.evenements.length} (${p.moyen})`).join(', ')}`);
    return { annuaire, pages };
  },
  traduis({ annuaire, pages }) {
    const places = new Map(lis('../../data/boites.json').map(b => [`${b.nom}|${b.pays || 'FR'}`, b]));
    // « vu » : le jour où la page a vraiment été lue, pas celui du passage (un programme est relu une fois par jour, la page d'une soirée tous les deux ou trois jours).
    const date = (e, p) => new Date(e.lu || p?.lu || p?.essai || Date.now()).toISOString();
    // Un orga peut remplir plusieurs salles avec une seule page : chaque soirée va dans la salle que la page nomme, sinon dans la première.
    const parPage = new Map(); for (const b of annuaire) if (pages[page(b)]?.moyen !== 'texte' || b.lecture === 'texte') parPage.set(page(b), [...(parPage.get(page(b)) || []), b]);
    return [...parPage].flatMap(([url, salles]) => sansAttractions(droitHoraire(pages[url]?.moyen === 'texte' && pages[url].fiches ? deFiches(pages[url].fiches) : pages[url]?.evenements || [])).map(e => { const b = salles.find(b => nomme(e, b)) || salles[0]; const f = traduis(e, b, places.get(`${b.nom}|${codePays(b.pays) || 'FR'}`)); return f && { ...f, vu: date(e, pages[url]) }; })).filter(Boolean);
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

// 3. Ce sont les pages de chaque soirée qui portent le JSON-LD, ou au moins la date en toutes lettres. Quatre pages sans rien : on n'insiste pas.
const FICHE = /\/(events?|event-(details?|info)|e|va|evenements?|evenementen|veranstaltung(en)?|programm?(e|a|ation)?|agenda|line-?ups?|rendez-vous|termine?|part(y|ies)|kalender|calendar|shows?|spectacles?|voorstelling(en)?|concerts?|konzerte?|soirees?|nights?|dates?|gigs?|club-?nights?|clubbing|tickets?)\/(?!category|tag|page|archive|list|month|today|feed)[^?#]{4,}/i;
async function parFiches(url, html, avant) {
  const ici = new URL(url), liens = new Set();
  for (const [, h] of html.matchAll(/<a\b[^>]*\shref=["']([^"'#]+)["']/gi)) {
    let u; try { u = new URL(propre(h), url); } catch { continue; }
    if (u.host === ici.host && u.pathname.replace(/\/$/, '') !== ici.pathname.replace(/\/$/, '') && (FICHE.test(u.pathname) || /20(26|27)|[-_/](26|27)([-_/]|$)/.test(u.pathname)) && !/\.(jpe?g|png|webp|pdf|ics)$/i.test(u.pathname)) liens.add(u.origin + u.pathname + u.search);
  }
  const fiches = {};
  let vides = 0, dernier = null;
  for (const u of [...liens].slice(0, MAX_FICHES)) {
    if (avant[u] && Date.now() - avant[u].lu < 60 * HEURE) { fiches[u] = avant[u]; continue; }
    try {
      await verifieRobots(u);
      const h = dernier = await telecharge(u, { type: 'texte', essais: 1, delai: 15000 }), l = evenements(h, u), ecrite = !l.length && ficheEcrite(h, texteHtml);
      const vente = l.length < 2 ? lienDeVente(h, u) : null;   // le bouton « Tickets » de la page, quand il mène chez un vendeur connu
      if (l.length) fiches[u] = { lu: Date.now(), l: l.map(e => vente && !e.billetterie ? { ...e, vente } : e) };
      else if (ecrite) fiches[u] = { lu: Date.now(), texte: true, l: [{ ...ecrite, lieu: null, adresse: null, ville: null, lineup: [], prix: null, billetterie: null, ...(vente && { vente }), ecrit: true, statut: /\b(sold ?out|ausverkauft|uitverkocht|complet)\b/i.test(ecrite.nom) ? 'complet' : null, url: u }] };
      else vides++;
    } catch (e) { if (avant[u]) fiches[u] = avant[u]; else vides++; if (e.constructor.name === 'Refus') break; }
    if (vides >= 4 && !Object.keys(fiches).length) return { moyen: null, evenements: [], indices: { ...indices(html, url), fiche: indices(dernier, u) } };
  }
  sansBandeau(fiches);
  const l = deFiches(fiches);
  return l.length ? { moyen: Object.values(fiches).some(f => !f.texte) ? 'fiches' : 'texte', evenements: l, fiches } : null;
}
// « vente » : lien trouvé dans la page, pas écrit dans ses données. Le même sur les pages de plusieurs dates : c'est le menu ou un bandeau du site, pas la place de cette soirée-là.
export function sansBandeau(fiches) {
  const jours = new Map(), l = Object.values(fiches).flatMap(f => f.l).filter(e => e.vente);
  for (const e of l) { const k = cleBillet(e.vente); jours.set(k, (jours.get(k) || new Set()).add(e.debut.slice(0, 10))); }
  for (const e of l) if (jours.get(cleBillet(e.vente)).size > 1) delete e.vente;
  return fiches;
}
// Des fiches lues une par une à la liste des soirées : les données structurées d'abord, sinon les textes, aux noms nettoyés entre eux.
function deFiches(fiches) {
  const sures = Object.values(fiches).filter(f => !f.texte), vus = new Set(), dates = f => f.l.map(e => ({ ...e, lu: f.lu }));
  return (sures.length ? sures.flatMap(dates) : nettoieNoms(Object.values(fiches).flatMap(dates))).filter(e => { const k = `${e.debut}|${cle(e.nom)}`; return !vus.has(k) && vus.add(k); });
}

// Pour les sites que le robot ne sait pas lire : de quoi comprendre pourquoi, noté dans le cache.
function indices(html, url) {
  if (!html) return null;
  const n = r => (html.match(r) || []).length, liens = [...html.matchAll(/<a\b[^>]*\shref=["']([^"'#]+)["']/gi)].map(m => { try { return new URL(propre(m[1]), url).href; } catch { return null; } }).filter(Boolean);
  return { octets: html.length, liens: liens.length, time: n(/<time\b[^>]*datetime=/gi), micro: n(/itemprop=["']startDate/gi), dates: n(/\b\d{1,2}\.\d{1,2}\.(20)?2[67]\b|\b20(26|27)-\d\d-\d\d\b/g), outil: ['squarespace', 'wixstatic', '__NEXT_DATA__', '__NUXT__', 'webflow', 'wp-content', 'mec-event', 'eventON', 'elementor', 'shopify', 'framer'].filter(x => html.includes(x)), scripts: [...html.matchAll(/<script\b[^>]*\ssrc=["']([^"']+)/gi)].map(m => m[1].split('?')[0]).filter(s => !/^(https?:)?\/\//.test(s) || s.includes(new URL(url).host)).slice(0, 12), exemples: [...new Set(liens.filter(u => new URL(u).host === new URL(url).host))].slice(8, 60).filter((_, i) => i % 9 === 0).map(u => new URL(u).pathname.slice(0, 80)) };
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
  // « 23:00Z » qui veut dire 23 h sur place : on garde l'heure telle qu'écrite, droitHoraire() choisit pour tout le site.
  const ecrit = v => String(v || '').match(/^(20\d\d-\d\d-\d\d)[T ](\d\d:\d\d)(?::\d\d(?:\.\d+)?)?\s*(?:Z|[+-]00:?00)$/), brut = [x.startDate, x.endDate].map(v => ecrit(v) && `${ecrit(v)[1]}T${ecrit(v)[2]}`);
  const fin = dateLocale(x.endDate), lieu = [x.location].flat()[0] || {}, a = lieu.address || {}, offres = [x.offers].flat().filter(Boolean), offre = offres[0] || {};
  const prix = +(offre.lowPrice ?? offre.price), devise = offre.priceCurrency || 'EUR', u = lienOk(x.url) || (x.url ? lienOk(new URL(x.url, url)) : null), vente = billetterie(offres.map(o => o.url).find(Boolean));
  let cout = null;
  try { cout = x.isAccessibleForFree === true ? 'Gratuit' : prix > 0 && prix < 500 ? `À partir de ${argent(prix, devise)}` : null; } catch { /* devise inconnue */ }
  return {
    nom, debut, fin: fin && instant(fin) > instant(debut) ? fin : null, ...(brut[0] ? { brut } : {}), ...(Number.isFinite(+lieu.geo?.latitude) && +lieu.geo.latitude ? { geo: [+lieu.geo.latitude, +lieu.geo.longitude] } : {}),
    lieu: propre(typeof lieu === 'string' ? lieu : lieu.name), adresse: typeof a === 'string' ? propre(a) : a.streetAddress ? propre(`${a.streetAddress}${a.postalCode || a.addressLocality ? ', ' : ''}${[a.postalCode, a.addressLocality].filter(Boolean).join(' ')}`) : null,
    ville: propre(typeof a === 'object' ? a.addressLocality : null), pays: propre(typeof a === 'object' ? typeof a.addressCountry === 'object' ? a.addressCountry?.name : a.addressCountry : null),
    lineup: [x.performer, x.performers].flat().filter(Boolean).flatMap(p => (propre(typeof p === 'string' ? p : p.name) || '').split(/\s*[|•·]\s*/)).filter(n => n && n.length < 60),
    texte: propre([x.genre, x.keywords, texteHtml(x.description)].flat().filter(Boolean).join(' '))?.slice(0, 500) || '',
    organise: propre([x.organizer].flat().map(o => typeof o === 'string' ? o : o?.name).find(Boolean)), prix: cout, billetterie: vente && u && vente.split(/[?#]/)[0].replace(/\/$/, '') === u.replace(/\/$/, '') ? null : vente,
    statut: /Cancel/.test(x.eventStatus) ? 'annule' : /Postpon/.test(x.eventStatus) ? 'reporte' : offres.length && offres.every(o => /SoldOut/.test(o.availability)) || /\b(sold ?out|ausverkauft|uitverkocht|complet)\b/i.test(nom) ? 'complet' : null,
    url: u && new URL(u).host.replace(/^www\./, '') === new URL(url).host.replace(/^www\./, '') ? u : url,
  };
}

// Une boîte ouvre à 23 h, pas à minuit pile : un site qui écrit surtout « 23:00Z » donne l'heure de chez lui, son « Z » est faux.
export function droitHoraire(l) {
  const n = r => l.filter(e => r.test(e.brut?.[0] || '')).length;
  if (!n(/T23:/) || n(/T23:/) < n(/T2[12]:/)) return l;
  return l.map(e => e.brut?.[0] ? { ...e, debut: e.brut[0], fin: e.brut[1] > e.brut[0] ? e.brut[1] : null } : e);
}
// La même chose six fois ou plus, toujours en journée : une exposition, un atelier, un cours. Pas une soirée.
export function sansAttractions(l) {
  const heures = new Map(); for (const e of l) { const k = cle(e.nom); heures.set(k, [...(heures.get(k) || []), e.debut.slice(11, 13) || '99']); }
  return l.filter(e => { const h = heures.get(cle(e.nom)); return h.length < 6 || h.some(x => x >= '18' || x < '06'); });
}

// Un programme mélange tout : on ne garde que les soirées électro. Dans une boîte techno, une soirée sans style écrit prend celui de la maison, et l'appli le dit.
export const PAS_UNE_SOIREE = /\b(flohmarkt|lesung|poetry|quiz|bingo|workshop|kurs|ausstellung|expo|exposition|exhibition|immersive?s?|musical(?! madness)|museum|musee|fuhrung|messe|kongress|conference|konferenz|tagung|casting|(?:floh|weihnachts|platten|vinyl ?)?markt|market|marche|bourse|boxe|kickboxing|urban dance|afterwork|stammtisch|bartresen|reading club|brunch|yoga|kinder|enfants|karaoke|comedy|kabarett|theater|theatre|cinema|kino|film|improv|impro|open mic|tatort|bus|shuttle|gutschein|voucher|membership|abonnement|jahresticket|jahreskarte|saisonkarte|saisonticket|dauerkarte|season (?:ticket|pass)|ganzjahresticket|geschlossene?|gesellschaft|winterschlaf|winterpause|sommerpause|betriebsferien|fermeture|kneipe|bandbewerbungen|^program (?:kantine|saule)|ferme|closed|private|privat|vermietung|location de salle)\b/;
// « 31/12 | NEW YEARS EVE — Club Vaag » : la date et le nom de la boîte sont déjà écrits ailleurs.
export const titre = (n, b) => {
  const t = n.replace(/^(?:\p{L}{2,3}\.?,?\s*)?\d{1,2}\s?[./]\s?\d{1,2}(?:[./]\s?(?:20)?\d\d)?\.?\s*[|:·•–—-]+\s*/u, '').replace(/^\d{1,2}[./]\d{1,2}[./](?:20)?\d\d\s+/, '').replace(/\s+(?:\d{1,2}[./]\d{1,2}[./]|\d{1,2}\.? \p{L}{3,9} )(?:20)?2\d$/u, '').replace(new RegExp(`\\s*[|·•–—-]\\s*${b.nom.replace(/[^\p{L}\p{N} ]/gu, '.')}\\s*$`, 'iu'), '').trim();
  return t.length > 2 ? t : n;
};
export const nomme = (e, b) => !!e.lieu && [b.nom, ...(b.alias || [])].some(n => contient(e.lieu, n));   // la page de la soirée nomme-t-elle cette salle ?
const contient = (a, b) => ` ${cle(a)} `.includes(` ${cle(b)} `) || ` ${cle(b)} `.includes(` ${cle(a)} `);
const AILLEURS = /\b(rock|metal|punk|hip hop|rap|reggae|dancehall|r b|rnb|salsa|bachata|latin|reggaeton|afrobeats?|schlager|disco fox|80er|90er|2000er|80s|90s|annees 80|annees 90|karneval|fasching|fastnacht|weiberfastnacht|ballermann|mallorca|apres ski|comedy|concert|drum bass|drum and bass|dnb|jazz|folk|indie|pop|ska|soul|funk|variete|chanson)\b/;
// « caisse » dans l'annuaire : les soirées de cette boîte qui ne se vendent qu'à l'entrée, d'après elle.
// Est-ce une soirée pour nous, et de quel style ? b : la boîte ou l'orga (genre, styles, « sauf » : noms à écarter, « seulement » : ce que la page doit dire).
export function trie(e, b, maisonDit = 'le club') {
  const t = cle(`${e.nom} ${e.texte}`), maison = classe(b.styles), club = b.genre === 'club';
  if (PAS_UNE_SOIREE.test(cle(e.nom)) || b.sauf && new RegExp(b.sauf).test(cle(e.nom)) || b.seulement && !new RegExp(b.seulement).test(t)) return null;
  let style = sortieElectro(`${e.nom} ${(e.lineup || []).join(' + ')}`, e.texte, { club });
  if (!style && club && !AILLEURS.test(t)) style = { styles: maison.styles, autres: maison.autres, deduit: maisonDit };
  // « séries » : les soirées régulières d'une salle généraliste, dont on connaît le style (« Heat » au Zoom, c'est du hard techno).
  const serie = (!style || style.styles.every(s => s === 'autre')) && Object.keys(b.series || {}).find(s => ` ${cle(e.nom)} `.includes(` ${cle(s)} `));
  if (serie) style = { ...classe(b.series[serie]), deduit: `les autres soirées ${serie}` };
  // Salle généraliste : il faut un style de la liste écrit noir sur blanc, « électronique » ne suffit pas.
  if (!style || !club && style.styles.every(s => s === 'autre')) return null;
  // Salle généraliste dont on ne lit que le texte : un concert de 20 h « aux accents trance » n'est pas une soirée. Il faut le style dans le nom, ou une nuit.
  if (e.ecrit && !club && !stylesDansTexte(e.nom).length && !/\b(rave|after)\b/.test(cle(e.nom)) && !(e.debut.slice(11, 13) >= '21' || e.debut.length > 10 && e.debut.slice(11, 13) < '05')) return null;
  // « 80er / 90er Party » dont un étage passe de la trance, ou une ouverture à 10 h du matin sans rien de techno dans le nom : non.
  const annonce = stylesDansTexte(e.nom).length || /\b(rave|techno|after|afterhour|open air|festival|dayrave|day)\b/.test(cle(e.nom));
  if (!annonce && (!club && AILLEURS.test(cle(e.nom)) || /T(0[89]|1[01]):/.test(e.debut))) return null;
  return style;
}
export function traduis(e, b, place) {
  const style = trie(e, b);
  if (!style) return null;
  // Un orga ou une billetterie annonce aussi ailleurs : si la page donne une autre adresse que la boîte, c'est elle qui compte.
  const pays = codePays(b.pays) || 'FR', memeNom = nomme(e, b);
  const rue = a => cle(a).split(' ').slice(0, 2).join(' '), horsLesMurs = e.lieu && !memeNom && (e.ville && cle(e.ville) !== cle(b.ville) && cle(e.ville) !== cle(place?.ville) || e.adresse && b.adresse && rue(e.adresse) !== rue(b.adresse));
  const chez = horsLesMurs ? { lieu: e.lieu, adresse: e.adresse, ville: e.ville || b.ville, lat: null, lon: null, precision: 'ville' }
    : { lieu: b.nom, adresse: b.adresse || place?.adresse || e.adresse || null, ville: b.ville, dep: b.dep || null, lat: place?.lat ?? null, lon: place?.lon ?? null, precision: place?.precision || 'ville' };
  return {
    nom: titre(e.nom, b), debut: e.debut, fin: e.fin, dep: null, ...chez, ...(e.lieu ? {} : { suppose: true }), pays, ...style, lineup: e.lineup || [], orga: e.orga || [], prix: e.prix, billetterie: e.billetterie || e.vente || null, acces: b.caisse && new RegExp(b.caisse).test(cle(e.nom)) ? 'place' : null, site: e.url, statut: e.statut || (/[-_/](sold-?out|ausverkauft|uitverkocht)\b/i.test(e.url) ? 'complet' : null),
    source: { nom: new URL(e.url).host.replace(/^www\./, ''), url: e.url },
  };
}

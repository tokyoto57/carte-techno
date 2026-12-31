// Comment on entre. Après la fusion, le robot ouvre la page de chaque soirée qui n'a pas de lien de billetterie et note ce qu'elle dit :
// le bouton des billets, « entrée gratuite », « caisse sur place », un prix, « complet ». Rien n'est deviné : pas écrit = pas noté.
// Plus la soirée approche, plus sa page est relue : à chaque passage pour aujourd'hui et demain, une fois par jour dans la semaine, tous les trois jours avant.
import { billetterie, cleBillet, estGuichet, finCalcul, instant, jsonLd, lienOk, nuit, propre, Refus, sansRobot, telecharge, texteHtml, verifieRobots } from './outils.mjs';
import { cle } from '../lib/styles.js';

const HEURE = 36e5, V = 1, ENSEMBLE = 24, BUDGET = 9 * 6e4;
// Des agendas, des réseaux et des sites qui ont leurs propres règles : leur page ne se rouvre pas ici.
const JAMAIS = /(^|\.)(instagram|facebook|fb|tiktok|youtube|linktr|x|twitter|soundcloud|spotify|t)\.(com|me|ee|co|be)$|(^|\.)(oazis\.app|technoairlines\.com|toxicfamily\.de|xceed\.me|goabase\.net|openagenda\.com|sitraka\.lu|hardtours\.de|feierreisen\.de|google\.[a-z.]+|bit\.ly|forms\.gle)$/;
const hote = u => new URL(u).host.replace(/^www\./, '');
const ouvrable = (u, exclues) => lienOk(u) && !JAMAIS.test(hote(u)) && !sansRobot(hote(u)) && !exclues.has(u);

// ---------- Ce que dit une page ----------
const MOTS_BILLET = 'tickets?|ticketshop|ticketverkauf|ticketlink|billets?|billetterie|billeterie|karten|eintrittskarten|vorverkauf|vvk|kaarten|kaartverkoop|voorverkoop|r[ée]serv(?:er|ation|e|ez)|pr[ée]ventes?|pre-?sale|places';
const BOUTON = new RegExp(`(?:^|[^\\p{L}])(?:${MOTS_BILLET})(?:$|[^\\p{L}])|^\\W*(?:buy|buy now|acheter|j['’]ach[èe]te|kaufen|jetzt kaufen|jetzt sichern|koop|bestel(?:len)?|book(?: now)?|get in|order now)\\W*$`, 'iu');
const PAS_BOUTON = /\b(faq|infos?|informations?|swap|resale|revente|weiterverkauf|gewinn\w*|verlos\w*|win|concours|exchange|gift|gutscheine?|cadeau|abo|abonnements?|membership|terms|conditions|agb|refund|r[üu]ckgabe|lost|group|gruppen\w*|my tickets|mes billets|meine tickets|all tickets|alle tickets|toutes?)\b/i;
const VIDE = /\b(sold[- ]?out|ausverkauft|uitverkocht|complet|epuise|épuisé)\b/i;
// Les boutiques intégrées à la page elle-même : elle vend sans lien à suivre.
const BOUTIQUE = /(?:shop\.|cdn\.|widget\.|js\.)?(?:weeztix|eventix|paylogic|vivenu|ticketlodge|stager|yourticketprovider|ticketkantoor|tickettailor|loveyourartist|weezevent|billetweb|pretix|ticketpay|stagedates|stgdts|fourvenues|ticketmatic|tibbaa|chipta|eventsquare|celebratix|ticketbutler)\.[a-z]{2,5}\/[^"']*(?:widget|embed|script|shop|iframe|\.js)|class=["'][^"']*\b(?:add[-_]to[-_]cart|tribe-tickets__(?:form|buy|item)|ticket-?(?:form|widget|selection|shop-?embed))\b|In den Warenkorb|Ajouter au panier|In winkel(?:wagen|mand)/i;

const GENERAL = /\/(clubs?|promoters?|artists?|artiest(?:en)?|venues?|locations?|organi[sz]ers?|veranstalter|o|profiles?|cities|city|search|pages?)\/|^\/(?:\w\w\/)?(?:events?|shop|tickets?|agenda|programm?e?|kalender)?\/?$/i;
const attribut = (a, n) => a.match(new RegExp(`\\b${n}=["']([^"']*)["']`, 'i'))?.[1] || '';
export function ancres(html) {
  return [...String(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(m => ({ ou: m.index, fin: m.index + m[0].length, href: propre(attribut(m[1], 'href')) || '', texte: (texteHtml(m[2]) || propre(attribut(m[1], 'aria-label') || attribut(m[1], 'title') || attribut(m[2], 'alt')) || '').slice(0, 160) }));
}
const absolu = (h, url) => { try { return billetterie(new URL(h, url).href); } catch { return null; } };
const mots = t => cle(t).split(' ').filter(m => m.length > 2 && !/^(the|and|der|die|das|und|les|des|une|het|een|van|von|for|with|feat|pres|presents?|invites?|live|club|party|soiree|nacht|night|20\d\d)$/.test(m));
export const parle = (t, nom) => { const m = mots(nom), z = ` ${cle(t)} `; return m.length ? m.filter(x => z.includes(` ${x} `)).length / m.length : 0; };
const jours = d => { const [a, m, j] = d.slice(0, 10).split('-'); return new RegExp(`${a}[-_/.]?${m}[-_/.]?${j}|${j}[-_/.]?${m}[-_/.]?(?:${a}|${a.slice(2)})(?!\\d)`); };

// Toutes les adresses écrites dans la page, même dans ses scripts : beaucoup de sites modernes y rangent le lien des billets.
const adresses = html => [...new Set(String(html).replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&amp;/g, '&').match(/https?:\/\/[^\s"'<>\\)\]}]+/g) || [])];
// Le lien des billets de cette soirée-là. Plusieurs ventes sur la page : seulement celle qui porte son nom ou sa date.
export function lienBillets(html, url, { nom, debut }) {
  const unique = l => { const m = new Map(l.filter(Boolean).map(u => [cleBillet(u) || u, u])); return m.size === 1 ? [...m.values()][0] : null; };
  const liens = ancres(html).map(a => ({ ...a, u: absolu(a.href, url) })).filter(a => a.u), surs = [...liens.map(a => a.u), ...adresses(html).map(u => absolu(u, url))].filter(u => u && estGuichet(u));
  if (surs.length) return unique(surs) || unique(surs.filter(u => jours(debut).test(u))) || unique(surs.filter(u => parle(u, nom) >= 0.6)) || null;
  const ici = new URL(url), boutons = liens.filter(a => a.texte.length < 48 && BOUTON.test(a.texte) && !PAS_BOUTON.test(a.texte) && !VIDE.test(a.texte) && !/^(mailto|tel|javascript)/i.test(a.href) && !JAMAIS.test(hote(a.u)));
  const dehors = boutons.filter(a => hote(a.u) !== hote(url) && (/ticket|shop|billet/.test(hote(a.u)) || new URL(a.u).search.length > 6 || !GENERAL.test(new URL(a.u).pathname)));
  if (dehors.length) return unique(dehors.map(a => a.u)) || unique(dehors.filter(a => jours(debut).test(a.u) || parle(a.u, nom) >= 0.6).map(a => a.u));
  // Vendu sur le site lui-même, à une autre adresse : elle doit parler de cette soirée, sinon c'est le menu.
  const dedans = boutons.filter(a => a.u.split('#')[0] !== url.split('#')[0] && new URL(a.u).pathname !== ici.pathname && /ticket|shop|billet|reserv|checkout|order|kauf|vente/i.test(a.u) && (jours(debut).test(a.u) || parle(a.u, nom) >= 0.6 || /[/=](?:\d{4,}|[0-9a-f-]{16,})(?:[/?&]|$)/.test(a.u)));
  return unique(dedans.map(a => a.u));
}

// Les fiches schema.org de cette soirée-là, telles qu'écrites.
function fichesLd(html, debut) {
  const l = [], jour = debut.slice(0, 10), visite = (x, n) => {
    if (!x || typeof x !== 'object' || n > 4) return;
    if (Array.isArray(x)) return x.forEach(y => visite(y, n + 1));
    if (/Event|Festival/.test([x['@type']].flat().join()) && x.startDate) { if (String(x.startDate).slice(0, 10) === jour || Math.abs(Date.parse(x.startDate) - instant(debut)) < 15 * HEURE) l.push(x); return; }
    for (const c of ['itemListElement', 'item', 'event', 'events', 'subEvent', 'mainEntity', '@graph', 'hasPart']) visite(x[c], n + 1);
  };
  visite(jsonLd(html), 0);
  return l;
}

// Le texte qui parle de cette soirée : à partir de son nom, sans la suite (« autres soirées », pied de page).
const SUITE = /\b(weitere (?:veranstaltungen|events|termine)|andere (?:events|evenementen)|more events|other events|related events|upcoming events|n[äa]chste (?:events|veranstaltungen)|kommende (?:events|veranstaltungen)|[ée]v[ée]nements similaires|autres [ée]v[ée]nements|[àa] venir|vous aimerez|das könnte dich|you may also like|ook interessant|meer (?:events|agenda))\b/i, PIED = /\b(newsletter|cookies?|datenschutz|impressum|mentions l[ée]gales)\b/i;
export function texteDe(html, nom, taille = 5000) {
  const t = texteHtml(String(html).replace(/<(nav|footer)\b[\s\S]*?<\/\1>/gi, ' ')), m = mots(nom);
  const plat = Array.from(t, c => c.length > 1 ? c : (c.normalize('NFD')[0] || c).toLowerCase()).join('');   // même longueur que le texte
  const ici = Math.max(-1, ...[...m].sort((a, b) => b.length - a.length).slice(0, 1).map(x => plat.indexOf(x)));
  const de = Math.max(0, ici - 200), morceau = t.slice(de, de + taille), apres = Math.max(0, ici) - de + 40, coupe = (r, depuis) => { const n = morceau.slice(depuis).search(r); return n < 0 ? morceau.length : depuis + n; };
  return morceau.slice(0, Math.min(coupe(SUITE, apres), coupe(PIED, apres + 400)));
}

const GRATUIT = /(.{0,24})\b(free (?:entry|entrance|admission|access|party|rave)|(?:entry|entrance|admission)(?: is|:)? free|eintritt(?: ist)?\s*[:–-]?\s*(?:frei|kostenlos|umsonst)|freier eintritt|kostenloser eintritt|entr[ée]e(?: est)?\s*[:–-]?\s*(?:libre|gratuite?|offerte)|acc[èe]s\s*[:–-]?\s*(?:libre|gratuit)|(?:soir[ée]e|[ée]v[ée]nement|concert|festival|tarif|prix)\s*[:–-]?\s*gratuite?|(?:entree|toegang)(?: is)?\s*[:–-]?\s*(?:gratis|vrij)|gratis (?:entree|toegang|eintritt|entry)|vrije toegang|(?:gratuite?|gratis|free|frei|kostenlos)(?=\s+(?:avant|jusqu|before|until|till|bis|vor|voor|tot)\b))(.{0,60})/iu;
const AVANT = /^\W{0,4}(?:bis|until|till|before|avant|jusqu['’]?\s?(?:à|au)?|vor|tot|voor)\s+(?:le |la |um )?(minuit|midnight|mitternacht|middernacht|\d{1,2})(?:\s*[:h.]\s*(\d{2}))?\s*(uhr|h|am|pm|u\b|heures?)?/i;
const SAUF = /^\W{0,3}(?:for|für|fur|pour|mit|with|avec|if|wenn|si|voor|only|nur|en échange|to|au vestiaire|parking)\b/i, NIE = /(?:\bno|\bkein(?:en)?|\bpas d['’e]|\bnot|\bwin|gewinn\w*|verlos\w*|chance\w*|sans|geen|before|nach|after|vestiaire|garderobe|parking|navette|shuttle|wasser|water|eau)\W*$/i;
// « Entrée gratuite », ou seulement « avant 23 h » : la condition est gardée telle quelle.
export function gratuite(texte) {
  const m = String(texte || '').match(GRATUIT);
  if (!m || NIE.test(m[1]) || SAUF.test(m[3]) && !AVANT.test(m[3])) return null;
  const a = m[3].match(AVANT);
  if (!a) return { gratuit: true };
  if (/^m/i.test(a[1])) return { avant: 'minuit' };
  let h = +a[1]; if (/pm/i.test(a[3] || '') && h < 12) h += 12; if (h === 24 || h === 0) return { avant: 'minuit' };
  return h > 24 ? { gratuit: true } : { avant: `${h} h${a[2] && a[2] !== '00' ? ' ' + a[2] : ''}` };
}
const SUR_PLACE = /\b(?:abendkasse|tageskasse|(?:tickets?|entry|entrance|\d\s?€|€\s?\d+)[^.!?]{0,24} at the door|door ?(?:sales?|tickets?|only|price)|pay at the door|(?:billets?|billetterie|ventes?|caisse|paiement|r[èe]glement|entr[ée]e|tarifs?|prix|places?)[^.€\d]{0,24} sur place|sur place\s*[:=–-]?\s*\d{1,3}\s?(?:€|euros?)|caisse du soir|(?:paiement|billets?|caisse) (?:à|a) l['’]entr[ée]e|deurverkoop|(?:tickets?|kaarten) aan de (?:deur|kassa)|kein(?:en)? (?:vorverkauf|vvk)|no pre-?sales?|pas de pr[ée]ventes?|sans pr[ée]vente|geen voorverkoop)\b|\d\s?(?:€|euros?)\s*\(?\s*sur place\b/i;
const LIBRE = /\b(spendenbasis|spendeneintritt|(?:gegen|auf) spende|by donation|donation[- ]based|prix libre|participation libre|vrije (?:gift|bijdrage))\b/i;   // on donne ce qu'on veut
const RIEN_SUR_PLACE = /\b(keine abendkasse|no (?:tickets at the door|door ?sales?)|(?:pas de|aucune) (?:vente|billetterie|caisse)(?: de billets)? sur place|geen deurverkoop|no door)\b/i;
const MONTANT = '(\\d{1,3}(?:[.,]\\d{1,2})?)', DEVISE = '(€|eur(?:o|os)?\\b|chf\\b|sfr\\b|fr\\.)';
const PRIX = new RegExp(`\\b(eintritt|abendkasse|ak|kasse|entr[ée]e|sur place|tarifs?|prix|paf|door|entry|entrance|admission|toegang|entree|vvk|vorverkauf|pr[ée]ventes?|pre-?sale|early bird|regular|tickets?|billets?|dès|ab)\\b[^\\d€]{0,26}(?:${DEVISE}\\s?${MONTANT}|${MONTANT}\\s?(?:,-|\\.-|\\.–)?\\s?${DEVISE})`, 'giu');
// Les prix écrits à côté d'un mot qui dit que c'est l'entrée. Renvoie le plus bas et la devise.
export function prixEcrit(texte) {
  const l = [...String(texte || '').matchAll(PRIX)].filter(m => !/^.{0,18}\b(?:sold ?out|ausverkauft|uitverkocht|épuisée?s?|epuise)/i.test(texte.slice(m.index + m[0].length, m.index + m[0].length + 34))).map(m => ({ n: +(m[3] || m[4]).replace(',', '.'), d: /chf|fr/i.test(m[2] || m[5]) ? 'CHF' : '€' })).filter(x => x.n >= 1 && x.n <= 250);
  if (!l.length || new Set(l.map(x => x.d)).size > 1) return null;
  const bas = Math.min(...l.map(x => x.n)), seul = l.every(x => x.n === bas), t = `${Number.isInteger(bas) ? bas : bas.toFixed(2).replace('.', ',')} ${l[0].d}`;
  return seul ? t : `À partir de ${t}`;
}

// Tout ce qu'on tire de la page d'une seule soirée.
export function litPage(html, url, s) {
  const r = {}, texte = texteDe(html, s.nom), ld = fichesLd(html, s.debut), offres = ld.flatMap(x => [x.offers].flat()).flatMap(o => o?.offers ? [o.offers].flat() : [o]).filter(o => o && typeof o === 'object');
  const ventes = offres.map(o => o.url && absolu(o.url, url)).filter(u => u && !JAMAIS.test(hote(u)));
  r.vente = lienBillets(html, url, s) || (new Set(ventes).size === 1 && hote(ventes[0]) !== hote(url) && new URL(ventes[0]).pathname.length > 1 ? ventes[0] : null);
  const enStock = offres.some(o => /InStock|LimitedAvailability|PreSale|PreOrder/.test(o.availability)) && offres.some(o => +(o.price ?? o.lowPrice) > 0);
  const libre = ld.some(x => x.isAccessibleForFree === true) ? { gratuit: true } : gratuite(texte) || gratuite(s.nom);
  if (libre?.gratuit) r.acces = 'libre'; else if (libre?.avant) r.avant = libre.avant;
  if (!r.acces && SUR_PLACE.test(texte) && !RIEN_SUR_PLACE.test(texte)) r.acces = 'place';
  if (!r.vente && r.acces !== 'libre' && (BOUTIQUE.test(html) || enStock || /\/tickets?\/[^/]{4,}/.test(new URL(url).pathname))) r.surPage = true;   // la page vend elle-même
  if (RIEN_SUR_PLACE.test(texte)) r.enLigne = true;
  if (r.acces !== 'libre') r.prix = prixEcrit(texte);
  if (LIBRE.test(texte) && r.acces !== 'libre') { r.acces = 'place'; r.prix = `Prix libre${r.prix ? `, ${r.prix.replace(/^À partir de /, '')} minimum` : ''}`; }
  const boutons = ancres(html).filter(a => a.texte.length < 48 && (BOUTON.test(a.texte) || VIDE.test(a.texte)));
  if (offres.length && offres.every(o => /SoldOut/.test(o.availability)) || !r.vente && boutons.length === 1 && /^\W*(?:sold[- ]?out|ausverkauft|uitverkocht|complet)\W*$/i.test(boutons[0].texte) || VIDE.test(texteHtml(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]))) r.complet = true;
  else if (offres.some(o => /InStock|LimitedAvailability/.test(o.availability))) r.stock = true;
  return Object.fromEntries(Object.entries(r).filter(([, x]) => x));
}

// Sur un programme qui liste plusieurs soirées : la page à elle, ou directement son lien de billets.
export function pageDeLaSoiree(html, url, s) {
  const ici = url.split('#')[0].replace(/\/$/, ''), l = new Map(), toutes = ancres(html);
  for (const a of toutes) {
    const u = absolu(a.href, url); if (!u || u.split('#')[0].replace(/\/$/, '') === ici || new URL(u).pathname.length < 3 || /\.(jpe?g|png|webp|pdf|ics)$/i.test(new URL(u).pathname)) continue;
    const note = Math.max(parle(a.texte, s.nom), parle(decodeURIComponent(new URL(u).pathname).replace(/[-_/.]/g, ' '), s.nom)) + (jours(s.debut).test(u) ? 0.3 : 0);
    if (note >= 0.6 && (hote(u) === hote(url) || estGuichet(u))) l.set(u, Math.max(note, l.get(u) || 0));
  }
  const tri = [...l].sort((a, b) => b[1] - a[1]);
  if (!tri.length || tri[1] && tri[1][1] === tri[0][1] && !(jours(s.debut).test(tri[0][0]) && !jours(s.debut).test(tri[1][0]))) return null;   // deux aussi bonnes : on ne choisit pas au hasard
  return tri[0][0];
}

// Une liste où chaque soirée est suivie de son bouton : le texte entre deux boutons dit à qui est le second. « parmi » : les soirées connues de cette page.
export function venteDansListe(html, url, s, parmi = [s]) {
  const l = ancres(html).map(a => ({ ...a, u: absolu(a.href, url) })).filter(a => a.u && (estGuichet(a.u) || hote(a.u) !== hote(url) && a.texte.length < 48 && BOUTON.test(a.texte) && !PAS_BOUTON.test(a.texte) && !JAMAIS.test(hote(a.u)))), bons = new Map();
  let avant = 0, ordre = null;
  for (const a of l) {
    const t = texteHtml(html.slice(Math.max(avant, a.ou - 9000), a.fin)); avant = a.fin;
    ordre ??= parmi.some(p => parle(t, p.nom) >= 0.75);   // le bouton vient-il après le nom, ou avant ?
    if (parle(t, s.nom) >= 0.75 && (ordre || jours(s.debut).test(a.u) || parle(a.u, s.nom) >= 0.34)) bons.set(cleBillet(a.u) || a.u, a.u);
  }
  return bons.size === 1 ? [...bons.values()][0] : null;
}

// De quoi comprendre, dans le cache, pourquoi une page n'a rien donné.
const indices = (html, url, s) => {
  const t = texteDe(html, s.nom), l = ancres(html).filter(a => a.texte.length < 60 && (BOUTON.test(a.texte) || /ticket|billet|shop|vente/i.test(a.href))).slice(0, 7).map(a => `${a.texte.slice(0, 40)} → ${a.href.slice(0, 130)}`);
  const m = [...t.matchAll(/.{0,50}\b(?:ticket|billet|eintritt|entr[ée]e|entry|abendkasse|vvk|kasse|prix|preis|tarif|€|chf|free|gratis|gratuit|frei)\b.{0,70}/gi)].slice(0, 4).map(x => x[0]);
  return { l, m, s: [...new Set(adresses(html).filter(u => /ticket|shop|billet|weez|eventix|paylogic|vivenu|stager/i.test(u) && !/\.(css|png|jpe?g|svg|woff2?)/.test(u)))].slice(0, 5).map(u => u.slice(0, 130)) };
};

// ---------- Le passage ----------
// À quel âge une page est à relire, selon le temps qui reste avant la soirée.
export const perime = (s, maintenant = Date.now()) => { const h = (instant(s.debut) - maintenant) / HEURE; return h < 40 ? 3 * HEURE : h < 8 * 24 ? 20 * HEURE : 68 * HEURE; };

export async function completeBillets(soirees, cache = {}, { exclues = new Set(), maintenant = Date.now(), budget = BUDGET, essai = false, lire = telecharge, robots = verifieRobots } = {}) {
  const depart = Date.now(), notes = {}, files = new Map(), pages = new Map(), partage = new Map();   // partage : page → les soirées qu'elle annonce
  const choix = s => [s.site, ...s.sources.map(x => x.url)].filter(u => u && ouvrable(u, exclues));
  for (const s of soirees) for (const u of new Set(choix(s))) partage.set(u, [...(partage.get(u) || []), s]);
  for (const s of soirees) {
    if (s.statut === 'annule' || finCalcul(s) < maintenant) continue;
    const presse = instant(s.debut) - maintenant < 40 * HEURE;
    // Une soirée qui a déjà son lien n'est rouverte que la veille et le jour même, pour savoir si c'est complet : le vendeur s'il l'accepte, sinon la page officielle.
    const l = (s.billetterie || s.guichet) ? presse ? [...(s.billetterie && /(^|\.)(stagedates|stgdts)\.com$/.test(hote(s.billetterie)) ? [s.billetterie] : []), ...(s.site ? choix({ site: s.site, sources: [] }) : [])] : [] : choix(s);
    if (!l.length) continue;
    const avant = cache[s.id];
    if (avant) notes[s.id] = avant;
    if (avant?.v === V && avant.u === l[0] && maintenant - Math.max(avant.lu, avant.essai || 0) < (avant.non ? 68 * HEURE : perime(s, maintenant))) continue;   // « non » : le site refuse, on n'insiste pas
    files.set(hote(l[0]), [...(files.get(hote(l[0])) || []), { s, u: l[0], suite: l.slice(1) }]);
  }
  const page = async u => {
    if (!pages.has(u)) pages.set(u, (async () => { await robots(u); return lire(u, { type: 'texte', essais: 1, delai: 12000 }); })());
    return pages.get(u);
  };
  let lues = 0, ratees = 0;
  const file = [...files.values()].sort((a, b) => b.length - a.length), ouvrier = async () => {
    for (let l; (l = file.shift());) for (const { s, u } of l.sort((a, b) => a.s.debut.localeCompare(b.s.debut))) {
      if (Date.now() - depart > budget) return;
      try {
        let html = await page(u), r, ou = u;
        const parmi = partage.get(u) || [s], chemin = new URL(u).pathname, titres = texteHtml(html.match(/<(title|h1|h2)\b[^>]*>[\s\S]*?<\/\1>/gi)?.join(' ') || '');
        const seule = u === s.billetterie || parmi.length === 1 && chemin.length > 1 && (jours(s.debut).test(u) || parle(chemin.replace(/[-_/.]/g, ' '), s.nom) >= 0.5 || parle(titres, s.nom) >= 0.5);
        if (seule) r = litPage(html, u, s);
        else {
          const dansListe = venteDansListe(html, u, s, parmi), sienne = pageDeLaSoiree(html, u, s);
          if (sienne && estGuichet(sienne)) r = { vente: sienne };
          else if (sienne) { html = await page(sienne); ou = sienne; r = { ...litPage(html, sienne, s), page: sienne }; if (dansListe) r.vente ||= dansListe; }
          else r = dansListe ? { vente: dansListe } : { programme: true };
        }
        lues++;
        notes[s.id] = { v: V, u, lu: Date.now(), ...r, ...(r.vente || r.surPage || r.acces ? {} : { i: indices(html, ou, s) }) };
      } catch (e) { ratees++; notes[s.id] = { ...notes[s.id], v: V, u, lu: notes[s.id]?.lu || 0, essai: Date.now(), ...(e instanceof Refus && { non: true }), souci: e.message }; }
    }
  };
  await Promise.all(Array.from({ length: ENSEMBLE }, ouvrier));
  const faits = applique(essai ? structuredClone(soirees) : soirees, notes);   // « essai » : noté dans le cache, pas encore montré
  console.log(`· billets : ${lues} pages lues, ${ratees} ratées, ${file.length} sites remis au prochain passage. ${faits.vente} liens trouvés, ${faits.libre} entrées gratuites, ${faits.place} caisses sur place, ${faits.complet} complets, ${faits.rien} pages qui ne disent rien. ${Math.round((Date.now() - depart) / 1000)} s`);
  return notes;
}

// Le même lien sur les pages de soirées de nuits différentes n'est pas les billets de l'une d'elles : une soirée précise, c'est un bandeau, on l'oublie ; sinon c'est la boutique du site, où la chercher dans la liste.
export function applique(soirees, notes) {
  const nuits = new Map(), faits = { vente: 0, libre: 0, place: 0, complet: 0, rien: 0 };
  for (const s of soirees) { const v = notes[s.id]?.vente; if (v) { const k = cleBillet(v) || v; nuits.set(k, (nuits.get(k) || new Set()).add(nuit(s))); } }
  for (const s of soirees) {
    if (/gratuit/i.test(s.prix || '') && !/avant|jusqu/i.test(s.prix) || !s.billetterie && !s.guichet && gratuite(s.nom)?.gratuit) { s.acces = 'libre'; s.prix ||= 'Gratuit'; }
    const r = notes[s.id];
    if (!r || !r.lu) continue;
    const seule = r.vente && nuits.get(cleBillet(r.vente) || r.vente).size === 1, vente = seule ? r.vente : null, boutique = r.vente && !seule && !estGuichet(r.vente) ? r.vente : null;
    if (r.page) s.site = r.page;
    if (!s.billetterie && !s.guichet) {
      if (vente) { s.billetterie = vente; faits.vente++; } else if (r.surPage) { s.billetterie = r.page || r.u; faits.vente++; } else if (boutique) { s.guichet = boutique; faits.vente++; }
      if (s.billetterie || s.guichet) delete s.acces; else if (r.acces) { s.acces = r.acces; faits[r.acces]++; } else if (!r.programme && !s.acces) { s.acces = 'rien'; faits.rien++; }
    }
    if (s.acces === 'libre') s.prix ||= 'Gratuit';
    if (r.avant && !s.prix) s.prix = `Gratuit avant ${r.avant}${r.prix ? `, puis ${r.prix.replace(/^À partir de /, '')}` : ''}`;
    if (r.prix) s.prix ||= r.prix;
    if (r.enLigne && s.billetterie) s.enLigne = true;
    if (r.complet && !s.statut) { s.statut = 'complet'; faits.complet++; }
    if (s.billetterie && r.stock && !r.complet && !s.statut) s.enVente = new Date(r.lu).toISOString();   // la page dit qu'il reste des places
  }
  return faits;
}

// Une annonce écrite à la main (Goabase) : le tarif d'un côté, le texte de l'autre. Les liens y sont en clair.
export function entreeEcrite(tarif, texte, { nom, debut }) {
  const t = String(tarif || ''), tout = `${t}\n${texte || ''}`, r = {};
  const liens = [...tout.matchAll(/https?:\/\/[^\s"'<>)\]]+/g)].map(m => ({ u: billetterie(m[0].replace(/[.,;:!]+$/, '')), avant: tout.slice(Math.max(0, m.index - 60), m.index), tarif: m.index < t.length })).filter(x => x.u && !JAMAIS.test(hote(x.u)));
  const bons = [...new Set(liens.filter(x => estGuichet(x.u) || (x.tarif || BOUTON.test(x.avant)) && !/mixcloud|bandcamp|beatport|maps|whatsapp|telegram|discord/.test(x.u)).map(x => x.u))];
  if (bons.length === 1) r.vente = bons[0];
  const libre = gratuite(t) || gratuite(tout) || gratuite(nom) || (/^\W*(free|frei|gratis|gratuit|umsonst|kostenlos|0\s?€?)\W*$/i.test(t) ? { gratuit: true } : null);
  if (libre?.gratuit) return { ...r, acces: 'libre', prix: 'Gratuit' };
  if (SUR_PLACE.test(tout) && !RIEN_SUR_PLACE.test(tout)) r.acces = 'place';
  const p = prixEcrit(t) || prixEcrit(`Eintritt: ${t}`) || prixEcrit(tout);
  if (LIBRE.test(tout)) { r.acces = 'place'; r.prix = `Prix libre${p ? `, ${p.replace(/^À partir de /, '')} minimum` : ''}`; } else if (p) r.prix = p;
  if (libre?.avant) r.prix = `Gratuit avant ${libre.avant}${p ? `, puis ${p.replace(/^À partir de /, '')}` : ''}`;
  return r;
}

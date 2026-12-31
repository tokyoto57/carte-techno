// Comment on entre. Après la fusion, le robot ouvre la page de chaque soirée qui n'a pas de lien de billetterie et note ce qu'elle dit :
// le bouton des billets, « entrée gratuite », « caisse sur place », un prix, « complet ». Rien n'est deviné : pas écrit = pas noté.
// Plus la soirée approche, plus sa page est relue : à chaque passage pour aujourd'hui et demain, une fois par jour dans la semaine, tous les trois jours avant.
import { billetterie, cleBillet, estGuichet, finCalcul, instant, jsonLd, lienOk, nuit, propre, Refus, sansRobot, telecharge, texteHtml, verifieRobots } from './outils.mjs';
import { cle } from '../lib/styles.js';
import { joursEcrits } from './date-ecrite.mjs';

const HEURE = 36e5, V = 6, ENSEMBLE = 24, BUDGET = 9 * 6e4;
// Des agendas et des réseaux : ils ne vendent rien.
const PAS_VENDEUR = /(^|\.)(partyflock|djguide|harderdates|songkick|bandsintown|festivalinfo|harderstylemap|raveparty|myspreadshop|myshopify|mixcloud|bandcamp|beatport|discord|telegram|whatsapp)\.[a-z]+$|(^|\.)(oazis\.app|technoairlines\.com|toxicfamily\.de|goabase\.net|openagenda\.com|sitraka\.lu|hardtours\.de|feierreisen\.de|google\.[a-z.]+|forms\.gle|(instagram|facebook|fb|tiktok|youtube|linktr|x|twitter|soundcloud|spotify|t)\.(com|me|ee|co|be))$/;
// Ceux-là, et ceux qui ont leurs propres règles : leur page ne se rouvre pas ici.
const JAMAIS = /(^|\.)(xceed\.me|bit\.ly)$/;
const hote = u => new URL(u).host.replace(/^www\./, '');
const ouvrable = (u, exclues) => lienOk(u) && !JAMAIS.test(hote(u)) && !PAS_VENDEUR.test(hote(u)) && !sansRobot(hote(u)) && !exclues.has(u);

// ---------- Ce que dit une page ----------
const MOTS_BILLET = 'tickets?|ticketshop|ticketverkauf|ticketlink|billets?|billetterie|billeterie|karten|eintrittskarten|vorverkauf|vvk|kaarten|kaartverkoop|voorverkoop|r[ée]serv(?:er|ation|e|ez)|pr[ée]ventes?|pre-?sale|places';
const BOUTON = new RegExp(`(?:^|[^\\p{L}])(?:${MOTS_BILLET})(?:$|[^\\p{L}])|^\\W*(?:buy|buy now|acheter|j['’]ach[èe]te|kaufen|jetzt kaufen|jetzt sichern|koop|bestel(?:len)?|book(?: now)?|get in|order now)\\W*$`, 'iu');
const PAS_BOUTON = /\b(faq|infos?|informations?|swap|resale|revente|weiterverkauf|gewinn\w*|verlos\w*|win|concours|exchange|gift|gutscheine?|cadeau|abo|abonnements?|membership|terms|conditions|agb|refund|r[üu]ckgabe|lost|group|gruppen\w*|my tickets|mes billets|meine tickets|all tickets|alle tickets|toutes?)\b/i;
const bouton = t => t.length < 48 && BOUTON.test(t) && !PAS_BOUTON.test(t.replace(/\binfos?\s*(?:&|\+|\/|und|and|et)\s*|\s*(?:&|\+|\/|und|and|et)\s*infos?\b/gi, ' ')) && !VIDE.test(t);   // « Tickets & Info » en est un, « Ticket information » non
const VIDE = /\b(sold[- ]?out|ausverkauft|uitverkocht|complet|epuise|épuisé)\b/i;
// Les boutiques intégrées à la page elle-même : elle vend sans lien à suivre.
const BOUTIQUE = /(?:shop\.|cdn\.|widget\.|js\.)?(?:weeztix|eventix|paylogic|vivenu|ticketlodge|stager|yourticketprovider|ticketkantoor|tickettailor|loveyourartist|weezevent|billetweb|pretix|ticketpay|stagedates|stgdts|fourvenues|ticketmatic|tibbaa|chipta|eventsquare|celebratix|ticketbutler)\.[a-z]{2,5}\/[^"']*(?:widget|embed|script|shop|iframe|\.js)|class=["'][^"']*\b(?:add[-_]to[-_]cart|tribe-tickets__(?:form|buy|item)|ticket-?(?:form|widget|selection|shop-?embed))\b|pretixpresale|In den Warenkorb|Ajouter au panier|In winkel(?:wagen|mand)/i;

const GENERAL = /\/(clubs?|promoters?|artists?|artiest(?:en)?|venues?|locations?|organi[sz]ers?|veranstalter|o|profiles?|cities|city|search|categor(?:y|ies))\/|^\/(?:\w\w\/)?(?:events?|shop|tickets?|agenda|programm?e?|kalender|produkte|products|produits)?\/?$/i;
const attribut = (a, n) => a.match(new RegExp(`\\b${n}=["']([^"']*)["']`, 'i'))?.[1] || '';
export function ancres(html) {
  return [...String(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)].map(m => ({ ou: m.index, fin: m.index + m[0].length, href: propre(attribut(m[1], 'href')) || '', texte: (texteHtml(m[2]) || propre(attribut(m[1], 'aria-label') || attribut(m[1], 'title') || attribut(m[2], 'alt')) || '').slice(0, 160) }));
}
const absolu = (h, url) => { try { return /^(mailto|tel|javascript|#)/i.test(h) ? null : billetterie(new URL(h, url).href); } catch { return null; } };
const nue = u => u.split('#')[0].replace(/\/$/, '');   // sans ancre : « /soiree/#tickets » est la même page
const mots = t => prepare(String(t || '')).split(' ').filter(m => m.length > 2 && !/^(the|and|der|die|das|und|les|des|une|het|een|van|von|for|with|feat|pres|presents?|invites?|live|club|party|soiree|nacht|night|20\d\d)$/.test(m));
// Les mêmes morceaux de page sont comparés à des dizaines de noms : on ne les prépare qu'une fois.
const memo = f => { const m = new Map(); return t => { let r = m.get(t); if (r === undefined) { if (m.size > 2e4) m.clear(); m.set(t, r = f(t)); } return r; }; };
const prepare = memo(t => ` ${cle(t)} `), datesDe = memo(joursEcrits);
export const parle = (t, nom) => { const m = mots(nom), z = prepare(String(t || '')); return m.length ? m.filter(x => z.includes(` ${x} `)).length / m.length : 0; };
// Ce que l'adresse dit de la soirée, sans le nom du site : « soenda.net/tickets » ne parle pas de « Soenda presents… ».
const chemin = u => { const x = new URL(u); let c = x.pathname + ' ' + x.search; try { c = decodeURIComponent(c); } catch { /* mal codée */ } return c.replace(/[-_/.?=&+]/g, ' '); };
const parleAdresse = (u, nom) => { const h = cle(new URL(u).host.replace(/[.-]/g, ' ')), m = mots(nom).filter(x => !h.split(' ').includes(x)); return m.length ? m.filter(x => ` ${cle(chemin(u))} `.includes(` ${x} `)).length / m.length : 0; };
const jours = d => { const [a, m, j] = d.slice(0, 10).split('-'); return new RegExp(`${a}[-_/.]?${m}[-_/.]?${j}|${j}[-_/.]?${m}[-_/.]?(?:${a}|${a.slice(2)})(?!\\d)`); };
// Tous les jours que couvre une soirée, écrits « 01-16 » : celui où elle commence, la veille au soir si elle ouvre après minuit, ceux d'un festival.
const joursDe = s => { const l = new Set([s.debut.slice(5, 10), nuit(s).slice(5)]); if (s.fin) for (let t = Date.parse(nuit(s)), f = Date.parse(s.fin.slice(0, 10)), n = 0; t <= f && n < 12; t += 864e5, n++) l.add(new Date(t).toISOString().slice(5, 10)); return l; };
// Une date complète dans l'adresse, et ce n'est pas la sienne : les billets d'une autre soirée.
const autreJour = (u, s) => { const m = u.match(/(?:^|[^\d])(20\d\d)[-_]?(0[1-9]|1[0-2])[-_]?([0-2]\d|3[01])(?!\d)/); return !!m && !joursDe(s).has(`${m[2]}-${m[3]}`); };

// Une adresse qui mène à une boutique entière (celle d'une boîte, d'un collectif), pas à une soirée.
const LISTES = /^(agenda\.paylogic\.com\/|[\w-]+\.stager\.co\/shop\/[\w-]+\/?$|(www\.)?eventim-light\.com\/\w\w\/a\/\w+\/?$|(www\.)?infomaniak\.events\/([\w-]+\/)?shop\/[^/]+\/?$|[\w.-]+\.bookzuck\.com\/ticket-client\/?$|([\w-]+\.)?(ra\.co|shotgun\.live)\/(\w\w\/)?(clubs|promoters|venues)\/)/i;
const estBoutique = u => { const x = new URL(u); return LISTES.test(x.host + x.pathname) || GENERAL.test(x.pathname) && x.search.length < 7; };
// Un site de billets connu : son accueil ou la page d'un lieu y est une boutique. Un site inconnu, non.
const VENDEUR = /ticket|billet|paylogic|weeztix|eventix|stager|eventim|infomaniak|utick|reservix|^ra\.co|shotgun|xceed|dice\.fm|stagedates|stgdts|fourvenues|celebratix|eventbrite|eventfrog|petzi|vivenu|pretix|weezevent|helloasso|bookzuck|universe|ditix|yurplan|dasviertel/i;
// L'adresse d'une seule soirée chez un vendeur : la même sur les pages de plusieurs soirées, c'est un bandeau publicitaire.
const UNE_SEULE = /shotgun\.live\/.*(events|festivals)\/|(stagedates|stgdts)\.com\/(events\/|\d)|xceed\.me\/.*\/event\/|ra\.co\/events\/|eventbrite\.|eventfrog\.|\.ticket\.io\/\w{6,}|petzi\.ch|tixforgigs|rausgegangen\.de\/(events|tickets)\/|\/(event|events|e|tickets)\/[^/]*(\d{4,}|-\w+-\w+)/i;

// ---------- La page en arbre : quel bouton est dans le cadre de quelle soirée ----------
const SEULES = /^(area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/;
const sansDecor = html => String(html).replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|template|nav|footer)(?=[\s>])[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<img\b(?:"[^"]*"|'[^']*'|[^>"'])*?\balt=(?:"([^"]{4,140})"|'([^']{4,140})')(?:"[^"]*"|'[^']*'|[^>"'])*>/gi, (_, a, b) => ` <i>${(a || b).replace(/[<>]/g, ' ')}</i> `);   // une affiche sans texte dessous : son texte de remplacement donne le nom
function arbre(html) {
  const racine = { nom: '', de: 0, fin: html.length, enfants: [], pere: null }; let ici = racine;
  for (const m of html.matchAll(/<(\/?)([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>/gi)) {
    const nom = m[2].toLowerCase(), apres = m.index + m[0].length;
    if (m[1]) { let x = ici; while (x.pere && x.nom !== nom) x = x.pere; if (!x.pere) continue; for (let y = ici; y !== x; y = y.pere) y.fin = m.index; x.fin = apres; ici = x.pere; continue; }
    const x = { nom, de: m.index, fin: html.length, enfants: [], pere: ici }; ici.enfants.push(x);
    if (SEULES.test(nom) || m[3].endsWith('/')) x.fin = apres; else ici = x;
  }
  return racine;
}
const vues = new Map();   // une page de programme sert à toutes ses soirées : découpée une seule fois
function decoupe(html) {
  if (vues.has(html)) return vues.get(html);
  const corps = sansDecor(html), textes = new Map(), v = { corps, racine: arbre(corps), texte: n => { if (!textes.has(n)) textes.set(n, n.fin - n.de > 6e4 ? null : texteHtml(corps.slice(n.de, n.fin))); return textes.get(n); } };
  if (vues.size > 40) vues.delete(vues.keys().next().value);
  vues.set(html, v);
  return v;
}
const autour = (racine, de, fin) => { const l = [racine]; for (let x = racine; (x = x.enfants.find(e => e.de <= de && e.fin >= fin));) l.unshift(x); return l; };   // du plus petit cadre à la page entière

// Ce morceau de page parle-t-il de cette soirée, et d'elle seule ?
export function sienne(t, s, parmi = [s]) {
  if (!t || t.length > 1800 || parle(t, s.nom) < 0.75) return false;
  const d = datesDe(t), siens = joursDe(s);
  if (d.size && (![...d].some(j => siens.has(j)) || [...d].filter(j => !siens.has(j)).length > 1)) return false;
  if (!d.size && mots(s.nom).length < 2) return false;   // « RAW » sans date : trop peu pour être sûr
  return !parmi.some(p => p.id !== s.id && parle(t, p.nom) >= 0.75 && (parle(s.nom, p.nom) < 0.75 || !d.size));
}

// Les boutons et liens de billets d'une page. « precis » : vers une seule soirée ; sinon vers une boutique.
function liensDeVente(corps, url, s) {
  return ancres(corps).map(a => ({ ...a, u: absolu(a.href, url) })).filter(a => a.u && nue(a.u) !== nue(url) && !PAS_VENDEUR.test(hote(a.u))).flatMap(a => {
    if (estGuichet(a.u)) return a.texte.length < 48 && PAS_BOUTON.test(a.texte) && !bouton(a.texte) ? [] : [{ ...a, precis: !LISTES.test(new URL(a.u).host + new URL(a.u).pathname) }];
    if (!bouton(a.texte)) return [];
    if (hote(a.u) !== hote(url)) return !estBoutique(a.u) || parleAdresse(a.u, s.nom) >= 0.6 ? [{ ...a, precis: true }] : VENDEUR.test(hote(a.u).split('.').slice(-2).join('.')) || /^(tickets?|shop|billetterie|ticketing|kassa)\./.test(hote(a.u)) ? [{ ...a, precis: false }] : [];
    // Vendu sur le site lui-même, à une autre adresse : elle parle de cette soirée ou porte son numéro ; sinon c'est la page « Tickets » du menu.
    const c = new URL(a.u), sien = jours(s.debut).test(a.u) || parleAdresse(a.u, s.nom) >= 0.6, vend = /ticket|shop|billet|reserv|checkout|order|kauf|vente|kaarten|vvk/i.test(c.pathname + c.search);
    return sien || vend && /[/=](?!20\d\d(?:\D|$))(?:\d{4,}|[0-9a-f-]{16,})(?:[/?&]|$)/.test(a.u) ? [{ ...a, precis: true }] : vend ? [{ ...a, precis: false, dedans: true }] : [];
  });
}

// Le lien des billets de cette soirée-là. « seule » : la page n'annonce qu'elle ; sinon c'est un programme, et le bouton doit être dans son cadre.
export function cherche(html, url, s, { parmi = [s], seule = true } = {}) {
  const { corps: tout, racine, texte } = decoupe(html), siens = joursDe(s), r = {};
  const h1 = Math.max(0, tout.search(/<h1\b/i)), suite = seule ? [...tout.matchAll(/<(h[1-6]|strong|span|p|div)\b[^>]*>\s*(?:<[^>]+>\s*)*([^<]{4,60})</gi)].find(m => m.index > h1 && SUITE.test(m[2]))?.index ?? tout.length : tout.length;   // « autres soirées » : ce qui suit n'est plus à elle
  const cleDe = u => cleBillet(u) || nue(u), notes = new Map(), liens = liensDeVente(tout, url, s).filter(l => l.ou < suite), unique = seule && new Set(liens.filter(l => l.precis).map(l => cleDe(l.u))).size === 1; let premier = true;
  for (const l of liens.filter(x => x.precis && !autreJour(x.u, s))) {
    const tour = autour(racine, l.ou, l.fin), carte = tour.find(n => { const t = texte(n); return t && parle(t, s.nom) >= 0.75; });
    let note = seule && l.ou < h1 && tour.some(n => n.nom === 'header') ? -0.5 : 0;   // en haut de toutes les pages du site : souvent la prochaine grosse date
    if (jours(s.debut).test(l.u)) note += 2;
    if (parleAdresse(l.u, s.nom) >= 0.6) note += mots(s.nom).length > 1 ? 3 : 1.5;
    if (carte && sienne(texte(carte), s, parmi)) note += 3;
    else {   // un cadre qui n'a que ce bouton : la date la plus proche n'est pas la sienne, ou il porte un autre nom ? il est à une autre soirée
      const k = cleDe(l.u), seul = n => texte(n) && texte(n).length <= 1800 && liens.every(x => x.ou < n.de || x.fin > n.fin || cleDe(x.u) === k), sa = [...tour].reverse().find(seul), date = tour.find(n => seul(n) && datesDe(texte(n)).size), d = date ? datesDe(texte(date)) : new Set();
      if (!unique && d.size && ![...d].some(j => siens.has(j)) || sa && parmi.some(p => p.id !== s.id && parle(texte(sa), p.nom) >= 0.75 && parle(s.nom, p.nom) < 0.75)) note -= 4;
    }
    if (seule) { note += 1; if (premier && l.ou > h1 && note > 0) { note += 0.5; premier = false; } }
    const k = cleDe(l.u), deja = notes.get(k);
    if (!deja || note > deja.note) notes.set(k, { u: l.u, note, carte });
  }
  const tri = [...notes.values()].sort((a, b) => b.note - a.note), [un, deux] = tri;
  if (un && un.note >= (seule ? 1 : 3) && (!deux || un.note > deux.note || un.carte && un.carte === deux.carte)) r.vente = un.u;
  if (!r.vente && !seule) { const v = dansListePlate(tout, liens, s, parmi); if (v) r.vente = v; }
  // Son seul bouton est rangé dans le menu ou le bas de la page.
  if (!r.vente && seule && !liens.some(l => l.precis)) { const m = new Map(liensDeVente(html, url, s).filter(l => l.precis && !autreJour(l.u, s)).map(l => [cleDe(l.u), l.u])); if (m.size === 1) r.vente = [...m.values()][0]; }
  // Rangé dans un script, pas dans un bouton : seulement s'il n'y en a qu'un, ou s'il porte son nom ou sa date.
  if (!r.vente && seule && !liens.some(l => l.precis)) {
    const surs = [...new Map(adresses(html).map(u => absolu(u, url)).filter(u => u && estGuichet(u) && !PAS_VENDEUR.test(hote(u)) && !autreJour(u, s)).map(u => [cleDe(u), u])).values()], bons = surs.length === 1 ? surs : surs.filter(u => jours(s.debut).test(u) || parleAdresse(u, s.nom) >= 0.6);
    if (bons.length === 1) r.vente = bons[0];
  }
  if (!r.vente) {
    const b = liens.filter(l => !l.precis), dehors = [...new Map(b.filter(l => !l.dedans).map(l => [nue(l.u), l.u])).values()], dedans = [...new Map(b.filter(l => l.dedans).map(l => [nue(l.u), l.u])).values()];
    // Le menu est souvent écrit hors de <nav>, ou dedans : la page « Tickets » du site compte dans les deux cas.
    if (dehors.length === 1) r.boutique = dehors[0]; else { const m = dedans[0] || liensDeVente(html, url, s).find(l => l.dedans)?.u; if (m) r.menu = m; }
  }
  return r;
}
// Les adresses écrites partout dans la page, même dans ses scripts : beaucoup de sites modernes y rangent le lien des billets.
const adresses = html => [...new Set(String(html).replace(/\\u002F/gi, '/').replace(/\\\//g, '/').replace(/&quot;|&#0?34;/g, '"').replace(/&amp;/g, '&').match(/https?:\/\/[^\s"'<>\\)\]}]+/g) || [])];
// Une liste sans cadres, où chaque soirée est suivie de son bouton : le texte entre deux boutons dit à qui est le second.
function dansListePlate(corps, liens, s, parmi) {
  const l = liens.filter(a => a.precis && !autreJour(a.u, s)), bons = new Map(); let avant = 0, ordre = null;
  for (const a of l) {
    const t = texteHtml(corps.slice(Math.max(avant, a.ou - 9000), a.fin)); avant = a.fin;
    ordre ??= parmi.some(p => parle(t, p.nom) >= 0.75);   // le bouton vient-il après le nom, ou avant ?
    if (ordre && sienne(t.slice(-1800), s, parmi) && datesDe(t.slice(-1800)).size) bons.set(cleBillet(a.u) || a.u, a.u);
  }
  return bons.size === 1 ? [...bons.values()][0] : null;
}
// Sur un programme, le morceau qui parle d'elle et de personne d'autre : l'élément qui porte son nom, agrandi tant que ça reste vrai.
export function blocDe(html, s, parmi = [s]) {
  const { racine, texte } = decoupe(html); let mieux = '';
  const visite = n => {
    const t = texte(n);
    if (t !== null && parle(t, s.nom) < 0.75) return false;
    if (n.enfants.map(visite).some(Boolean)) return true;
    if (t === null) return false;
    let x = n; while (x.pere && sienne(texte(x.pere), s, parmi)) x = x.pere;
    if (sienne(texte(x), s, parmi) && texte(x).length > mieux.length) mieux = texte(x);
    return true;
  };
  visite(racine);
  return mieux;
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

const GRATUIT = /(.{0,24})\b(free (?:entry|entrance|admission|access)|(?:entry|entrance|admission)(?: is|:)? free|eintritt(?: ist)?\s*[:–-]?\s*(?:frei|kostenlos|umsonst)|freier eintritt|kostenloser eintritt|entr[ée]e(?: est)?\s*[:–-]?\s*(?:libre|gratuite?|offerte)|acc[èe]s\s*[:–-]?\s*(?:libre|gratuit)|(?:soir[ée]e|[ée]v[ée]nement|concert|festival|tarif|prix)\s*[:–-]?\s*gratuite?|(?:entree|toegang)(?: is)?\s*[:–-]?\s*(?:gratis|vrij)|gratis (?:entree|toegang|eintritt|entry)|vrije toegang|(?:gratuite?|gratis|free|frei|kostenlos)(?=\s+(?:avant|jusqu|before|until|till|bis|vor|voor|tot)\b))(.{0,60})/iu;
const SAUF = /^\W{0,3}(?:for|für|fur|pour|mit|with|avec|if|wenn|si|voor|only|nur|en échange|to|au vestiaire|parking)\b/i, NIE = /(?:\bno|\bkein(?:en)?|\bpas d['’e]|\bnot|\bwin|gewinn\w*|verlos\w*|chance\w*|sans|geen|before|nach|after|vestiaire|garderobe|parking|navette|shuttle|wasser|water|eau)\W*$/i;
// Gratuit, mais pas pour tout le monde : ce n'est pas une entrée gratuite.
const RESERVE = /\b(filles?|femmes?|ladies|girls|women|frauen|m[äa]dels|[ée]tudiante?s?|students?|studenten|membres?|members?|mitglieder|leden|enfants?|kids|children|kinder|under|unter|moins de|inscription|registration|anmeldung|guest ?list|g[äa]steliste|abonn\w*|with|avec|mit|sauf|except|au lieu|statt|instead)\b/i;
const JUSQUA = /\b(?:bis|until|till|before|avant|jusqu['’]?\s?(?:à|au)?|vor|tot|voor)\s+(?:le |la |um )?(minuit|midnight|mitternacht|middernacht|\d{1,2})(?:\s*[:h.]\s*(\d{2}))?\s*(uhr|h|am|pm|u\b|heures?)?/i;
// « Entrée gratuite », ou seulement « avant 23 h » : la condition est gardée telle quelle.
export function gratuite(texte) {
  for (const m of String(texte || '').matchAll(new RegExp(GRATUIT, 'giu'))) {
    const suite = m[3].split(/[.!?|•\n]/)[0], a = suite.match(JUSQUA);
    if (NIE.test(m[1]) || /\b(filles?|femmes?|ladies|girls|frauen|[ée]tudiante?s?|students?|membres?|members?|mitglieder|enfants?|kids|kinder)\b/i.test(m[1].split(/[.!?|•\n]/).at(-1))) continue;
    if (RESERVE.test(suite.slice(0, a ? a.index : 60)) && !(a && /inscription|registration|anmeldung/i.test(suite)) || SAUF.test(suite) && !a) continue;
    if (!a) return { gratuit: true };
    if (/^m/i.test(a[1])) return { avant: 'minuit' };
    let h = +a[1]; if (/pm/i.test(a[3] || '') && h < 12) h += 12; if (h === 24 || h === 0) return { avant: 'minuit' };
    return h > 24 ? { gratuit: true } : { avant: `${h} h${a[2] && a[2] !== '00' ? ' ' + a[2] : ''}` };
  }
  return null;
}
const SUR_PLACE = /\b(?:abendkasse|tageskasse|(?:tickets?|entry|entrance|\d\s?€|€\s?\d+)[^.!?]{0,24} at the door|door ?(?:sales?|tickets?|only|price)|pay at the door|(?:billets?|billetterie|ventes?|caisse|paiement|r[èe]glement|entr[ée]e|tarifs?|prix|places?)[^.€\d]{0,24} sur place|sur place[\s:=–/|-]*\d{1,3}(?:[.,]\d+)?\s?(?:€|euros?|chf|fr)|caisse du soir|(?:paiement|billets?|caisse) (?:à|a) l['’]entr[ée]e|deurverkoop|(?:tickets?|kaarten) aan de (?:deur|kassa)|kein(?:en)? (?:vorverkauf|vvk)|no pre-?sales?|pas de pr[ée]ventes?|sans pr[ée]vente|geen voorverkoop)\b|\d\s?(?:€|euros?)\s*\(?\s*sur place\b/i;
const QUE_SUR_PLACE = /\b((?:nur|only) (?:abendkasse|at the door)|(?:abendkasse|at the door) only|kein(?:en)? (?:vorverkauf|vvk)|no pre-?sales?|pas de pr[ée]ventes?|sans pr[ée]vente|geen voorverkoop)\b/i;
const LIBRE = /\b(spendenbasis|spendeneintritt|(?:gegen|auf) spende|by donation|donation[- ]based|prix libre|participation libre|vrije (?:gift|bijdrage))\b/i;   // on donne ce qu'on veut
const RIEN_SUR_PLACE = /\b(keine abendkasse|no (?:tickets at the door|door ?sales?)|(?:pas de|aucune) (?:vente|billetterie|caisse)(?: de billets)? sur place|geen deurverkoop|no door)\b/i;
const MONTANT = '(\\d{1,3}(?:[.,]\\d{1,2})?)', DEVISE = '(€|eur(?:o|os)?\\b|chf\\b|sfr\\b|fr\\.)';
const PRIX = new RegExp(`\\b(eintritt|abendkasse|ak|kasse|entr[ée]e|sur place|tarifs?|prix|paf|door|entry|entrance|admission|toegang|entree|vvk|vorverkauf|pr[ée]ventes?|pr[ée]locations?|pre-?sale|early bird|regular|tickets?|billets?|dès|ab)\\b[^\\d€]{0,26}(?:${DEVISE}\\s?${MONTANT}|${MONTANT}\\s?(?:,-|\\.-|\\.–)?\\s?${DEVISE})`, 'giu');
// Les prix écrits à côté d'un mot qui dit que c'est l'entrée. Renvoie le plus bas et la devise.
export function prixEcrit(texte) {
  const l = [...String(texte || '').matchAll(PRIX)].filter(m => !/^.{0,18}\b(?:sold ?out|ausverkauft|uitverkocht|épuisée?s?|epuise)/i.test(texte.slice(m.index + m[0].length, m.index + m[0].length + 34))).map(m => ({ n: +(m[3] || m[4]).replace(',', '.'), d: /chf|fr/i.test(m[2] || m[5]) ? 'CHF' : '€' })).filter(x => x.n >= 3 && x.n <= 250);   // en dessous de 3 €, c'est le vestiaire ou la consigne
  if (!l.length || new Set(l.map(x => x.d)).size > 1) return null;
  const bas = Math.min(...l.map(x => x.n)), seul = l.every(x => x.n === bas), t = `${Number.isInteger(bas) ? bas : bas.toFixed(2).replace('.', ',')} ${l[0].d}`;
  return seul ? t : `À partir de ${t}`;
}

// Tout ce qu'une page dit d'une soirée. « seule » : la page n'annonce qu'elle ; sinon c'est un programme et seul son morceau à elle compte.
export function litPage(html, url, s, { parmi = [s], seule = true } = {}) {
  const r = cherche(html, url, s, { parmi, seule }), texte = seule ? texteDe(html, s.nom) : blocDe(html, s, parmi);
  const ld = fichesLd(html, s.debut).filter(x => seule || parle(propre(x.name) || '', s.nom) >= 0.6), offres = ld.flatMap(x => [x.offers].flat()).flatMap(o => o?.offers ? [o.offers].flat() : [o]).filter(o => o && typeof o === 'object');
  const ventes = [...new Set(offres.map(o => o.url && absolu(o.url, url)).filter(u => u && !PAS_VENDEUR.test(hote(u)) && hote(u) !== hote(url) && new URL(u).pathname.length > 1 && !autreJour(u, s)))];
  if (!r.vente && ventes.length === 1) r.vente = ventes[0];
  const enStock = offres.some(o => /InStock|LimitedAvailability|PreSale|PreOrder/.test(o.availability)) && offres.some(o => +(o.price ?? o.lowPrice) > 0);
  const libre = gratuite(texte) || gratuite(s.nom);
  if (libre?.gratuit) r.acces = 'libre'; else if (libre?.avant) r.avant = libre.avant;
  if (!r.acces && SUR_PLACE.test(texte) && !RIEN_SUR_PLACE.test(texte)) r.acces = 'place';
  if (r.acces === 'place' && QUE_SUR_PLACE.test(texte)) r.queSurPlace = true;
  if (r.acces || r.avant) { const m = texte.match(r.acces === 'place' ? SUR_PLACE : GRATUIT); if (m) r.mots = texte.slice(Math.max(0, m.index - 20), m.index + 70).trim(); }   // les mots de la page, pour pouvoir vérifier
  if (!r.vente && r.acces !== 'libre' && seule && (BOUTIQUE.test(html) || enStock || /\/tickets?\/[^/]{4,}/.test(new URL(url).pathname))) r.surPage = true;   // la page vend elle-même
  if (RIEN_SUR_PLACE.test(texte)) r.enLigne = true;
  if (r.acces !== 'libre') r.prix = prixEcrit(texte);
  if (LIBRE.test(texte) && r.acces !== 'libre') { r.acces = 'place'; r.prix = 'Prix libre'; }
  const boutons = seule ? ancres(html).filter(a => a.texte.length < 48 && (BOUTON.test(a.texte) || VIDE.test(a.texte))) : [], tout = /^\W*(?:sold[- ]?out|ausverkauft|uitverkocht|complet)\W*$/i;
  if (offres.length && offres.every(o => /SoldOut/.test(o.availability)) || !r.vente && boutons.length === 1 && tout.test(boutons[0].texte) || seule && VIDE.test(texteHtml(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]))
    || !seule && !r.vente && texte.length < 400 && VIDE.test(texte) && !/\b(phase|early|release|tier|vvk|presale|pr[ée]vente|contingent|kontingent)\b[^.!]{0,30}\b(sold|ausverkauft|uitverkocht|complet|épuisé)/i.test(texte)) r.complet = true;
  else if (offres.some(o => /InStock|LimitedAvailability/.test(o.availability))) r.stock = true;
  return Object.fromEntries(Object.entries(r).filter(([, x]) => x));
}

// Sur un programme qui liste plusieurs soirées : la page à elle, ou directement son lien de billets.
export function pageDeLaSoiree(html, url, s, parmi = [s]) {
  const { corps, racine, texte } = decoupe(html), l = new Map(), siens = joursDe(s);
  for (const a of ancres(corps)) {
    const u = absolu(a.href, url); if (!u || nue(u) === nue(url) || hote(u) !== hote(url) && !estGuichet(u) || new URL(u).pathname.length < 3 || /\.(jpe?g|png|webp|gif|svg|pdf|ics)$|\/(tickets?|shop|vvk|billetterie|kaarten|ticketshop|faq|kontakt|contact|privacy[\w-]*|datenschutz|impressum|imprint|agb|voorwaarden|terms[\w-]*|conditions|mentions-legales|disclaimer|cookies?|jobs|press|news|nieuws|blog|about|over-ons|voor-ai)\/?$/i.test(new URL(u).pathname) || autreJour(u, s)) continue;
    const tour = autour(racine, a.ou, a.fin), dit = parleAdresse(u, s.nom), carte = tour.find(n => texte(n) && parle(texte(n), s.nom) >= 0.75);
    let note = Math.max(parle(a.texte, s.nom), dit); if (note < 0.6) { if (!carte || !sienne(texte(carte), s, parmi)) continue; note = 0.6; }
    const date = tour.find(n => texte(n) && datesDe(texte(n)).size), d = date && texte(date).length < 1800 ? datesDe(texte(date)) : new Set();
    if (jours(s.debut).test(u)) note += 0.5; else if (d.size) note += [...d].some(j => siens.has(j)) ? 0.3 : -0.5;
    if (note >= 0.6 && !(l.get(nue(u))?.note >= note)) l.set(nue(u), { u: u.split('#')[0], note });
  }
  const tri = [...l.values()].sort((a, b) => b.note - a.note);
  return !tri.length || tri[1]?.note === tri[0].note ? null : tri[0].u;   // deux aussi bonnes : on ne choisit pas au hasard
}

// De quoi comprendre, dans le cache, pourquoi une page n'a rien donné.
const indices = (html, url, s, bloc) => {
  const t = bloc ?? texteDe(html, s.nom), l = ancres(html).filter(a => a.texte.length < 60 && (BOUTON.test(a.texte) || /ticket|billet|shop|vente/i.test(a.href))).slice(0, 7).map(a => `${a.texte.slice(0, 40)} → ${a.href.slice(0, 130)}`);
  const m = [...t.matchAll(/.{0,50}\b(?:ticket|billet|eintritt|entr[ée]e|entry|abendkasse|vvk|kasse|prix|preis|tarif|€|chf|free|gratis|gratuit|frei)\b.{0,70}/gi)].slice(0, 4).map(x => x[0]);
  return { l, m, s: [...new Set(adresses(html).filter(u => /ticket|shop|billet|weez|eventix|paylogic|vivenu|stager/i.test(u) && !/\.(css|png|jpe?g|svg|woff2?)/.test(u)))].slice(0, 5).map(u => u.slice(0, 130)), ...(bloc != null && { b: bloc.slice(0, 260) }) };
};

// ---------- Le passage ----------
// Un « lien de billetterie » qui n'est que l'accueil d'un site ou une page Facebook n'en est pas un : il devient la page officielle, où le vrai lien se cherche.
const RESEAUX = /(^|\.)(facebook|fb|instagram|linktr|tiktok|youtube)\.(com|me|ee|be)$/;
export const fausse = u => { const x = new URL(u), h = hote(u); return RESEAUX.test(h) || x.pathname === '/' && x.search.length < 3 && !x.hash && !/ticket|shop|billet/.test(h) && !VENDEUR.test(h.split('.').slice(-2).join('.')); };
// À quel âge une page est à relire, selon le temps qui reste avant la soirée.
export const perime = (s, maintenant = Date.now()) => { const h = (instant(s.debut) - maintenant) / HEURE; return h < 40 ? 3 * HEURE : h < 8 * 24 ? 20 * HEURE : 68 * HEURE; };

export async function completeBillets(soirees, cache = {}, { exclues = new Set(), maintenant = Date.now(), budget = BUDGET, essai = false, lire = telecharge, robots = verifieRobots } = {}) {
  for (const s of soirees) if (s.billetterie) {
    if (fausse(s.billetterie)) { s.site ||= s.billetterie; delete s.billetterie; }
    else if (VENDEUR.test(hote(s.billetterie).split('.').slice(-2).join('.')) && estBoutique(s.billetterie)) { s.guichet = s.billetterie; delete s.billetterie; }   // la boutique d'un club, pas la soirée
  }
  const depart = Date.now(), notes = {}, files = new Map(), pages = new Map(), partage = new Map(), parHote = new Map();   // partage : page → les soirées qu'elle annonce
  const choix = s => [s.site, ...s.sources.map(x => x.url)].filter(u => u && ouvrable(u, exclues));
  for (const s of soirees) for (const u of new Set(choix(s))) { partage.set(u, [...(partage.get(u) || []), s]); parHote.set(hote(u), (parHote.get(hote(u)) || new Set()).add(s)); }
  for (const s of soirees) {
    if (s.statut === 'annule' || finCalcul(s) < maintenant) continue;
    const presse = instant(s.debut) - maintenant < 40 * HEURE;
    // Une soirée qui a déjà son lien n'est rouverte que la veille et le jour même, pour savoir si c'est complet : le vendeur s'il l'accepte, sinon la page officielle.
    const l = (s.billetterie || s.guichet) ? presse ? [...(s.billetterie && /(^|\.)(stagedates|stgdts)\.com$/.test(hote(s.billetterie)) ? [s.billetterie] : []), ...(s.site ? choix({ site: s.site, sources: [] }) : [])] : [] : choix(s);
    if (!l.length) continue;
    const avant = cache[s.id];
    if (avant) notes[s.id] = avant;
    if (avant?.v === V && avant.u === l[0] && maintenant - Math.max(avant.lu, avant.essai || 0) < (avant.non ? 68 * HEURE : perime(s, maintenant))) continue;   // « non » : le site refuse, on n'insiste pas
    files.set(hote(l[0]), [...(files.get(hote(l[0])) || []), { s, u: l[0] }]);
  }
  const page = async u => {
    if (!pages.has(u)) pages.set(u, (async () => { await robots(u); const h = await lire(u, { type: 'texte', essais: 1, delai: 12000 }); if (texteHtml(h).length < 40) throw new Error(`${hote(u)} a rendu une page vide`); return h; })());
    return pages.get(u);
  };
  let lues = 0, ratees = 0;
  const file = [...files.values()].sort((a, b) => b.length - a.length), ouvrier = async () => {
    for (let l; (l = file.shift());) for (const { s, u } of l.sort((a, b) => a.s.debut.localeCompare(b.s.debut))) {
      if (Date.now() - depart > budget) return;
      try {
        let html = await page(u), ou = u;
        const parmi = partage.get(u) || [s], maison = [...(parHote.get(hote(u)) || [s])], titres = texteHtml([html.match(/<title\b[^>]*>[\s\S]*?<\/title>/i)?.[0], html.match(/<h1\b[^>]*>[\s\S]*?<\/h1>/i)?.[0]].join(' ')) || '';
        const bouts = new URL(u).pathname.split('/').filter(Boolean), nomDuSite = mots(s.nom).some(m => m.length > 4 && cle(hote(u).replace(/[.-]/g, ' ')).replace(/ /g, '').includes(m));
        // Son nom ou sa date dans l'adresse ou le titre ; une page de détail où sa date est écrite en haut ; ou le site d'un festival, qui porte son nom.
        const seule = u === s.billetterie || parmi.length === 1 && (bouts.length ? jours(s.debut).test(u) || parleAdresse(u, s.nom) >= 0.5 || parle(titres, s.nom) >= 0.5 || bouts.length > 1 && !/^(agenda|programm?e?a?|programmation|events?|kalender|calendar|veranstaltungen|club|clubs|schedule|line-?up|dance|prog\.php)$/i.test(bouts.at(-1)) && [...datesDe(texteHtml(sansDecor(html)).slice(0, 2500))].some(j => joursDe(s).has(j)) : maison.length === 1 && nomDuSite);
        let r = litPage(html, u, s, { parmi: maison, seule }), bloc = seule ? null : blocDe(html, s, maison);
        if (!seule && !r.vente) {
          const p = pageDeLaSoiree(html, u, s, maison);
          if (p && estGuichet(p)) r.vente = p;
          else if (p) try { html = await page(p); ou = p; bloc = null; r = { ...r, ...litPage(html, p, s, { parmi: maison }), page: p }; } catch (e) { r.souci = e.message; }
        }
        // Pas de bouton à elle, mais une page « Tickets » dans le menu : son lien y est peut-être. Sinon, si on y vend vraiment, c'est là qu'il faut la chercher.
        if (!r.vente && !r.surPage && r.menu && r.acces !== 'libre' && !r.queSurPlace) try {
          const h = await page(r.menu), t = cherche(h, r.menu, s, { parmi: maison, seule: false });
          if (t.vente) r.vente = t.vente; else if (BOUTIQUE.test(h) || liensDeVente(sansDecor(h), r.menu, s).some(x => x.precis || !x.dedans)) r.boutique = r.menu;
        } catch { /* page fermée au robot : rien à en dire */ }
        delete r.menu;
        if (!seule && !r.page && !bloc) r.programme = true;   // un programme où elle n'est pas écrite en clair
        lues++;
        // Hier il y avait un lien, aujourd'hui rien : une page à moitié chargée, le plus souvent. On garde l'ancien une fois, pas deux.
        const a = notes[s.id], dit = x => x.vente || x.boutique || x.surPage || x.acces || x.complet;
        if (a?.v === V && dit(a) && !dit(r) && !a.perdu) { notes[s.id] = { ...a, essai: Date.now(), perdu: true }; continue; }
        notes[s.id] = { v: V, u, lu: Date.now(), ...r, ...(r.vente || r.surPage || r.acces || r.boutique ? {} : { i: indices(html, ou, s, bloc) }) };
      } catch (e) { ratees++; notes[s.id] = { ...notes[s.id], v: V, u, lu: notes[s.id]?.lu || 0, essai: Date.now(), ...(e instanceof Refus && { non: true }), souci: e.message }; }
    }
  };
  await Promise.all(Array.from({ length: ENSEMBLE }, ouvrier));
  const faits = applique(essai ? structuredClone(soirees) : soirees, notes, maintenant);   // « essai » : noté dans le cache, pas encore montré
  console.log(`· billets : ${lues} pages lues, ${ratees} ratées, ${file.length} sites remis au prochain passage. ${faits.vente} liens trouvés, ${faits.boutique} boutiques, ${faits.libre} entrées gratuites, ${faits.place} caisses sur place, ${faits.complet} complets, ${faits.rien} pages qui ne disent rien. ${Math.round((Date.now() - depart) / 1000)} s`);
  return notes;
}

// Le même lien sur les pages de soirées de nuits différentes n'est pas les billets de l'une d'elles. L'adresse d'une soirée précise : c'est un bandeau, on l'oublie.
// Sinon c'est la boutique du lieu ou du collectif, où la chercher dans la liste. Exception : les deux nuits d'un même week-end, qui portent le même nom.
export function applique(soirees, notes, maintenant = Date.now()) {
  const portes = new Map(), faits = { vente: 0, boutique: 0, libre: 0, place: 0, complet: 0, rien: 0 }, k = u => cleBillet(u) || nue(u);
  for (const s of soirees) for (const u of new Set([s.billetterie, notes[s.id]?.vente].filter(Boolean).map(k))) portes.set(u, [...(portes.get(u) || []), s]);
  const memeFete = (a, b) => nuit(a) === nuit(b) || Math.abs(Date.parse(nuit(a)) - Date.parse(nuit(b))) < 4 * 864e5 && (parle(a.nom, b.nom) >= 0.6 || parle(b.nom, a.nom) >= 0.6);
  for (const s of soirees) {
    if (/gratuit/i.test(s.prix || '') && !/avant|jusqu/i.test(s.prix) || !s.billetterie && !s.guichet && gratuite(s.nom)?.gratuit) { s.acces = 'libre'; s.prix ||= 'Gratuit'; }
    const lu = notes[s.id], r = lu?.acces === 'libre' && /\d/.test(s.prix || '') ? { ...lu, acces: undefined } : lu;   // un prix connu : « gratuit » parle d'autre chose, les enfants ou les membres
    if (!r || !r.lu) continue;
    const seule = r.vente && portes.get(k(r.vente)).every(x => memeFete(x, s)), vente = seule ? r.vente : null, boutique = r.vente && !seule && !UNE_SEULE.test(r.vente) ? r.vente : r.boutique;
    if (r.page) s.site = r.page;
    if (!s.billetterie && !s.guichet && s.acces !== 'libre') {
      if (vente) { s.billetterie = vente; faits.vente++; } else if (r.surPage) { s.billetterie = r.page || r.u; faits.vente++; } else if (boutique && r.acces !== 'libre' && r.prix !== 'Prix libre') { s.guichet = boutique; faits.boutique++; }
      if (s.billetterie || s.guichet) { if (s.acces === 'place') s.caisse = true; delete s.acces; } else if (s.acces || r.acces) { s.acces ||= r.acces; faits[s.acces]++; } else if (!r.programme) { s.acces = 'rien'; faits.rien++; }
    }
    if (s.billetterie || s.guichet) { if (r.enLigne) s.enLigne = true; else if (r.acces === 'place' && !s.enLigne) s.caisse = true; }   // en plus des billets : rien, ou une caisse à l'entrée
    if (s.acces === 'libre' || r.acces === 'libre' && s.billetterie && !r.surPage) s.prix ||= 'Gratuit';
    if (r.avant && !s.prix) s.prix = `Gratuit avant ${r.avant}${r.prix ? `, puis ${r.prix.replace(/^À partir de /, '')}` : ''}`;
    if (r.prix) s.prix ||= r.prix;
    if (r.complet && !s.statut) { s.statut = 'complet'; faits.complet++; }
    if (s.billetterie && r.stock && !r.complet && !s.statut && instant(s.debut) - maintenant < 48 * HEURE) s.enVente = new Date(r.lu).toISOString();   // la page dit qu'il reste des places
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
  if (LIBRE.test(tout)) { r.acces = 'place'; r.prix = 'Prix libre'; } else if (p) r.prix = p;
  if (libre?.avant) r.prix = `Gratuit avant ${libre.avant}${p ? `, puis ${p.replace(/^À partir de /, '')}` : ''}`;
  return r;
}

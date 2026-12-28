// regioactive.de : agenda des clubs et salles d'Allemagne, rempli surtout par les clubs eux-mêmes (Mannheim, Sarrebruck, Karlsruhe, Francfort…).
// robots.txt ouvert (sauf /api/) ; conditions d'utilisation relues le 28/12/2026 : rien contre la lecture automatique.
// On part des villes, on retient les endroits qui font des soirées, puis on suit la page de chaque endroit : elle donne toutes ses dates.
import { telecharge, verifieRobots, Refus, jsonLd, propre, texteHtml, billetterie, dansPays, instant } from '../outils.mjs';
import { cle } from '../../lib/styles.js';
import { sortieElectro } from '../filtre.mjs';

const SITE = 'https://www.regioactive.de', JOURNEE = 20 * 36e5, PERIME = 7 * 864e5, MAX = { lieux: 90, fiches: 180 };
const VILLES = ['23458/saarbruecken', '20600/mannheim', '16601/frankfurt', '24718/stuttgart', '19511/koeln', '20112/leipzig', '15779/dortmund', '21179/muenchen', '14356/berlin', '17838/hamburg', '14937/bremen'];
const LIEUX = ['/location/saarbruecken/mauerpfeiffer-GDHyGvyX0X', '/location/saarbruecken/silodom-5tJdtwP6Xs', '/location/mannheim/das-zimmer-ylJPMJmKzT', '/location/mannheim/ms-connexion-complex-ttLzlv3SR7',
  '/location/mannheim/disco-zwei-WNn1mqtMGN', '/location/bensheim/musiktheater-rex-WnzyrFF7Jj', '/location/karlsruhe/die-stadtmitte-xVVpKq2QjC'];
// Clubs techno : une nuit y est techno même quand la page ne donne que le nom du DJ. L'appli l'écrit : « d'après le club ».
const TECHNO = /\/(mauerpfeiffer|silodom|das-zimmer|gotec|tanzhaus-west|lehmann-club|tresor|berghain|distillery|blitz-club|gewoelbe|odonien)-/;
const NOSTALGIE = /\b(80er|90er|2000er|u ?[2345]0|ue ?[2345]0|schlager|karaoke|salsa|abi ?party|single ?party|mallorca|ballermann)\b/;

export default {
  id: 'regioactive', nom: 'regioactive.de (clubs d’Allemagne)', site: SITE, acces: 'agenda public du site', pages: true, videOk: true,
  async lis(cache = {}) {
    await verifieRobots(SITE + '/events');
    const lit = async chemin => { await verifieRobots(SITE + chemin); return telecharge(SITE + chemin, { type: 'texte', essais: 2, pause: 1200 }); };
    const pages = {}, garde = (k, v) => { pages[k] = v; }, bilan = { villes: 0, lieux: 0, fiches: 0, illisibles: 0 };
    const cartes = new Map(), vuLe = k => cache[k]?.lu || 0;
    const retient = (l, lieu) => { for (const c of l) if (!cartes.has(c.chemin)) cartes.set(c.chemin, { ...c, lieu: c.lieu || lieu }); };

    // 1. Les villes, une fois par jour
    const villes = new Set([...VILLES, ...Object.keys(cache).filter(k => k.startsWith('V:')).map(k => k.slice(2))]), lieux = new Set([...LIEUX, ...Object.keys(cache).filter(k => k.startsWith('L:')).map(k => k.slice(2))]);
    for (const v of villes) {
      if (Date.now() - vuLe('V:' + v) < JOURNEE) { garde('V:' + v, cache['V:' + v]); continue; }
      try {
        const l = lisCartes(await lit(`/events/${v}/veranstaltungen-party-konzerte`));
        bilan.villes++; retient(l);
        for (const c of l) if (c.lieu && c.genre !== 'konzert') lieux.add(c.lieu);
        garde('V:' + v, { lu: Date.now() });
      } catch (e) { if (e instanceof Refus) throw e; if (cache['V:' + v]) garde('V:' + v, cache['V:' + v]); }
    }
    // 2. Les endroits, les plus anciens d'abord ; un endroit sans soirée depuis deux mois n'est plus suivi
    let reste = MAX.lieux;
    for (const p of [...lieux].sort((a, b) => vuLe('L:' + a) - vuLe('L:' + b))) {
      const deja = cache['L:' + p];
      if (reste <= 0 || Date.now() - vuLe('L:' + p) < JOURNEE) { if (deja) { garde('L:' + p, deja); retient(deja.cartes.map(([chemin, carte]) => ({ ...decoupe(chemin), carte })), p); } continue; }
      reste--;
      try {
        const html = await lit(p), l = lisCartes(html).filter(c => !c.lieu || c.lieu === p);
        bilan.lieux++; retient(l, p);
        const soirees = l.filter(c => c.genre !== 'konzert').length, utile = soirees ? Date.now() : deja?.utile || Date.now();
        if (Date.now() - utile < 60 * 864e5) garde('L:' + p, { lu: Date.now(), utile, cartes: l.map(c => [c.chemin, c.carte]) });
        const ville = html.match(/\/events\/(\d+\/[a-z-]+)\/veranstaltungen-party-konzerte/)?.[1];   // la ville de l'endroit : on la suivra aussi
        if (ville && soirees > 2 && !villes.has(ville) && !pages['V:' + ville]) garde('V:' + ville, { lu: 0 });
      } catch (e) { if (e instanceof Refus) throw e; if (deja) garde('L:' + p, deja); }
    }
    // 3. Les fiches nouvelles ou modifiées
    let place = MAX.fiches;
    const auj = new Date().toISOString().slice(0, 10);
    for (const c of [...cartes.values()].filter(c => c.jour >= auj && utile(c)).sort((a, b) => a.jour.localeCompare(b.jour))) {
      const k = 'F:' + c.chemin, deja = cache[k];
      if (deja && (Date.now() - deja.lu < PERIME || place <= 0)) { garde(k, deja); continue; }
      if (place-- <= 0) continue;
      try {
        const f = lisFiche(await lit(c.chemin), c.chemin);
        bilan.fiches++;
        if (!f) { bilan.illisibles++; if (deja) garde(k, deja); continue; }
        garde(k, { lu: Date.now(), fiche: traduis(f, c) });
      } catch (e) { if (e instanceof Refus) throw e; if (deja) garde(k, deja); }
    }
    console.log(`  regioactive : ${bilan.villes} villes, ${bilan.lieux} endroits, ${bilan.fiches} fiches lues (${bilan.illisibles} illisibles)`);
    if (bilan.fiches > 5 && bilan.illisibles === bilan.fiches) throw new Error('les fiches de regioactive.de ont changé de format');
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche && { ...p.fiche, vu: new Date(p.lu).toISOString() }).filter(Boolean),
};

const decoupe = chemin => { const m = chemin.match(/^\/(party|festival|konzert)\/.*?-(20\d\d-\d\d-\d\d)-/); return { chemin, genre: m[1], jour: m[2] }; };
// Un concert n'est ouvert que si sa catégorie parle d'électro : « Konzert (Punk, House, Electronica) »
const utile = c => c.genre !== 'konzert' || /\((?:[^)]*\b)?(techno|house|electro|electronica|trance|drum)/i.test(c.carte);

// Chaque carte d'une liste : l'adresse de la fiche (la date est dedans), la salle, et le texte visible.
export function lisCartes(html) {
  const l = [...html.matchAll(/href="(?:https:\/\/www\.regioactive\.de)?(\/(?:party|festival|konzert)\/[^"?#]*?-20\d\d-\d\d-\d\d-[^"?#]+)"/g)], vues = new Map();
  l.forEach((m, i) => {
    if (vues.has(m[1])) return;
    let j = i; while (l[j]?.[1] === m[1]) j++;
    const h = html.slice(m.index, Math.min(l[j]?.index ?? html.length, m.index + 9000));
    vues.set(m[1], { ...decoupe(m[1]), lieu: h.match(/href="(?:https:\/\/www\.regioactive\.de)?(\/location\/[^"?#]+)"/)?.[1] || null, carte: texteHtml(h.replace(/^[^>]*>/, '')).slice(0, 300) });
  });
  return [...vues.values()];
}

export function lisFiche(html, chemin) {
  const h = html.slice(Math.max(0, html.search(/<h1\b/))), nom = texteHtml(h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]);
  if (!nom) return null;
  const [tete, suite = ''] = h.split(/>\s*Info\s*<\/h\d>/), bouts = tete.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, '\n').split(/<[^>]+>/).map(propre).filter(Boolean);
  // « Silodom / Sektor Heimat », « an der Römerbrücke 3 », « 66121 Saarbrücken »
  const i = bouts.findIndex(t => /^\d{5}\s+\p{Lu}/u.test(t)), rue = i > 0 && /\d|str|platz|weg|allee|gasse/i.test(bouts[i - 1]) ? bouts[i - 1] : null, salle = i > 0 ? bouts[rue ? i - 2 : i - 1] : null;
  const bloc = jsonLd(html).find(b => b.startDate && /Event|Festival/.test([b['@type']].flat().join(' '))) || {}, a = bloc.location?.address || {}, geo = bloc.location?.geo || {};
  const [, hh, mm] = bouts.join(' ').match(/\b(\d{1,2}):(\d\d) Uhr/) || [], [cp, ...ville] = i >= 0 ? bouts[i].split(/\s+/) : [a.postalCode, a.addressLocality];
  const texte = texteHtml(suite.split(/Weitere (?:Events|Termine)|<ins\b|<footer\b/)[0]);
  return {
    nom, jour: decoupe(chemin).jour, heure: hh ? `${hh.padStart(2, '0')}:${mm}` : null, fin: /T\d\d:\d\d/.test(bloc.endDate || '') ? bloc.endDate.slice(0, 16) : null,
    salle: salle && !/uhr|kalender|^\+/i.test(salle) ? salle : propre(bloc.location?.name), rue: rue || propre(a.streetAddress), cp: cp || null, ville: ville.filter(Boolean).join(' ') || null,
    lat: +geo.latitude || null, lon: +geo.longitude || null, texte, vente: [bloc.offers].flat()[0]?.url || null, annule: /abgesagt/i.test(bouts.slice(0, 12).join(' ')) || /Cancelled/.test(bloc.eventStatus || ''),
  };
}

export function traduis(f, { chemin, lieu, genre }) {
  if (NOSTALGIE.test(cle(f.nom)) && !/\b(techno|trance|rave)\b/.test(cle(f.nom))) return null;
  const club = TECHNO.test((lieu || '') + '-'), style = sortieElectro(f.nom, f.texte, { club: true }) || (club && genre !== 'konzert' ? { styles: ['techno'], autres: [], deduit: 'le club' } : null);
  if (!style) return null;
  // Les clubs écrivent « 31/12 à 23:59 » pour une nuit qui ouvre à 0 h 30 : on garde l'heure affichée.
  const debut = f.heure ? `${f.jour}T${f.heure}` : f.jour, exact = dansPays(f.lat, f.lon, 'DE'), vente = billetterie(f.vente);
  return {
    nom: f.nom, debut, fin: f.fin && instant(f.fin) > instant(debut) ? f.fin : null, lieu: f.salle, adresse: f.rue && f.cp ? `${f.rue}, ${f.cp} ${f.ville}` : null, ville: f.ville, dep: null, pays: 'DE',
    lat: exact ? f.lat : null, lon: exact ? f.lon : null, precision: exact ? 'exact' : 'ville', ...style, lineup: [], orga: [], prix: null,
    billetterie: vente && !/regioactive\.de/.test(vente) ? vente : null, statut: f.annule ? 'annule' : null,
    source: { nom: 'regioactive.de', url: SITE + chemin },
  };
}

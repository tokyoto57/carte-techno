// Les petits orgas n'ont pas de site : leur programme, c'est leur billetterie. Deux plateformes allemandes décrivent chaque soirée en JSON-LD
// sur des pages publiques, et leurs conditions (relues le 28/12/2026) n'interdisent pas de les lire :
// - ticket.io : une boutique par orga ou par club, la liste est dans data/boutiques.json ;
// - stagedates : son plan du site donne toutes ses soirées, avec le nom, la salle et la date dans l'adresse. Tout est lu une fois, en plusieurs passages, celles qui parlent de techno d'abord.
// robots.txt contrôlé partout, une page par seconde au plus par plateforme. Une page déjà lue n'est relue qu'au bout de quelques heures ou jours.
import { readFileSync } from 'node:fs';
import { codePays, dors, Refus, telecharge, texteHtml, verifieRobots } from '../outils.mjs';
import { cle, stylesDansTexte } from '../../lib/styles.js';
import { evenements, nomme, trie } from './boites.mjs';

const lis = p => { try { return JSON.parse(readFileSync(new URL(p, import.meta.url))); } catch { return []; } };
const HEURE = 36e5, BUDGET = 9 * 6e4, V = 1, MAX_FICHES = 420, STAGEDATES = 'https://stagedates.com';

export default {
  id: 'boutiques', nom: 'Billetteries des orgas (ticket.io, stagedates)', site: STAGEDATES, acces: 'JSON-LD des pages publiques', pages: true,
  async lis(cache = {}) {
    // Une boutique déjà lue comme programme d'une boîte de l'annuaire ne l'est pas une deuxième fois.
    const deja = new Set(lis('../../data/annuaire.json').map(b => b.programme || b.site)), boutiques = lis('../../data/boutiques.json').filter(b => !deja.has(b.boutique)), pages = {};
    await Promise.all([ticketio(boutiques, cache, pages), stagedates(cache, pages)]);
    return { boutiques, pages };
  },
  traduis({ boutiques, pages }) {
    const parPage = new Map(boutiques.map(b => [b.boutique, b]));
    return Object.entries(pages).flatMap(([url, p]) => (p.evenements || []).map(e => traduis(e, parPage.get(url) || { nom: p.orga || null }))).filter(Boolean);
  },
};

async function ticketio(boutiques, cache, pages) {
  const depart = Date.now();
  let lues = 0, refus = 0;
  // Les jamais lues d'abord, puis les plus anciennes ; une boutique vide n'est revue que tous les trois jours.
  for (const { boutique: url } of [...boutiques].sort((a, b) => (cache[a.boutique]?.essai || 0) - (cache[b.boutique]?.essai || 0))) {
    const avant = cache[url];
    if (avant?.v === V && Date.now() - avant.essai < (avant.evenements.length ? 10 : 70) * HEURE || Date.now() - depart > BUDGET || refus > 2) { if (avant) pages[url] = avant; continue; }
    await dors(1000);   // chaque boutique a son sous-domaine, mais c'est la même maison
    try {
      let robots = avant?.robots;
      if (!(robots > Date.now() - 7 * 24 * HEURE)) { await verifieRobots(url); robots = Date.now(); }
      const html = await telecharge(url, { type: 'texte', essais: 1, delai: 15000 });
      pages[url] = { essai: Date.now(), v: V, robots, evenements: evenements(html, url) };
      lues++; refus = 0;
    } catch (e) {
      pages[url] = { evenements: [], ...avant, essai: Date.now(), v: V, souci: e.message };
      if (e instanceof Refus) refus++;
    }
  }
  const p = boutiques.map(b => pages[b.boutique]).filter(Boolean);
  console.log(`· ticket.io : ${boutiques.length} boutiques, ${lues} lues cette fois, ${p.filter(x => x.evenements.length).length} avec des dates (${p.reduce((n, x) => n + x.evenements.length, 0)}), ${p.filter(x => x.souci).length} en panne, ${boutiques.length - p.length} pas encore lues${refus > 2 ? ` ; ${p.find(x => x.souci)?.souci}` : ''}`);
}

// « strezzkidz-pres-new-year-rave-sky-club-leipzig-sky-club-20270109-uyqDt » → { mots, jour }
export const ficheStagedates = url => {
  const m = String(url).match(/stagedates\.com\/(?:[a-z]{2}\/)?events?\/([a-z0-9-]+)-(20\d\d)(\d\d)(\d\d)-([\w-]+?)\/?$/i);
  return m && { mots: m[1].replace(/-/g, ' ').toLowerCase(), jour: `${m[2]}-${m[3]}-${m[4]}`, code: m[5] };
};
const PARLE = /\b(raves?|raver|techno\w*|\w*techno|\w*tekk\w*|tekno|schranz|psy\w*|goa|hardstyle|uptempo|gabber|frenchcore|hardcore|bounce|acid|minimal|elektro\w*|electro\w*|clubnacht|klubnacht|afterhour|warehouse|dayrave|openair|open air|groove|trance|dj|djs)\b/;
let connus = null;
export function parleTechno(mots) {
  if (PARLE.test(mots) || stylesDansTexte(mots).length) return true;
  // Un artiste techno connu ou une boîte de l'annuaire dans l'adresse suffit pour aller voir la page.
  connus ??= new Set([...lis('../artistes.json').techno || [], ...lis('../../data/annuaire.json').filter(b => b.genre === 'club').map(b => b.nom)].map(cle).filter(n => n.length > 5));
  const m = mots.split(' ');
  for (let i = 0; i < m.length; i++) for (let n = 1; n < 5; n++) if (connus.has(m.slice(i, i + n).join(' '))) return true;
  return false;
}

// Ce que dit la page vaut-il la peine d'être gardé ? Sinon on retient juste qu'elle a été lue, pour ne plus y revenir.
const electrique = t => PARLE.test(cle(t)) || parleTechno(cle(t));

async function stagedates(cache, pages) {
  for (const [u, p] of Object.entries(cache)) if (ficheStagedates(u)) pages[u] = p;   // en cas de panne, rien n'est perdu
  try {
    const depart = Date.now(), hier = new Date(depart - 864e5).toISOString().slice(0, 10);
    const robots = await telecharge(STAGEDATES + '/robots.txt', { type: 'texte', essais: 2 }), file = [...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(m => m[1]), vus = new Set(), parCode = new Map();
    if (!file.length) file.push(STAGEDATES + '/sitemap.xml');
    let total = 0, exemples = [];
    while (file.length && vus.size < 25) {
      const u = file.shift(); if (vus.has(u) || !/^https:\/\/([\w-]+\.)?stagedates\.com\//.test(u)) continue;
      vus.add(u); await verifieRobots(u);
      const xml = await telecharge(u, { type: 'texte', essais: 2 });
      for (const [, l] of xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) {
        if (/\.xml(\?|$)/.test(l)) { file.push(l); continue; }
        total++; if (exemples.length < 12) exemples.push(l);
        const f = ficheStagedates(l);
        if (f && f.jour >= hier && !(parCode.get(f.code)?.length <= l.length)) parCode.set(f.code, l);   // la même soirée en plusieurs langues : l'adresse la plus courte
      }
    }
    // D'abord celles dont l'adresse parle déjà de techno, puis les autres, les plus proches en premier : tout est lu en quelques passages.
    const adresses = [...parCode.values()].map(u => ({ u, f: ficheStagedates(u) })).map(x => ({ ...x, oui: parleTechno(x.f.mots) })).sort((a, b) => b.oui - a.oui || a.f.jour.localeCompare(b.f.jour)).map(x => x.u);
    for (const u of Object.keys(pages)) if (ficheStagedates(u)?.jour < hier) delete pages[u];
    let lues = 0;
    for (const u of adresses) {
      const avant = cache[u];
      if (avant?.v === V && (avant.rien || Date.now() - avant.essai < 60 * HEURE)) continue;
      if (lues >= MAX_FICHES || Date.now() - depart > BUDGET) break;
      try {
        await verifieRobots(u);
        const html = await telecharge(u, { type: 'texte', essais: 1, delai: 15000 }), titre = texteHtml(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || '', e = evenements(html, u)[0];
        // Le style est souvent dans le sous-titre, qui n'est que dans le titre de la page.
        pages[u] = !e ? { essai: Date.now(), v: V, evenements: [], vide: true } : electrique(`${titre} ${e.texte}`)
          ? { essai: Date.now(), v: V, orga: texteHtml(html.match(/The promoter is ([^<]{2,60})</i)?.[1]) || null, evenements: [{ ...e, texte: `${titre} ${e.texte}`.slice(0, 600) }] } : { essai: Date.now(), v: V, rien: true };
        lues++;
      } catch (e) { pages[u] = { evenements: [], ...avant, essai: Date.now(), v: V, souci: e.message }; if (e instanceof Refus) throw e; }
    }
    const reste = adresses.filter(u => pages[u]?.v !== V).length;
    console.log(`· stagedates : ${vus.size} fichiers, ${total} adresses, ${adresses.length} soirées à venir ; ${lues} lues cette fois, ${adresses.filter(u => pages[u]?.evenements?.length).length} électro, ${adresses.filter(u => pages[u]?.vide).length} sans date lisible, ${reste} pas encore lues${adresses.length ? '' : ` ; exemples : ${exemples.join(' ')}`}`);
  } catch (e) { console.log(`· stagedates : ${e.message}`); }
}

// « ▬ NAME ▬ 08.01.27 » : on retire les décorations et la date au bout du nom.
// « NYE RAVE / 2 FLOORS / 11 ACTS / Hardtekk » → « NYE RAVE » ; « FORWARD #1/2027 | Tanzhaus West » → « FORWARD #1/2027 » : le reste est déjà écrit ailleurs.
const RIEN = /^(?:(?:\d+|floors?|acts?|stages?|areas?|headliner|tekk?|tekno|hardtekk?|hardtechno|ab|p\d\d|mit|muttizettel|hard|techno|uptempo|schranz|hardstyle|hardcore|frenchcore|gabber|trance|house|bounce|groove|industrial|melodic|rave|party|und|and|more|mehr|am|den|jan|feb|januar|februar|marz|april|mai|juni|juli)\s?)+$/;
export const court = (n, e, b) => {
  const s = n.split(/\s+[|/•]\s+/), la = ` ${cle(`${e.lieu || ''} ${e.ville || ''} ${b?.nom || ''}`)} `;
  return s.filter((x, i) => { const c = cle(x), mots = c.split(' ').filter(m => !/^\d+$/.test(m)); return !i || c && !RIEN.test(c) && !mots.every(m => la.includes(` ${m} `)); }).join(' | ');
};
const nu = n => n.replace(/^[^\p{L}\p{N}[("'“«#@*!]+/u, '').replace(/[\s▬■□▪●•◆★☆|–—~-]+$/u, '').replace(/\s*[|·•–—-]\s*(?:\p{L}{2,3}\.?,?\s*)?\d{1,2}\.\d{1,2}\.(?:20)?\d\d\s*$/u, '').trim() || n;
let clubs = null;
export function traduis(e, b) {
  // La soirée a lieu dans une boîte de l'annuaire : même règle que pour le programme de cette boîte, sinon il faut un style écrit.
  clubs ??= lis('../../data/annuaire.json').filter(c => c.genre === 'club' && c.pays);
  const chez = clubs.find(c => e.lieu && cle(c.ville) === cle(e.ville) && nomme(e, c));
  const style = trie(e, chez ? { ...b, genre: 'club', styles: chez.styles } : { ...b, genre: b.styles?.length ? 'club' : 'soirees' }, chez ? 'le club' : 'l’orga'), pays = e.pays ? codePays(e.pays) : codePays(b.pays) || 'DE';
  if (!style || !pays || !e.ville && !b.ville && !e.lieu) return null;   // Autriche, Pologne… : hors de la carte
  return {
    nom: nu(court(nu(e.nom), e, b)), debut: e.debut, fin: e.fin, lieu: e.lieu, adresse: e.adresse, ville: (e.ville || b.ville || '').replace(/\s+OT\s+.*$/, '') || null, dep: null, pays, lat: null, lon: null, precision: 'ville',
    ...style, lineup: e.lineup || [], orga: [b.nom || e.organise].filter(Boolean), prix: e.prix, billetterie: e.url, statut: e.statut,
    source: { nom: new URL(e.url).host.replace(/^www\./, ''), url: e.url },
  };
}

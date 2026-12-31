// stagedates : la billetterie de beaucoup de clubs et de petits orgas allemands, qui n'ont pas toujours de site à eux.
// Son plan du site donne toutes ses soirées, avec le nom, la salle et la date dans l'adresse, et chaque page décrit la soirée en JSON-LD.
// Ses conditions (relues le 28/12/2026) n'interdisent pas la lecture. robots.txt contrôlé, une page par seconde au plus.
// Tout est lu une fois, en plusieurs passages, les adresses qui parlent de techno d'abord ; ensuite, seules les soirées électro sont relues, tous les deux ou trois jours.
import { readFileSync } from 'node:fs';
import { codePays, Refus, telecharge, texteHtml, verifieRobots } from '../outils.mjs';
import { cle, stylesDansTexte } from '../../lib/styles.js';
import { evenements, nomme, trie } from './boites.mjs';

const lis = p => { try { return JSON.parse(readFileSync(new URL(p, import.meta.url))); } catch { return []; } };
const HEURE = 36e5, BUDGET = 9 * 6e4, V = 1, MAX_FICHES = 420, STAGEDATES = 'https://stagedates.com';

export default {
  id: 'stagedates', nom: 'stagedates (clubs et orgas allemands)', site: STAGEDATES, acces: 'JSON-LD des pages publiques', pages: true,
  async lis(cache = {}) { const pages = {}; await stagedates(cache, pages); return pages; },
  // L'adresse d'une soirée porte son nom, sa salle et sa date : tant qu'elle est dans le plan du site, la soirée est annoncée telle quelle. Sinon, c'est la dernière lecture de sa page qui compte.
  traduis: pages => Object.values(pages).flatMap(p => (p.evenements || []).map(e => { const f = traduis(e, { nom: p.orga || null }); return f && { ...f, vu: new Date(p.absente || !pages.plan ? p.essai || Date.now() : pages.plan).toISOString() }; })).filter(Boolean),
};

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
  if (cache.plan) pages.plan = cache.plan;                                            // dernière lecture complète du plan du site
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
    // Plus dans le plan du site : retirée, annulée ou juste cachée. On rouvre sa page ; si elle n'existe plus, la soirée quitte la carte.
    const parties = adresses.length ? absentes(pages, parCode) : [];
    if (adresses.length) pages.plan = Date.now();
    let lues = 0;
    for (const u of [...parties, ...adresses]) {
      const avant = cache[u], partie = pages[u]?.absente;
      if (avant?.v === V && (avant.rien || Date.now() - avant.essai < (partie ? 20 : 60) * HEURE)) continue;
      if (lues >= MAX_FICHES || Date.now() - depart > BUDGET) break;
      try {
        await verifieRobots(u);
        const html = await telecharge(u, { type: 'texte', essais: 1, delai: 15000 }), titre = texteHtml(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]) || '', e = evenements(html, u)[0];
        // Le style est souvent dans le sous-titre, qui n'est que dans le titre de la page.
        pages[u] = !e ? { essai: Date.now(), v: V, evenements: [], vide: true } : electrique(`${titre} ${e.texte}`)
          ? { essai: Date.now(), v: V, orga: texteHtml(html.match(/The promoter is ([^<]{2,60})</i)?.[1]) || null, evenements: [{ ...e, texte: `${titre} ${e.texte}`.slice(0, 600).replace(/[\ud800-\udbff]$/, '') }] } : { essai: Date.now(), v: V, rien: true };
        if (partie) pages[u].absente = true;
        lues++;
      } catch (e) {
        pages[u] = [404, 410].includes(e.code) ? { essai: Date.now(), v: V, rien: true } : { evenements: [], ...avant, ...(partie && { absente: true }), v: V, souci: e.message };
        if (e instanceof Refus) throw e;
      }
    }
    // Soirée renommée : son adresse change, le code au bout reste. L'ancienne ne sert plus dès que la nouvelle est lue.
    for (const u of Object.keys(pages)) { const n = parCode.get(ficheStagedates(u)?.code); if (n && n !== u && pages[n]) delete pages[u]; }
    const reste = adresses.filter(u => pages[u]?.v !== V).length;
    console.log(`· stagedates : ${vus.size} fichiers, ${total} adresses, ${adresses.length} soirées à venir ; ${lues} lues cette fois, ${adresses.filter(u => pages[u]?.evenements?.length).length} électro, ${adresses.filter(u => pages[u]?.vide).length} sans date lisible, ${parties.length} sorties du plan, ${reste} pas encore lues${adresses.length ? '' : ` ; exemples : ${exemples.join(' ')}`}`);
  } catch (e) { console.log(`· stagedates : ${e.message}`); }
}

// Les soirées gardées dont le plan du site ne parle plus (marquées « absente »), au plus 60 par passage, les plus proches d'abord.
export function absentes(pages, parCode) {
  const l = [];
  for (const u of Object.keys(pages)) {
    const f = ficheStagedates(u); if (!f || !pages[u].evenements?.length) continue;
    const { absente, ...p } = pages[u];
    if (parCode.has(f.code)) { if (absente) pages[u] = p; } else { pages[u] = { ...p, absente: true }; l.push([f.jour, u]); }
  }
  return l.sort((a, b) => a[0].localeCompare(b[0])).slice(0, 60).map(x => x[1]);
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

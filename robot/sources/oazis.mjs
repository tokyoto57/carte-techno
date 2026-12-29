// Oazis : accord écrit du site, le 29/12/2026, pour les dates techno (nom, date, lieu, line-up, prix), avec un lien vers la page Oazis de chaque soirée.
// Leurs règles : un passage par jour, 5 secondes entre deux pages. Rien d'autre n'est repris : ni leurs textes, ni leurs images, ni le lien de billetterie.
// Pour acheter une place, l'appli renvoie vers leur page. Ne rien ajouter à cette liste sans le leur demander.
// Une page par ville (/sorties/cologne/techno) donne ses 30 prochaines soirées en JSON-LD, ses pages par mois donnent la suite,
// et le line-up n'est que sur la page de chaque soirée : les plus proches de Metz et de maintenant sont ouvertes en premier.
import { centreVille, codePays, dansPays, distanceKm, dors, empreinte, finCalcul, instant, nuit, propre, Refus, telecharge, verifieRobots } from '../outils.mjs';
import { cle } from '../../lib/styles.js';
import { FLOU, salleSure } from '../fusion.mjs';
import { evenements, trie } from './boites.mjs';

const OAZIS = 'https://oazis.app', HEURE = 36e5, JOUR = 24 * HEURE;
export const REGLE = { pause: 5000, entrePassages: 20 * HEURE, budget: 25 * 6e4 };   // la pause et le passage par jour viennent d’Oazis, le budget tient dans les 40 minutes du robot
const METZ = { lat: 49.12, lon: 6.176 };
// Le coin : essayées même si le plan du site n'en parle pas.
const COIN = ['metz', 'nancy', 'thionville', 'strasbourg', 'mulhouse', 'colmar', 'luxembourg', 'esch-sur-alzette', 'saarbrucken', 'trier', 'kaiserslautern', 'karlsruhe', 'mannheim', 'freiburg', 'basel', 'liege', 'reims'];
// Si le plan du site ne se laisse pas lire : les grandes villes, sous le nom qu'Oazis leur donne sans doute. Une adresse qui n'existe pas n'est pas redemandée avant un mois.
const GRANDES = ['paris', 'lyon', 'marseille', 'lille', 'toulouse', 'bordeaux', 'nantes', 'montpellier', 'rennes', 'grenoble', 'berlin', 'cologne', 'frankfurt', 'munich', 'hamburg', 'stuttgart', 'leipzig', 'dusseldorf', 'dortmund', 'nuremberg', 'brussels', 'antwerpen', 'ghent', 'amsterdam', 'rotterdam', 'utrecht', 'zurich', 'geneva', 'bern', 'lausanne'];

export default {
  id: 'oazis', nom: 'Oazis', site: OAZIS, acces: 'JSON-LD de ses pages, avec son accord écrit', videOk: true, pages: true,
  luLe: pages => pages.passage?.le,
  async lis(cache = {}) {
    // Une mise à jour du code ne déclenche pas de passage : on se sert de ce qui a déjà été lu.
    if (cache.passage && (Date.now() - cache.passage.le < REGLE.entrePassages || process.env.GITHUB_EVENT_NAME === 'push')) return cache;
    return passe(cache.passage ? cache : {});
  },
  traduis: async pages => {
    const l = Object.entries(pages).filter(([u, p]) => u.startsWith('https:') && p.e);
    return uniques((await Promise.all(l.map(([, p]) => traduis(p)))).filter(Boolean));
  },
};

// ---------- Le passage du jour ----------
export async function passe(cache, { pause, budget } = REGLE) {
  const debut = Date.now(), pages = { ...cache }, note = { villes: 0, soirees: 0, lineups: 0, pages: 0 };
  let rates = 0;
  const ouvre = async (u, delai = 30000) => {
    if (rates >= 3) throw new Refus('oazis.app ne répond plus, le passage s’arrête là');
    await verifieRobots(u);
    note.pages++;
    try { const t = await telecharge(u, { type: 'texte', essais: 1, delai, pause }); rates = 0; return t; } catch (e) { if (![404, 410].includes(e.code)) rates++; throw e; } finally { await dors(pause); }   // la pause compte à partir de la fin de la page
  };
  const reste = part => Date.now() - debut < budget * part;
  let arret = null;
  try {
    if (!cache.villes || Date.now() - cache.villes.le > 30 * JOUR) pages.villes = await trouveVilles(ouvre, cache.villes?.l || {});
    const villes = Object.entries(pages.villes.l).filter(([, v]) => !(v.absente && Date.now() - v.absente < 30 * JOUR));
    // Les villes à moins de 300 km de Metz tous les jours, les autres tous les deux jours.
    const dues = villes.filter(([, v]) => Date.now() - (v.lu || 0) > (v.km < 300 ? 20 : 44) * HEURE).sort(([, a], [, b]) => (a.km > 300) - (b.km > 300) || (a.lu || 0) - (b.lu || 0) || a.km - b.km);
    for (const [slug, v] of dues) {
      if (!reste(0.62)) break;
      try { note.soirees += await lisVille(slug, v, ouvre, pages, reste); note.villes++; } catch (e) {
        if (e instanceof Refus) throw e;
        if (e.code === 404 || e.code === 410) v.absente = Date.now(); else v.souci = e.message;
      }
    }
    // Les pages des soirées, pour le line-up : seulement celles qui iront sur la carte, une fois, puis une seconde fois quand la date approche.
    // Et celles qui ont disparu de la page de leur ville : leur propre page dit si elles existent encore.
    const suite = [];
    for (const [u, p] of Object.entries(pages)) {
      if (!u.startsWith('https:') || !p.e || finCalcul(p.e) < debut) continue;
      const f = await traduis(p), dans = instant(p.e.debut) - debut, perdue = pages.villes.l[p.ville]?.lu > p.vu + HEURE;
      if (f && (perdue || !p.lu || dans < 10 * JOUR && debut - p.lu > 12 * JOUR)) suite.push([u, p, Math.max(0, dans) / JOUR + (f.lat != null ? Math.min(400, distanceKm(METZ, f)) / 8 : 50) - perdue * 20]);
    }
    for (const [u, p] of suite.sort((a, b) => a[2] - b[2])) {
      if (!reste(1)) break;
      try {
        const e = evenements(await ouvre(u), u)[0];
        p.lu = Date.now();
        if (e) { p.e = garde({ ...e, url: u }); p.vu = Date.now(); note.lineups++; }
      } catch (e) {
        if (e instanceof Refus) throw e;
        if (e.code === 404 || e.code === 410) delete pages[u]; else p.lu = Date.now();
      }
    }
  } catch (e) {
    if (!note.villes) throw e;   // rien lu du tout : la source est notée en refus ou en panne, avec ses dernières soirées connues
    arret = e.message;
  }
  for (const [u, p] of Object.entries(pages)) if (u.startsWith('https:') && (!p.e || finCalcul(p.e) < debut || p.vu < debut - 10 * JOUR)) delete pages[u];   // passée, ou plus revue depuis dix jours
  pages.passage = { le: debut, ...note, minutes: Math.round((Date.now() - debut) / 6e4), ...(arret ? { arret } : {}) };
  const l = Object.entries(pages.villes.l).filter(([, v]) => !v.absente);
  console.log(`· oazis : ${note.pages} pages en ${pages.passage.minutes} min, ${note.villes} villes lues sur ${l.length}, ${Object.keys(pages).filter(u => u.startsWith('https:')).length} soirées connues, ${note.lineups} pages de soirées ouvertes${arret ? `, arrêté : ${arret}` : ''}`);
  console.log(`· oazis, lues sur annoncées : ${l.filter(([, v]) => v.lu).map(([s, v]) => `${s} ${v.lues}/${v.nb}${v.souci ? ' (souci)' : ''}`).join(', ')}`);
  return pages;
}

// Le plan du site range les pages de villes dans des fichiers « pages-N ». Lus une fois par mois : on n'en garde que les villes techno de la carte.
async function trouveVilles(ouvre, connues) {
  const slugs = new Set([...COIN, ...Object.keys(connues)]), l = {}, ailleurs = [];
  let fichiers = [], lus = 0;
  try {
    fichiers = [...(await ouvre(`${OAZIS}/sitemap.xml`)).matchAll(/<loc>\s*(https:\/\/oazis\.app\/sitemaps\/pages-[\w-]+\.xml)\s*<\/loc>/g)].map(m => m[1]);
    for (const f of fichiers) { for (const [, s] of (await ouvre(f, 90000)).matchAll(/oazis\.app\/sorties\/([a-z0-9-]+)\/techno\s*</g)) slugs.add(s); lus++; }
  } catch (e) { console.log(`· oazis : plan du site lu en partie, ${lus} fichiers sur ${fichiers.length} (${e.message})`); }   // les pages des villes diront si c'est tout le site qui refuse
  const complet = fichiers.length > 0 && lus === fichiers.length;
  if (!complet) GRANDES.forEach(s => slugs.add(s));
  for (const s of slugs) { const v = await placeVille(s); if (v) l[s] = { ...connues[s], ...v }; else ailleurs.push(s); }   // Prague ou Chicago : pas sur la carte, jamais ouvertes
  console.log(`· oazis : ${slugs.size} villes techno, dont ${Object.keys(l).length} sur la carte : ${Object.keys(l).join(' ')} | ailleurs : ${ailleurs.join(' ')}`);
  return { le: complet ? Date.now() : Date.now() - 25 * JOUR, l };   // plan incomplet : on le relit dans cinq jours
}
// « saarbrucken » et « saarbruecken » → Sarrebruck. Un nom qui existe dans deux pays : la plus grande ville gagne.
export async function placeVille(slug) {
  const nom = slug.replace(/-/g, ' '), noms = [...new Set([nom, nom.replace(/([aou])e/g, '$1')])], v = [];
  for (const pays of ['FR', 'DE', 'LU', 'BE', 'NL', 'CH']) for (const n of pays === 'DE' || pays === 'CH' ? noms : [nom]) {
    const x = await centreVille(n, null, pays);
    if (x && (pays !== 'FR' || cle(x.nom) === cle(n))) { v.push({ nom: x.nom, pays, lat: x.lat, lon: x.lon, hab: x.hab || 0 }); break; }
  }
  const m = v.sort((a, b) => b.hab - a.hab)[0];
  return m ? { nom: m.nom, pays: m.pays, lat: m.lat, lon: m.lon, km: Math.round(distanceKm(METZ, m)) } : null;
}

async function lisVille(slug, v, ouvre, pages, reste) {
  const u = `${OAZIS}/sorties/${slug}/techno`, html = await ouvre(u), vues = new Set(), dates = [];
  let ici = 0;
  const range = t => {
    for (const e of evenements(t, u)) {
      const k = adresse(e.url), avant = k && pages[k];
      if (!k || vues.has(k)) continue;
      vues.add(k); dates.push(e.debut.slice(0, 7)); if (codePays(e.pays)) ici++;
      pages[k] = { ...avant, e: { ...garde({ ...e, url: k }), ...(avant?.lu && avant.e?.lineup?.length ? { lineup: avant.e.lineup } : {}) }, ville: slug, vu: Date.now() };
    }
  };
  range(html);
  const total = Math.max(0, ...[...html.matchAll(/"numberOfItems":\s*(\d+)/g)].map(m => +m[1]));
  // La page ne décrit que les prochaines soirées, dans l'ordre : on ouvre ensuite les mois où elle s'arrête et ceux d'après.
  const ordre = dates.every((d, i) => !i || d >= dates[i - 1]), dernier = ordre ? dates.at(-1) || '' : '';
  const mois = [...new Set([...html.matchAll(new RegExp(`/sorties/${slug}/techno/([a-z]+-20\\d\\d)["'?]`, 'g'))].map(m => m[1]))].map(m => [numeroMois(m), m]).filter(([n]) => n && n >= dernier).sort();
  for (const [, m] of mois) {
    if (vues.size >= total || !reste(0.62)) break;
    try { range(await ouvre(`${u}/${m}`)); } catch (e) { if (e instanceof Refus) throw e; }
  }
  Object.assign(v, { lu: Date.now(), nb: total, lues: vues.size }); delete v.souci;
  if (vues.size && !ici) v.absente = Date.now();   // une homonyme, hors des pays de la carte
  return vues.size;
}
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
export const numeroMois = m => { const [nom, an] = m.split('-'), n = MOIS.indexOf(nom); return n < 0 ? null : `${an}-${String(n + 1).padStart(2, '0')}`; };   // « janvier-2027 » → 2027-01
const adresse = u => { const m = String(u).match(/^https:\/\/oazis\.app\/(?:[a-z]{2}\/)?(?:evenements|event)\/([\w%.-]+)/); return m && `${OAZIS}/evenements/${m[1]}`; };

// Ce qu'on garde d'une soirée. De la description, seulement les mots qui disent le style : le texte lui-même n'est ni gardé ni affiché.
const GENRE = new Set(('techno tekno hardtek hardtekk tekk tribe acid acidcore mentalcore hard hardcore gabber frenchcore uptempo hardstyle rawstyle raw schranz bounce hardbounce groove hardgroove hypertechno neorave industrial industriel trance psytrance psy goa '
  + 'progressive minimal melodic melodique dub detroit house deep tech afro electro elektro electronic electronica electronique elektronische elektronischer elektronisches edm rave dj djs set live club clubnight klubnacht clubnacht after afterhour open air festival '
  + 'drum bass dnb jungle breakbeat breaks dubstep garage ebm disco rock metal punk hip hop rap reggae dancehall rnb salsa bachata latin reggaeton afrobeat afrobeats schlager 80er 90er 2000er 80s 90s annees jazz folk indie pop soul funk chanson concert comedy karneval fasching '
  + 'workshop kurs lesung expo exposition ausstellung theater theatre film kino ballet queer').split(' '));
export const motsDuStyle = t => cle(t).split(' ').map(m => GENRE.has(m) ? m : '|').join(' ').replace(/(?:\| )+\|?/g, '| ').replace(/^\| | \|?$/g, '').trim().slice(0, 200);
const PAS_UN_BILLET = /(^|\.)(instagram|facebook|tiktok|youtube|google|oazis|soundcloud|linktr)\.\w+$/;
export function garde(e) {
  let hote = null; try { hote = new URL(e.billetterie).host.replace(/^www\./, ''); } catch { /* pas de lien */ }
  const vente = !!hote && !PAS_UN_BILLET.test(hote);   // l'adresse de la billetterie n'est pas gardée : juste « il y en a une », et une empreinte pour reconnaître la même soirée ailleurs
  const { nom, debut, fin, lieu, adresse, pays, geo, lineup, prix, statut, url, texte } = e;
  return Object.fromEntries(Object.entries({ nom, debut, fin, lieu, adresse, pays, geo, lineup: lineup?.length ? lineup : null, prix, ticket: vente || null, marque: vente ? empreinte(e.billetterie) : null, statut, url, texte: motsDuStyle(texte) }).filter(([, x]) => x != null && x !== ''));
}

// ---------- De la page à la fiche ----------
// « Hornstrasse 85; 50825 Cologne; Germany », « 48 rue de hollerich 1740 Luxembourg », « Rembrandtplein 17, 1017 CT Amsterdam »
export function lisAdresse(texte) {
  const t = (propre(texte) || '').split(/\s*[;,]\s*/).filter(b => b && (!codePays(b) || /^luxembourg$/i.test(b))).join(', ');
  const m = [...t.matchAll(/(?:^|[\s,])((?:[A-Z]{1,2}-)?(?:\d{5}|\d{4}(?:\s?[A-Z]{2}(?=\s))?))\s+(\p{L}[^,]*)/gu)].at(-1);
  if (!m) return { ville: null, adresse: /\d/.test(t) ? t : null };
  const rue = t.slice(0, m.index).replace(/[\s,]+$/, '') || null, ville = m[2].trim();
  return { ville, adresse: rue ? `${rue}, ${m[1]} ${ville}` : null };
}
// « TBA - Kloster Heilig Kreuz, 50674 Köln » → Kloster Heilig Kreuz ; « Siegburger Straße 110, 50679 Köln, Germany » n'est pas un nom de salle.
export function nomSalle(brut) {
  const n = (propre(brut) || '').replace(/^tb[ac]\s*[-–—:]\s*/i, '').replace(/,?\s*(?:[A-Z]{1,2}-)?\d{4,5}(?:\s?[A-Z]{2})?\s+\p{L}.*$/u, '').trim();
  return !n || /^tb[acd]$/i.test(n) || n !== brut && /\s\d+\s?[a-z]?$/i.test(n) && /(stra(ss|ß)e|str\.?|weg|platz|allee|gasse|ufer|damm|straat|laan|plein|kade|rue|avenue|boulevard|quai|route|chemin|place)\b/i.test(n) ? null : n;
}
// « LICHTBLICK — LUIGI MADONNA + A.D.H.S. + KOS:MO » : le line-up est collé au nom. On ne coupe que si c'est bien une liste.
export function nomEtLineup(brut) {
  const nom = propre(brut).replace(/\s*[|·•–—-]\s*(?:sold ?out|ausverkauft|complet)\s*$/i, ''), m = nom.match(/^(.{3,80}?)[\s,:]+(?:[—–|-]|w\/|with|mit|avec|feat\.?|ft\.?)\s+(.+)$/i);
  if (!m || !(/ \+ .+ \+ /.test(m[2]) || m[2].split(',').length > 3)) return { nom, lineup: [] };
  const l = m[2].split(/\s*(?:\s\+\s|,)\s*/).map(x => x.trim()).filter(x => x.length > 1 && x.length < 50 && !/\b(surprise|tba|more|many|special guest|und mehr|et plus)\b/i.test(x));
  return l.length > 1 && !l.some(x => /\s[—–|-]\s/.test(x)) ? { nom: m[1].trim(), lineup: l } : { nom, lineup: [] };
}
const PAS_ICI = /\b(ballet|bootcamp|dj (?:kurs|workshop|course)|produktion|production course|escape game|city ?tour|stadttour|bar ?crawl|pub ?crawl)\b/;

export async function traduis({ e, vu, ville: slug }) {
  const pays = codePays(e.pays);
  if (!pays || PAS_ICI.test(cle(e.nom))) return null;   // hors de la carte, ou pas une soirée
  const { nom, lineup } = nomEtLineup(e.nom), salle = nomSalle(e.lieu), b = { nom: salle || '', genre: 'soirees', styles: [] };
  // Le style vient de ce qui est écrit sur la page. Sinon il ne reste que l'étiquette « Techno » d'Oazis, et l'appli le dit.
  const x = { ...e, nom, texte: e.texte || '', lineup: e.lineup || lineup };
  let style = trie(x, b);
  if (!style && (style = trie({ ...x, texte: `${x.texte} | techno` }, b))) style = { ...style, deduit: 'le classement d’Oazis' };
  if (!style) return null;
  const a = lisAdresse(e.adresse), [lat, lon] = e.geo || [], ici = dansPays(lat, lon, pays), chez = slug && await placeVille(slug);
  const ville = a.ville && (await centreVille(a.ville, null, pays))?.nom || a.ville || (chez?.pays === pays && (!ici || distanceKm(chez, { lat, lon }) < 30) ? chez.nom : null);
  if (!ville && !ici) return null;
  const lieu = salle && cle(salle) !== cle(ville) ? salle : null;
  return {
    nom, debut: e.debut, fin: e.fin || null, lieu, adresse: a.adresse, ville, dep: null, pays,
    lat: ici ? lat : null, lon: ici ? lon : null, precision: ici && (lieu && !FLOU.test(cle(lieu)) || a.adresse) ? 'exact' : 'ville', ...style, lineup: x.lineup, orga: [], prix: e.prix || null,
    billetterie: null, ticket: e.ticket, marque: e.marque, statut: e.statut || null, vu: new Date(vu).toISOString(), sous: e.url, source: { nom: 'Oazis', url: e.url },
  };
}

// Oazis réunit plusieurs agendas : la même nuit dans la même salle peut y être deux fois, sous deux noms. On garde la fiche la plus complète.
export function uniques(fiches) {
  const poids = f => (f.debut.length > 10) * 4 + !!f.ticket * 2 + !!f.prix + (f.lineup.length > 0) * 2, parNuit = new Map(), gardees = [];
  for (const f of [...fiches].sort((a, b) => poids(b) - poids(a))) {
    const k = `${cle(f.ville)}|${nuit(f)}`, voisines = parNuit.get(k) || [];
    const g = voisines.find(g => f.marque && g.marque === f.marque || salleSure(g, f) && (g.debut.length === 10 || f.debut.length === 10 || Math.abs(instant(g.debut) - instant(f.debut)) <= 1.5 * HEURE));
    if (!g) { gardees.push(f); parNuit.set(k, [...voisines, f]); continue; }
    if (!g.lineup.length) g.lineup = f.lineup;
    g.prix ??= f.prix; g.ticket ??= f.ticket;
  }
  return gardees;
}

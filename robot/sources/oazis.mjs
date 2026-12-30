// Oazis : accord écrit du site, le 29/12/2026, pour les dates techno (nom, date, lieu, line-up, prix), avec un lien vers la page Oazis de chaque soirée.
// Leurs règles : un passage par jour, 5 secondes au moins entre deux pages. Rien d'autre n'est repris : ni leurs textes, ni leurs images, ni le lien de billetterie.
// Pour acheter une place, l'appli renvoie vers leur page. Ne rien ajouter à cette liste sans le leur demander.
// Une page par ville (/sorties/cologne/techno) donne ses 30 prochaines soirées en JSON-LD, ses pages par mois donnent la suite, et le line-up n'est que sur la page de chaque soirée.
import { centreVille, codePays, dansPays, distanceKm, dors, empreinte, finCalcul, instant, nuit, propre, Refus, telecharge, verifieRobots, VILLES } from '../outils.mjs';
import { cle } from '../../lib/styles.js';
import { FLOU, salleSure } from '../fusion.mjs';
import { evenements, trie } from './boites.mjs';

const OAZIS = 'https://oazis.app', HEURE = 36e5, JOUR = 24 * HEURE;
// Le passage par jour et les 5 secondes au moins viennent d'Oazis : on en met 10. Le budget tient dans les 40 minutes du robot.
export const REGLE = { pause: 10000, repos: 60000, budget: 25 * 6e4, entrePassages: 20 * HEURE };
const METZ = { lat: 49.12, lon: 6.176 };
// Les villes à ouvrir, sous le nom qu'Oazis leur donne (« cologne », « antwerpen »). Quand on n'en est pas sûr, les noms à essayer l'un après l'autre.
const LISTE = `metz nancy thionville strasbourg colmar mulhouse luxembourg esch-sur-alzette saarbrucken trier kaiserslautern karlsruhe mannheim heidelberg darmstadt mainz wiesbaden frankfurt|frankfurt-am-main offenbach
koblenz cologne bonn aachen freiburg|freiburg-im-breisgau basel liege reims namur besancon dijon stuttgart tubingen reutlingen paris lyon marseille lille toulouse bordeaux nantes montpellier rennes grenoble nice brest rouen caen angers tours
clermont-ferrand toulon le-mans saint-etienne orleans annecy berlin munich hamburg leipzig dresden hanover|hannover bremen nuremberg|nurnberg dusseldorf dortmund essen bochum duisburg wuppertal munster magdeburg erfurt jena kassel gottingen augsburg
regensburg wurzburg ulm rostock bielefeld coburg chemnitz halle brussels|bruxelles|brussel antwerpen ghent|gent leuven bruges|brugge charleroi hasselt kortrijk ostend|oostende mons amsterdam rotterdam utrecht the-hague|den-haag eindhoven groningen
tilburg breda nijmegen maastricht arnhem enschede den-bosch|s-hertogenbosch haarlem zaandam leeuwarden zwolle zurich geneva|geneve lausanne bern lucerne|luzern winterthur st-gallen fribourg biel|biel-bienne aarau neuchatel`.split(/\s+/);

// Un passage par jour. Une mise à jour du code se sert de ce qui a déjà été lu, sauf si le dernier passage a plus d'un jour (GitHub oublie souvent les passages programmés).
export const permis = (passage, evenement = process.env.GITHUB_EVENT_NAME, maintenant = Date.now()) => !passage || maintenant - passage.le >= (evenement === 'push' ? JOUR : REGLE.entrePassages);

export default {
  id: 'oazis', nom: 'Oazis', site: OAZIS, acces: 'JSON-LD de ses pages, avec son accord écrit', videOk: true, pages: true,
  luLe: pages => pages.passage?.ok,
  souci: pages => pages.passage && pages.passage.ok !== pages.passage.le ? pages.passage.arret : null,
  async lis(cache = {}) {
    if (cache.passage && cache.passage.ok === undefined) cache.passage.ok = cache.passage.villes ? cache.passage.le : null;   // passage écrit par le premier lecteur
    if (!permis(cache.passage)) return cache;
    return passe(cache.passage ? cache : {});
  },
  traduis: async pages => {
    const l = Object.entries(pages).filter(([u, p]) => u.startsWith('https:') && p.e);
    return uniques((await Promise.all(l.map(([, p]) => traduis(p)))).filter(Boolean));
  },
};

// ---------- Le passage du jour ----------
// À chaque tour, la page la plus utile : les villes jamais lues d'abord, les proches de Metz et les grandes en tête, puis les line-ups des soirées proches et les villes à relire.
// S'il est arrêté en route, il reprend le lendemain là où il en était.
export async function passe(cache, { pause, repos, budget } = REGLE) {
  const debut = Date.now(), pages = { ...cache }, note = { villes: 0, soirees: 0, lineups: 0, pages: 0 }, faits = new Set(), refusees = [];
  let rates = 0, arret = null;
  const ouvre = async u => {
    await verifieRobots(u);
    note.pages++;
    try { const t = await telecharge(u, { type: 'texte', essais: 1, pause }); rates = 0; return t; } catch (e) {
      // Leur protection demande parfois une vérification au robot qu'ils ont autorisé. On ne la passe pas : cette page est laissée de côté, une minute de repos. À la deuxième, on arrête pour la journée.
      if (e instanceof Refus) { refusees.push(new URL(u).pathname); if (!/anti-robot/.test(e.message) || refusees.length > 1) throw e; await dors(repos); throw new Error(e.message); }
      if (![404, 410].includes(e.code) && ++rates >= 3) throw new Refus('oazis.app ne répond plus');
      throw e;
    } finally { await dors(pause); }   // la pause compte à partir de la fin de la page
  };
  const l = await listeVilles(cache.villes);
  pages.villes = { v: 2, l };
  try {
    for (let t; Date.now() - debut < budget && (t = prochaine(pages, l, faits));) {
      faits.add(t.cle);
      try {
        if (t.ville) { note.soirees += await lisVille(t.ville, ouvre, pages); note.villes++; } else { await lisSoiree(t.cle, ouvre, pages); note.lineups++; }
      } catch (e) {
        if (e instanceof Refus) throw e;
        if (t.ville) t.ville.souci = e.message; else if (e.code === 404 || e.code === 410) delete pages[t.cle];
      }
    }
  } catch (e) { arret = e.message; }
  for (const [u, p] of Object.entries(pages)) if (u.startsWith('https:') && (p.e && finCalcul(p.e) < debut || p.vu < debut - 10 * JOUR)) delete pages[u];   // passée, ou plus revue depuis dix jours
  pages.passage = { le: debut, ok: note.villes + note.lineups ? debut : cache.passage?.ok || null, ...note, minutes: Math.round((Date.now() - debut) / 6e4), ...(refusees.length ? { refusees } : {}), ...(arret ? { arret } : {}) };
  const villes = Object.values(l), lues = villes.filter(v => v.lu);
  console.log(`· oazis : ${note.pages} pages en ${pages.passage.minutes} min, ${note.villes} villes et ${note.lineups} pages de soirées lues, ${Object.values(pages).filter(p => p.e).length} soirées connues, ${lues.length} villes déjà lues sur ${villes.length}${refusees.length ? `, vérification anti-robot sur ${refusees.join(' et ')}` : ''}${arret ? `, arrêté : ${arret}` : ''}`);
  console.log(`· oazis, soirées lues sur annoncées : ${lues.filter(v => v.nb).map(v => `${v.slug} ${v.lues}/${v.nb}`).join(', ')} | rien : ${lues.filter(v => !v.nb).map(v => v.slug).join(' ')} | souci : ${villes.filter(v => v.souci).map(v => `${v.slug} (${v.souci})`).join(', ')}`);
  return pages;
}

async function listeVilles(avant) {
  const l = {};
  for (const noms of LISTE) {
    const [slug, ...autres] = noms.split('|'), v = await placeVille(slug), deja = avant?.l?.[slug] || {};
    // Le premier lecteur ne voyait pas les petites villes, qui n'ont pas de liste en données structurées : elles sont à relire.
    if (v) l[slug] = { slug, ...(avant?.v === 2 || deja.nb ? deja : {}), ...(autres.length && !deja.nb ? { autres } : {}), ...v };
  }
  return l;
}

// La page la plus utile à ouvrir maintenant, et pas deux fois dans le même passage.
function prochaine(pages, l, faits) {
  const maintenant = Date.now(), choix = [];
  for (const [cle, v] of Object.entries(l)) {
    // Une ville avec des soirées : tous les jours à moins de 300 km de Metz, sinon tous les deux jours. Sans rien : tous les trois jours tout près, sinon tous les dix jours.
    const delai = v.absente ? 30 * JOUR : (v.nb ? v.km < 300 ? 20 : 44 : v.km < 150 ? 68 : 240) * HEURE;
    if (!faits.has(cle) && maintenant - (v.lu || 0) > delai) choix.push([v.km / 100 - Math.max(0, Math.log10((v.hab || 1) / 50)) + (v.lu ? 3 : 0), { cle, ville: v }]);
  }
  for (const [cle, p] of Object.entries(pages)) {
    if (!cle.startsWith('https:') || faits.has(cle) || p.non) continue;
    const km = p.km ?? 300, dans = p.e ? (instant(p.e.debut) - maintenant) / JOUR : 0;
    if (p.e && finCalcul(p.e) < maintenant) continue;
    if (!p.e) choix.push([km / 100, { cle }]);                                               // on n'en connaît que le lien
    else if (pages.villes.l[p.ville]?.lu > p.vu + HEURE) choix.push([1 + km / 100, { cle }]);   // disparue de la page de sa ville : la sienne dit si elle existe encore
    else if (!p.lu || dans < 10 && maintenant - p.lu > 12 * JOUR) choix.push([2.5 + Math.max(0, dans) / 15 + km / 150, { cle }]);   // le line-up, une fois, puis à l'approche de la date
  }
  return choix.sort((a, b) => a[0] - b[0])[0]?.[1];
}

async function lisVille(v, ouvre, pages) {
  const cleVille = v.slug0 || v.slug, vues = new Set();
  let html = null, u = null, total = 0;
  for (const slug of [v.slug, ...(v.nb ? [] : v.autres || [])]) {
    try { html = await ouvre(u = `${OAZIS}/sorties/${slug}/techno`); } catch (e) { if (e.code === 404 || e.code === 410) continue; throw e; }
    total = annoncees(html);
    if (total) { if (slug !== v.slug) Object.assign(v, { slug0: cleVille, slug }); break; }
  }
  if (!html) { Object.assign(v, { absente: true, lu: Date.now(), nb: 0, lues: 0 }); return 0; }
  const dates = [], range = async t => {
    for (const e of evenements(t, u)) {
      const k = adresse(e.url), avant = k && pages[k];
      if (!k || vues.has(k)) continue;
      vues.add(k); dates.push(e.debut.slice(0, 7));
      pages[k] = { ...avant, e: { ...garde({ ...e, url: k }), ...(avant?.lu && avant.e?.lineup?.length ? { lineup: avant.e.lineup } : {}) }, ville: cleVille, vu: Date.now() };
      await situe(pages[k], v);
    }
  };
  await range(html);
  // Les données structurées ne décrivent que les 30 prochaines soirées, dans l'ordre : on ouvre ensuite les mois où elles s'arrêtent et ceux d'après.
  const ordre = dates.every((d, i) => !i || d >= dates[i - 1]), dernier = ordre ? dates.at(-1) || '' : '';
  const mois = [...new Set([...html.matchAll(/\/techno\/([a-z]+-20\d\d)["'?]/g)].map(m => m[1]))].map(m => [numeroMois(m), m]).filter(([n]) => n && n >= dernier).sort();
  if (vues.size) for (const [, m] of mois) {
    if (vues.size >= total) break;
    try { await range(await ouvre(`${u}/${m}`)); } catch (e) { if (e instanceof Refus) throw e; }
  }
  // Les petites villes n'ont pas ces données : le bloc principal de la page donne les liens, et la page de chaque soirée dit le reste.
  for (const k of liensPrincipaux(html)) if (!vues.has(k)) { vues.add(k); pages[k] = { km: v.km, ...pages[k], ville: cleVille, vu: Date.now() }; }
  Object.assign(v, { lu: Date.now(), nb: total, lues: vues.size }); delete v.souci; delete v.absente;
  return vues.size;
}
// « 53 à venir sur Oazis. »
export const annoncees = html => Math.max(0, ...[...html.matchAll(/"numberOfItems":\s*(\d+)|"text":"(\d+) à venir sur Oazis/g)].map(m => +(m[1] || m[2])));
// Le bloc « Les événements — techno à Metz », jamais « À voir aussi à Metz » juste après.
export function liensPrincipaux(html) {
  const h = html.match(/<h2\b[^>]*>(?:(?!<\/h2>)[\s\S])*?techno(?:(?!<\/h2>)[\s\S])*?<\/h2>/i);
  return !h ? [] : [...new Set([...html.slice(h.index + h[0].length).split(/<h2\b/i)[0].matchAll(/href=["'](\/[^"']+|https:\/\/oazis\.app\/[^"']+)["']/g)].map(m => adresse(new URL(m[1], OAZIS).href)).filter(Boolean))];
}
async function lisSoiree(u, ouvre, pages) {
  const p = pages[u], e = evenements(await ouvre(u), u)[0];
  p.lu = Date.now();
  if (!e) { if (!p.e) p.non = true; return; }
  p.e = garde({ ...e, url: u }); p.vu = Date.now();
  await situe(p);
}
// Ira-t-elle sur la carte, et à combien de Metz ?
async function situe(p, v) {
  const f = await traduis(p);
  if (f) delete p.non; else p.non = true;
  p.km = f?.lat != null ? Math.round(distanceKm(METZ, f)) : v?.km ?? p.km;
}
// « saarbrucken » et « saarbruecken » → Sarrebruck. Un nom qui existe dans deux pays : la plus grande ville gagne.
export async function placeVille(slug) {
  const nom = slug.replace(/-/g, ' '), noms = [...new Set([nom, nom.replace(/([aou])e/g, '$1')])], v = [], garde = (x, pays) => x && v.push({ nom: x.nom, pays, lat: x.lat, lon: x.lon, hab: x.hab || 0 });
  garde(VILLES.find(x => x.cle === nom), 'FR');
  for (const pays of ['DE', 'LU', 'BE', 'NL', 'CH']) for (const n of pays === 'DE' || pays === 'CH' ? noms : [nom]) if (garde(await centreVille(n, null, pays), pays)) break;
  if (!v.length) garde(await centreVille(nom, null, 'FR'), 'FR');   // une petite commune de France : l'API officielle la connaît
  const m = v.sort((a, b) => b.hab - a.hab)[0];
  return m ? { ...m, km: Math.round(distanceKm(METZ, m)) } : null;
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
  const t = (propre(texte) || '').replace(/(\b\d{4,5})\s*,\s*(?=\p{L})/gu, '$1 ').split(/\s*[;,]\s*/).filter(b => b && (!codePays(b) || /^luxembourg$/i.test(b))).join(', ');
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

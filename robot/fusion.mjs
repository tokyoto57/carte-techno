// Réunit les fiches d'une même soirée venues de plusieurs sources, sans perdre un seul lien.
import { createHash } from 'node:crypto';
import { cle, STYLES } from '../lib/styles.js';
import { cleBillet, distanceKm, empreinte, estGuichet, instant, nuit, finCalcul } from './outils.mjs';

// Qui croire en premier quand deux sources diffèrent : la salle elle-même, puis les relevés à la main, puis la billetterie pour l'heure et le prix.
export const PRIORITE = {
  heure: ['guddewellen', 'mauerpfeiffer', 'robertjohnson', 'silbergold', 'weareone', 'mjctrier', 'manuel', 'boites', 'stagedates', 'xceed', 'openagenda', 'billetteries', 'ticketmaster', 'kulturs', 'harderstylemap', 'goabase', 'raveparty', 'oazis', 'wou', 'sitraka', 'coze', 'tasoiree', 'toxicfamily', 'technoairlines', 'instagram'],
  nom: ['guddewellen', 'mauerpfeiffer', 'robertjohnson', 'silbergold', 'mjctrier', 'manuel', 'boites', 'weareone', 'stagedates', 'xceed', 'harderstylemap', 'raveparty', 'oazis', 'goabase', 'kulturs', 'openagenda', 'billetteries', 'ticketmaster', 'sitraka', 'wou', 'coze', 'tasoiree', 'toxicfamily', 'technoairlines', 'instagram'],
  lien: ['guddewellen', 'mauerpfeiffer', 'robertjohnson', 'silbergold', 'weareone', 'mjctrier', 'manuel', 'boites', 'stagedates', 'xceed', 'openagenda', 'billetteries', 'ticketmaster', 'raveparty', 'oazis', 'goabase', 'kulturs', 'harderstylemap', 'wou', 'sitraka', 'coze', 'tasoiree', 'toxicfamily', 'technoairlines', 'instagram'],
};
const VIDES = new Set(('tekk hardtekk hardtechno floor floors act acts stage stages line up lineup headliner s w with x vs b2b f2f and et the le la les l un une de du des d a au aux en on in for pres present presents presente presentent invite invites '
  + 'feat ft more plus guest guests live club festival fest party soiree nuit night edition event events show tour concert rave techno hardcore hard music '
  + 'klubnacht clubnacht clubnight klubnight klub nacht nights all long afterhour afterhours open air silvester sylvester sylvestre saint reveillon neujahr oudjaar nieuwjaar im am mit und der die das nye newyear newyears new year years eve silvesterrave silvesterparty tba tbc nouvel an 2026 2027 2028 janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre').split(' '));

// Ce qui sert à chaque comparaison n'est calculé qu'une fois par fiche : il y a plus d'un million de paires à regarder.
const garde = calcul => { const m = new WeakMap(); return e => { if (!m.has(e)) m.set(e, calcul(e)); return m.get(e); }; };
const infos = garde(e => {
  const debut = instant(e.debut), fin = finCalcul(e);
  return { debut, fin, nuit: nuit(e), long: fin - debut > 40 * 36e5, billet: cleBillet(e.billetterie) || cleBillet(e.siteWeb), marque: e.marque || empreinte(e.billetterie), ville: cle(e.ville), noms: (e.lineup || []).map(cle).filter(n => n.length > 2), nom: ` ${cle(e.nom)} ` };
});

const mots = garde(e => {
  const hors = new Set([...cle(e.lieu).split(' '), ...cle(e.ville).split(' ')]);
  const tous = cle(e.nom).split(' ').filter(m => m && !VIDES.has(m));
  const utiles = tous.filter(m => !hors.has(m));
  return new Set(utiles.length ? utiles : tous);
});

const partages = (a, b) => { const B = mots(b); return [...mots(a)].filter(m => B.has(m)); };
export function ressemblance(a, b) {
  const communs = partages(a, b);
  if (!communs.length) return 0;
  return communs.join('').length < 3 ? 0 : communs.length / Math.min(mots(a).size, mots(b).size);
}

export function memeSoiree(a, b) {
  const A = infos(a), B = infos(b), billetA = A.billet, billetB = B.billet;
  if (billetA && billetA === billetB) return true;
  if (A.nuit !== B.nuit && !((A.long || B.long) && A.debut < B.fin && B.debut < A.fin)) return false;
  if (a.cede !== b.cede && ANNEXE.test(A.nom) !== ANNEXE.test(B.nom)) return false;   // l'aftershow d'un festival n'est pas le festival de Techno Airlines
  const placees = a.lat != null && b.lat != null, km = placees ? distanceKm(a, b) : Infinity;
  const memeVille = !!a.ville && A.ville === B.ville;
  // Oazis réunit plusieurs agendas et renomme parfois la soirée : même billetterie, ou même salle à la même heure, c'est la même.
  if ((a.src === 'oazis' || b.src === 'oazis') && (A.marque && A.marque === B.marque || memeVille && salleSure(a, b) && (a.debut.length === 10 || b.debut.length === 10 || Math.abs(A.debut - B.debut) <= 54e5))) return true;
  const r = ressemblance(a, b);
  const artistes = artistesCommuns(a, b);
  // « Nouvel an 2027 » et « Nouvel An 2027 · Pat B » à la même heure dans la même salle : le nom ne dit rien, la salle suffit (à une heure et demie près, ou sans heure, si le nom de la salle est sûr).
  const sansHeure = a.debut.length === 10 || b.debut.length === 10, sure = salleSure(a, b);
  if (memeVille && memeSalle(a, b) && (sansNom(a) || sansNom(b)) && (sansHeure ? sure : Math.abs(A.debut - B.debut) <= (sure ? 54e5 : 0))) return true;
  if (memeVille && A.nom === B.nom && memeSalle(a, b)) return true;
  if (memeVille && !sansNom(a) && serre(A.nom) === serre(B.nom) && (memeSalle(a, b) || a.precision !== 'exact' || b.precision !== 'exact')) return true;   // « RAVEINDUSTRY » et « RAVE INDUSTRY »
  if (placees && km < 0.6 && a.precision === 'exact' && b.precision === 'exact') {
    // Deux billetteries différentes pour le même lieu et le même soir : peut-être deux salles, on exige un nom proche.
    return r >= (billetA && billetB ? 0.6 : 0.3) || artistes >= 2 || nomDansLineup(a, b) || nomDansLineup(b, a);
  }
  // Deux salles connues, à deux adresses : un seul mot en commun (« Klubnacht », le nom d'une tête d'affiche et de son after) ne suffit pas.
  if (placees && a.precision === 'exact' && b.precision === 'exact' && a.lieu && b.lieu && !memeSalle(a, b)) return (km < 12 || memeVille) && (artistes >= 2 || r >= 0.6 && partages(a, b).length >= 2);
  // Une des deux fiches ne dit pas où c'est : il faut le même nom ET la même heure.
  if ((!a.ville && a.lat == null) || (!b.ville && b.lat == null)) return (r === 1 || artistes >= 3) && Math.abs(A.debut - B.debut) <= 36e5;
  // Techno Airlines écrit « Paris » ou « Amsterdam » pour un festival de banlieue : même nom, même jour, à moins de 40 km, c'est le même. Pareil si l'autre page vend ses jours un par un (« Complex Festival - Day 1 »).
  if ((a.cede || b.cede) && km < 40 && (r === 1 && partages(a, b).join('').length >= 5 || sansJour(A.nom) === sansJour(B.nom))) return true;
  const proches = memeVille || (placees && km < 12);
  if (proches && (r >= 0.6 || artistes >= 2)) return true;
  // « Paris » sans adresse pour une salle de banlieue : même heure, même nom et au moins deux artistes en commun.
  return km < 40 && (a.precision !== 'exact' || b.precision !== 'exact') && a.debut === b.debut && r >= 0.6 && artistes >= 2;
}

const serre = t => t.replace(/ /g, '');
const ANNEXE = /\b(after ?show|after ?party|pre ?party|warm ?up)\b/;
const sansJour = t => t.replace(/\b(?:(?:day|jour|tag|dag) ?\d|(?:mon|tues|wednes|thurs|fri|satur|sun)day|vendredi|samedi|dimanche|freitag|samstag|sonntag|vrijdag|zaterdag|zondag|20\d\d)\b/g, ' ').replace(/ +/g, ' ').trim();
const BANAL = new Set('club klub salle halle hall parc park expo expos exposition expositions theatre centre center zentrum arena stadion festival cafe studio grand grande open'.split(' '));
const memeSalle = (a, b) => {
  if (!a.lieu || !b.lieu) return false;
  if (serre(cle(a.lieu)) === serre(cle(b.lieu))) return true;   // « Stollen134 » et « Stollen 134 »
  const M = e => cle(e.lieu).split(' ').filter(m => !cle(a.ville).split(' ').includes(m)), A = M(a), B = M(b), x = ` ${A.join(' ')} `, y = ` ${B.join(' ')} `;
  return (x.length > 4 && y.length > 4 && (x.includes(y) || y.includes(x))) || A.some(m => m.length > 3 && !BANAL.has(m) && B.includes(m));
};
// Plus strict : tous les mots utiles d'un des deux noms sont dans l'autre, et ce n'est pas un « lieu secret ».
export const FLOU = /\b(secret|secrete|tba|tbc|tbd|unknown|geheim|geheime|location|locations|lieu|warehouse|various|divers)\b/;
export const salleSure = (a, b) => {
  if (!a.lieu || !b.lieu || FLOU.test(cle(a.lieu)) || FLOU.test(cle(b.lieu))) return false;
  if (serre(cle(a.lieu)) === serre(cle(b.lieu))) return true;
  const M = e => cle(e.lieu).split(' ').filter(m => !BANAL.has(m) && !cle(a.ville).split(' ').includes(m)), [x, y] = [M(a), M(b)].sort((u, v) => u.length - v.length);
  return x.join('').length > 3 && x.every(m => y.includes(m));
};
const sansNom = e => cle(e.nom).split(' ').every(m => VIDES.has(m) || /^\d+$/.test(m) || cle(e.ville).split(' ').includes(m) || cle(e.lieu).split(' ').includes(m));

// Une même source peut avoir saisi deux fois la même soirée : même heure, même salle, et les artistes ou le nom concordent.
const jumelle = (a, b) => {
  if (a.debut !== b.debut) return false;
  const r = ressemblance(a, b);
  if (memeSalle(a, b)) return infos(a).nom === infos(b).nom || artistesCommuns(a, b) >= 2 || r >= 0.6;
  return r === 1 && a.precision === 'exact' && b.precision === 'exact' && a.lat != null && b.lat != null && distanceKm(a, b) < 0.4;
};

const noms = e => infos(e).noms;
const dansNom = (n, e) => n.length > 2 && infos(e).nom.includes(` ${n} `);
// Artistes présents des deux côtés, dans le line-up ou dans le nom de la soirée.
function artistesCommuns(a, b) {
  const A = noms(a), B = noms(b), communs = new Set();
  for (const n of A) if (B.includes(n) || dansNom(n, b)) communs.add(n);
  for (const n of B) if (dansNom(n, a)) communs.add(n);
  return communs.size;
}
const nomDansLineup = (a, b) => noms(b).some(n => n.length > 3 && dansNom(n, a));

// La page d'une soirée, quelle que soit la langue du lien (Xceed et Oazis en ont plusieurs).
const memeAdresse = u => (/^https:\/\/xceed\.me\//.test(u) && cleBillet(u)) || u.replace(/\/$/, '').replace('//oazis.app/en/event/', '//oazis.app/evenements/');
export function fusionne(fiches) {
  // La page d'une soirée (et pas un programme, d'où viennent plusieurs fiches) lue par deux chemins : même adresse, même nuit, même soirée, quel que soit le titre.
  const parPage = new Map(), page = f => f.source?.url && memeAdresse(f.source.url);
  for (const f of fiches) { const k = `${f.src}|${page(f)}`; parPage.set(k, (parPage.get(k) || 0) + 1); }
  const memePage = (a, b) => a.src !== b.src && page(a) && page(a) === page(b) && infos(a).nuit === infos(b).nuit && parPage.get(`${a.src}|${page(a)}`) === 1 && parPage.get(`${b.src}|${page(b)}`) === 1;
  const groupes = [];
  for (const f of [...fiches].sort((a, b) => infos(a).debut - infos(b).debut)) {
    const g = groupes.find(g => g.some(x => memePage(x, f) || memeSoiree(x, f)) && g.every(x => x.src !== f.src || x.sous !== f.sous || jumelle(x, f)));
    if (g) g.push(f); else groupes.push([f]);
  }
  // Une fiche sans lieu (7kulturs, parfois) sert à compléter une autre source, pas à créer une soirée.
  // « cede » (Techno Airlines) : le bouton billetterie doit mener chez eux. Si une autre source vend déjà la place, leur fiche ne sert pas.
  const cede = g => g.some(f => !f.cede && (f.billetterie || f.ticket || estGuichet(f.site))) ? g.filter(f => !f.cede) : g;
  return groupes.filter(g => g.some(f => !f.incomplet)).map(cede).map(assemble).sort((a, b) => instant(a.debut) - instant(b.debut) || a.nom.localeCompare(b.nom));
}

// Une soirée garde son identifiant une fois sur la carte, même si une source s'ajoute ou si l'horaire bouge : les « j'y vais » de l'agenda y sont accrochés.
export function gardeIds(soirees, anciennes) {
  const page = memeAdresse, repere = s => `${s.debut.slice(0, 10)}|${cle(s.nom)}|${cle(s.ville)}`, parRepere = new Map(anciennes.map(a => [repere(a), a]));
  const range = l => { const m = new Map(); for (const s of l) for (const u of new Set(s.sources.map(x => page(x.url)))) m.set(u, [...(m.get(u) || []), s]); return m; };
  const avant = range(anciennes), apres = range(soirees), paires = [];
  for (const s of soirees) {
    const vus = new Set(s.sources.flatMap(({ url }) => avant.get(page(url)) || []));
    if (!vus.size && parRepere.has(repere(s))) vus.add(parRepere.get(repere(s)));   // même nom, même jour, même ville, mais relevée sur une autre page
    for (const a of vus) {
      const jour = a.debut.slice(0, 10) === s.debut.slice(0, 10);
      // Une même page peut annoncer plusieurs dates : pour suivre un report, il faut qu'elle n'annonce que cette soirée-là, avant comme après.
      if (!jour && !s.sources.some(({ url }) => avant.get(page(url))?.length === 1 && avant.get(page(url))[0] === a && apres.get(page(url)).length === 1)) continue;
      paires.push([(jour ? 8 : 0) + (a.debut === s.debut ? 4 : 0) + (cle(a.nom) === cle(s.nom) ? 2 : 0) + (a.id === s.id ? 1 : 0), s, a]);
    }
  }
  const servis = new Map(), pris = new Set();
  for (const [, s, a] of paires.sort((x, y) => y[0] - x[0])) if (!servis.has(s) && !pris.has(a.id)) { servis.set(s, a.id); pris.add(a.id); }
  return soirees.map(s => {
    let id = servis.get(s) || s.id;
    if (!servis.has(s)) { while (pris.has(id)) id = createHash('sha1').update(id).digest('hex').slice(0, 10); pris.add(id); }
    return { ...s, id };
  });
}

// Festival ou soirée ? La page le dit, le nom le dit, ou ça dure plus d'une nuit (sauf au Nouvel An : là, c'est un club qui ne ferme pas).
export function estFestival(nom, debut, fin, dit) {
  const n = cle(nom);
  if (/\b(after ?show|after ?party|pre ?party|warm ?up|pack \d)\b/.test(n)) return false;
  if (/\b(festival|festivals|teknival|weekender|open ?air)\b/.test(n)) return true;
  const long = fin && instant(fin.length === 10 ? fin + 'T23:59' : fin) - instant(debut) > (debut.length === 10 ? 36 : 30) * 36e5;
  return !!long && !/-(12-3\d|01-01)/.test(debut) || !!dit && !/\s(à|au|aux)\s/i.test(nom);   // « Nina Kraviz au Poney Club » : un concert, même rangé avec les festivals
}

const PAS_OFFICIEL = /(^|\.)(facebook|fb|instagram|linktr|tiktok|hardtours|feierreisen|festicket|partyflock|ra|shotgun)\.(com|me|ee|de|nl|co|live)$/;   // un réseau, un agenda ou un voyagiste n'est pas la page de l'orga
const VENDEURS = new Set(['openagenda', 'billetteries', 'stagedates', 'ticketmaster']);
const crie = s => !!s && s.length > 4 && s === s.toUpperCase();   // « LE BATACLAN » : à source égale, on préfère « Le Bataclan »

// « FONCLAIR » d'un côté, « Fonclair » de l'autre : même nom, on prend celui qui ne crie pas.
const nomme = (n, g) => (crie(n) && g.map(f => f.nom).find(x => cle(x) === cle(n) && !crie(x))) || n;

function assemble(g) {
  const trie = (quoi, dernier) => [...g].sort((a, b) => PRIORITE[quoi].indexOf(a.src) - PRIORITE[quoi].indexOf(b.src) || dernier(a) - dernier(b));
  const premier = (liste, champ) => liste.map(f => f[champ]).find(v => v != null && v !== '') ?? null;
  const heure = trie('heure', f => crie(f.lieu)), nom = trie('nom', f => crie(f.nom)), lien = trie('lien', f => !f.prix);
  // Complet chez un vendeur mais pas chez l'autre : pas « complet », et le lien part vers celui qui a encore des places.
  const vendeurs = lien.filter(f => VENDEURS.has(f.src) || f.statut === 'complet'), vides = vendeurs.filter(f => f.statut === 'complet');
  const vente = vides.length < vendeurs.length ? [...lien.filter(f => !vides.includes(f)), ...vides] : lien;
  const statut = premier(lien.filter(f => f.statut !== 'complet'), 'statut') || (vides.length && vides.length === vendeurs.length ? 'complet' : null);
  const horaire = heure.find(f => f.debut.length > 10) || heure[0];
  const fin = horaire.fin || heure.map(f => f.fin).find(x => x && x.length > 10 && instant(x) > instant(horaire.debut) && instant(x) - instant(horaire.debut) < 5 * 864e5) || null;
  // « suppose » : la page n'écrit pas la salle, le robot a mis celle dont il lisait le programme. Si une autre fiche dit que c'est ailleurs, on la croit.
  const dite = heure.find(f => f.lieu && !f.suppose), ailleurs = dite && g.some(f => f.suppose && !memeSalle(f, dite));
  const placees = [...heure].filter(f => f.lat != null && !(ailleurs && f.suppose)).sort((a, b) => (b.precision === 'exact') - (a.precision === 'exact') || !!b.adresse - !!a.adresse);
  const lieu = placees[0] || heure[0];
  // Un style déduit (du club, des artistes) ne sert que si aucune page ne dit le style.
  const dits = g.filter(f => !f.deduit && f.styles.some(s => s !== 'autre')), parStyle = dits.length ? g.filter(f => !f.deduit) : g;
  const ids = new Set(parStyle.flatMap(f => f.styles)), connus = STYLES.map(s => s[0]).filter(s => ids.has(s));
  const vus = new Set(), uniques = l => l.filter(x => x && !vus.has(cle(x)) && vus.add(cle(x)));
  const autres = uniques(parStyle.flatMap(f => f.autres || []));
  vus.clear(); const lineup = uniques(nom.flatMap(f => f.lineup || []));
  vus.clear(); const orga = uniques(nom.flatMap(f => f.orga || []));
  const sources = [];                                             // la même page lue par le robot et relevée à la main ne compte qu'une fois
  for (const f of lien) {
    const deja = sources.find(x => memeAdresse(x.url) === memeAdresse(f.source.url) || x.nom === 'Oazis' && f.source.nom === 'Oazis');
    if (!deja) sources.push({ nom: f.source.nom, url: f.source.url, vu: f.vu }); else if (f.vu > deja.vu) deja.vu = f.vu;
  }
  // La page officielle est parfois déjà celle du vendeur : le bouton doit dire « Billetterie ».
  const achat = premier(vente, 'billetterie') || [...lien.map(f => f.site), ...sources.map(x => x.url)].find(estGuichet) || null;
  const relevee = lien.find(f => f.src === 'manuel' && f.acces);   // « gratuit » ou « caisse sur place » lu à la main sur la page de l'orga : pas de bouton billetterie
  const e = {
    id: createHash('sha1').update(`${sources.map(s => s.url).sort()[0]}|${horaire.debut}`).digest('hex').slice(0, 10),   // une même page peut annoncer plusieurs dates
    nom: nomme(premier(nom, 'nom'), g), debut: horaire.debut, fin,
    lieu: lieu.lieu || premier(heure, 'lieu'), adresse: lieu.adresse || premier(heure, 'adresse'), ville: lieu.ville || premier(heure, 'ville'), dep: premier(heure, 'dep'), pays: (lieu.ville || lieu.lat != null ? lieu : heure.find(f => f.pays) || lieu).pays ?? null,
    lat: lieu.lat ?? null, lon: lieu.lon ?? null, precision: lieu.precision,
    styles: connus.filter(s => s !== 'autre' || autres.length || connus.length === 1), autres, deduit: dits.length ? null : premier(lien, 'deduit'),
    festival: estFestival(nomme(premier(nom, 'nom'), g), horaire.debut, fin, g.some(f => /raveparty\.fr\/festival\//.test(f.source.url) || f.festival)) || null,
    lineup, orga, prix: premier(vente, 'prix'), billetterie: achat, guichet: achat || relevee ? null : premier(lien, 'boutique') || (lien.find(f => f.ticket)?.source.url ?? null), site: premier(lien, 'site') || lien.map(f => f.siteWeb).find(u => u && !PAS_OFFICIEL.test(new URL(u).host) && !estGuichet(u)) || null, insta: premier(lien, 'insta'), statut, acces: achat ? null : relevee?.acces || premier(lien, 'acces'), caisse: premier(lien, 'caisse'), enLigne: premier(lien, 'enLigne'), sources,
  };
  for (const k of Object.keys(e)) if (e[k] === null || (Array.isArray(e[k]) && !e[k].length)) delete e[k];   // absent = « non précisé » dans l'appli
  return e;
}

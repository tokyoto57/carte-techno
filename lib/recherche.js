// Chercher un artiste, une boîte ou une soirée dans tout ce qui est sur la carte, sans tenir compte des filtres.
import { cle } from './styles.js';

const km = (a, b) => { const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };

// « Charlie Sparks B2B Lola Cerise » → les deux noms et ce qui les sépare ; « Angerfist (live) » → Angerfist
export const morceaux = nom => nom.split(/(\s+(?:b2b|f2f|vs\.?|feat\.?|ft\.?)\s+)/i);
export const nomArtiste = n => n.replace(/\s*[([](?:live|dj ?set|hybrid|all night|early|extended|classics?|closing|opening)[^)\]]*[)\]]/gi, '').replace(/\s+(?:live|dj ?set|live ?set|hybrid set)$/i, '').trim();
// Ce qu'on lit parfois à la place d'un artiste
const PAS_UN_NOM = /^(tba|tbc|more|and more|guests?|special guests?|secret guests?|a venir|a annoncer|more tba|resident(s)?|local(s)?|dj|djs|live|surprise|invites?|friends)$/;

const range = (m, k, x) => { const l = m.get(k); if (l) l.push(x); else m.set(k, [x]); };

export function indexe(soirees, boites = []) {
  const artistes = new Map(), salles = new Set(), parNom = new Map(), salleDe = new Map();
  for (const s of soirees) {
    for (const n of (s.lineup || []).flatMap(l => morceaux(l).filter((_, i) => i % 2 === 0)).map(nomArtiste)) {
      const k = cle(n);
      if (k.length < 2 || PAS_UN_NOM.test(k)) continue;
      if (!artistes.has(k)) artistes.set(k, { cle: k, nom: n, soirees: new Set() });
      const a = artistes.get(k);
      a.soirees.add(s);
      if (a.nom === a.nom.toUpperCase() && n !== n.toUpperCase()) a.nom = n;   // « ANGERFIST » ici, « Angerfist » ailleurs : on garde celui qui ne crie pas
    }
    if (!s.lieu) continue;
    const k = cle(s.lieu);
    let salle = parNom.get(k)?.find(x => s.lat != null && x.lat != null ? km(s, x) < 15 : x.ville === s.ville);
    if (!salle) { salles.add(salle = { cle: k, nom: s.lieu, ville: s.ville, pays: s.pays, lat: s.lat, lon: s.lon, soirees: new Set() }); range(parNom, k, salle); }
    salle.soirees.add(s); salleDe.set(s, salle);
  }
  // Les boîtes de l'annuaire regroupent leurs salles (« La Laiterie », « La Laiterie - Grande Salle ») et se trouvent même sans date.
  for (const b of boites) {
    const siennes = new Set(b.soirees), autres = [];
    for (const x of new Set(b.soirees.map(s => salleDe.get(s)))) if (salles.has(x) && [...x.soirees].every(s => siennes.has(s))) { autres.push(x.cle); salles.delete(x); }
    salles.add({ cle: cle(b.nom), autres, nom: b.nom, ville: b.ville, pays: b.pays, lat: b.lat, lon: b.lon, soirees: siennes, boite: b });
  }
  // Le nom d'un artiste est souvent dans le titre, sans line-up : « Thylacine à La Belle Électrique ». Trop court ou trop courant, on s'abstient.
  // On ne regarde que les titres qui contiennent le mot le plus rare de son nom : tout comparer prenait des secondes sur un téléphone.
  const titres = soirees.map(s => [s, ` ${cle(s.nom)} `]), parMot = new Map();
  for (const x of titres) for (const m of new Set(x[1].trim().split(' '))) range(parMot, m, x);
  for (const a of artistes.values()) if (a.cle.length > 4) {
    const l = a.cle.split(' ').map(m => parMot.get(m) || []).reduce((x, y) => y.length < x.length ? y : x);
    for (const [s, t] of l) if (t.includes(` ${a.cle} `)) a.soirees.add(s);
  }
  return { artistes, salles: [...salles], titres };
}

const parDate = l => [...l].sort((a, b) => a.debut.localeCompare(b.debut));
export const dates = x => parDate(x.soirees);

// Le début d'un mot suffit : « anger » trouve Angerfist, « peacock » trouve Dr. Peacock. Le nom exact d'abord, puis ceux qui ont le plus de dates.
export function cherche({ artistes, salles, titres }, texte) {
  const q = cle(texte);
  if (q.length < 2) return null;
  const va = k => ` ${k}`.includes(` ${q}`), note = x => (x.cle === q ? 1e6 : x.cle.startsWith(q) ? 1e4 : va(x.cle) ? 1e3 : 0) + x.soirees.size;
  const tri = l => l.sort((a, b) => note(b) - note(a));
  return {
    artistes: tri([...artistes.values()].filter(x => va(x.cle))),
    salles: tri(salles.filter(x => va(x.cle) || x.autres?.some(va) || va(cle(x.ville)))),   // « strasbourg » montre toutes les salles de Strasbourg
    soirees: parDate(titres.filter(([s, t]) => t.includes(` ${q}`) || (s.orga || []).some(o => va(cle(o)))).map(([s]) => s)),
  };
}

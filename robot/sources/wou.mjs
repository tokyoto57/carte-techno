// wou.lu : agenda des sorties du Luxembourg et de la Grande Région (Metz, Trèves, Sarrebruck), tenu à la main par une petite équipe.
// robots.txt ouvert, aucune condition contre la lecture automatique. On lit la liste « Soirées », puis la fiche des soirées nouvelles ou modifiées.
import { dors, telecharge, verifieRobots, propre, texteHtml, lienOk, billetterie, decoupeLieu, paysVoisin, dansPays, heure24, instant } from '../outils.mjs';
import { cle } from '../../lib/styles.js';
import { sortieElectro } from '../filtre.mjs';

const SITE = 'https://wou.lu', LISTE = `${SITE}/fr/?category=nightlife`, PERIME = 6 * 864e5;
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];

export default {
  id: 'wou', nom: 'wou.lu (Luxembourg et Grande Région)', site: LISTE, acces: 'agenda public du site', pages: true,
  async lis(cache = {}) {
    await verifieRobots(LISTE);
    const cartes = new Map();
    for (let n = 1; n <= 8; n++) {
      const avant = cartes.size;
      // La première page revient parfois vide : on redemande deux fois avant de conclure. (Une page « One moment, please… » est un contrôle anti-robot : telecharge s'arrête là.)
      for (let essai = 0; essai < (n === 1 ? 3 : 1) && cartes.size === avant; essai++) {
        if (essai) await dors(8000);
        for (const c of lisListe(await telecharge(`${LISTE}&page=${n}`, { type: 'texte' }))) cartes.set(c.chemin, c);
      }
      if (cartes.size === avant) break;
    }
    if (!cartes.size) throw new Error('la liste de wou.lu a changé de format');
    const pages = {};
    let lues = 0, ratees = 0;
    for (const { chemin, carte } of cartes.values()) {
      const deja = cache[chemin];
      if (deja && deja.carte === carte && Date.now() - deja.lu < PERIME) { pages[chemin] = deja; continue; }
      let html;
      try {
        await verifieRobots(SITE + chemin);
        html = await telecharge(SITE + chemin, { type: 'texte', essais: 2 });
      } catch (e) { if (e.constructor.name === 'Refus') throw e; if (deja) pages[chemin] = deja; continue; }
      const fiche = lisFiche(html);
      lues++;
      if (!fiche) { ratees++; if (deja) pages[chemin] = deja; continue; }
      pages[chemin] = { carte, lu: Date.now(), fiche: await traduis(fiche, SITE + chemin, carte) };
    }
    if (lues && ratees === lues) throw new Error('les fiches de wou.lu ont changé de format');
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche).filter(Boolean),
};

// Chaque carte de la liste : l'adresse de la fiche, et son texte (nom, heure, salle, prix) pour voir si quelque chose a bougé.
export const lisListe = html => [...html.matchAll(/<a\b[^>]*?href="(?:https:\/\/wou\.lu)?(\/fr\/event\/\d+\/[^"?#]+)"[^>]*>([\s\S]*?)<\/a>/g)]
  .map(([, chemin, dedans]) => ({ chemin, carte: texteHtml(dedans) })).filter(c => c.carte);

export function lisFiche(html) {
  const h = propre(html) || '', suite = '\\s*(?:</\\w+>\\s*)*';
  const champ = nom => texteHtml(h.match(new RegExp(`>\\s*${nom}${suite}<dd\\b[^>]*>([\\s\\S]*?)</dd>`))?.[1]) || null;
  const nom = texteHtml(h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]), dates = datesFr(champ('Date(?: de début)?'));
  if (!nom || !dates.length) return null;
  const [, salle, adresse] = h.match(/Accès et contact[\s\S]*?<strong\b[^>]*>([\s\S]*?)<\/strong>\s*<p\b[^>]*>([\s\S]*?)<\/p>/) || [];
  const [, lat, lon] = h.match(/destination=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i) || [];
  const fin = champ('Fin');
  return {
    nom, jour: dates[0], dernier: dates[1] || null, heure: heure24(champ('(?:Heure|Ouverture[^<]*)')), fin: datesFr(fin)[0] ? `${datesFr(fin)[0]}T${heure24(fin) || '23:59'}` : null,
    prix: champ('Prix'), salle: texteHtml(salle) || champ('Lieu')?.replace(/\s*↓$/, '') || null, adresse: texteHtml(adresse) || null, lat: lat ? +lat : null, lon: lon ? +lon : null,
    texte: texteHtml(h.match(new RegExp(`>\\s*Description${suite}<p\\b[^>]*>([\\s\\S]*?)</p>`))?.[1]), orga: champ('Organisateur'), lineup: champ('Line-up'),
    origine: lienOk(h.match(/adaptées de\s*<a\b[^>]*?href="([^"]+)"/)?.[1]),   // « Données adaptées de Gotham · Shotgun » : la page de l'orga
  };
}

// « 2 janvier 2027 – 3 janvier 2027 » → ['2027-01-02', '2027-01-03']
const datesFr = t => [...cle(t).matchAll(/\b(\d{1,2})(?:er)? ([a-z]+) (20\d\d)\b/g)].filter(m => MOIS.includes(m[2]))
  .map(([, j, m, a]) => `${a}-${String(MOIS.indexOf(m) + 1).padStart(2, '0')}-${j.padStart(2, '0')}`);

export async function traduis(f, url, carte = '') {
  const genre = sortieElectro(f.nom, f.texte, { club: true });
  if (!genre) return null;
  const debut = f.heure ? `${f.jour}T${f.heure}` : f.jour, jours = f.dernier ? (Date.parse(f.dernier) - Date.parse(f.jour)) / 864e5 : 0;
  const fin = f.fin && instant(f.fin) > instant(debut) ? f.fin : jours > 1 ? f.dernier : null;
  const belge = /\b(?:B-)?[1-9]\d{3} \p{L}/u.test(f.adresse) && !/L-\d{4}/.test(f.adresse);
  const pays = /\bL-\d{4}\b/.test(f.adresse) ? 'LU' : paysVoisin(f.lat, f.lon) || (dansPays(f.lat, f.lon) ? 'FR' : belge ? 'BE' : null);
  const place = f.adresse && pays ? await decoupeLieu(pays === 'FR' ? f.adresse.replace(/\b\d{5} (?=\p{L})/u, '') : f.adresse, pays) : {};
  const prix = f.prix?.match(/\d+(?:[.,]\d{1,2})?\s?€/)?.[0], exact = !!pays && dansPays(f.lat, f.lon, pays);
  return {
    nom: f.nom, debut, fin, lieu: f.salle, adresse: f.adresse, ville: place.ville || f.adresse?.match(/\d{4,5} ([^,]+)$/)?.[1] || null, dep: place.dep || null, pays,
    lat: exact ? f.lat : null, lon: exact ? f.lon : null, precision: exact ? 'exact' : 'ville', ...genre,
    lineup: f.lineup ? f.lineup.split(/\s*,\s*/).filter(Boolean) : [], orga: f.orga && cle(f.orga) !== cle(f.salle) ? [f.orga] : [],
    prix: prix ? (/^(dès|ab|à partir)/i.test(f.prix) ? `À partir de ${prix}` : prix) : /gratuit|entrée libre/i.test(f.prix || '') ? 'Gratuit' : null,
    billetterie: billetterie(f.origine) || `${url.replace(/\/[^/]*$/, '')}/tickets`,
    statut: /annul[ée]/i.test(carte) ? 'annule' : /report[ée]/i.test(carte) ? 'reporte' : /\b(complet|épuisé|sold ?out)/i.test(carte) ? 'complet' : null,
    source: { nom: 'wou.lu', url },
  };
}

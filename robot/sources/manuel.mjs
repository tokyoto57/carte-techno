// Soirées relevées une par une sur les pages officielles (clubs, salles, festivals), une affiche ou un post Insta : data/manuel.json
// Champs obligatoires : nom, debut (« 2027-01-16T23:00 » ou « 2027-01-16 »), lien (page ou post d'origine), vu (date de vérification).
// Le robot rouvre ces pages tous les deux jours : s'il y retrouve le nom et la date, la soirée est marquée comme revérifiée.
// « relire »: false = site qui ne veut pas de robot, la fiche garde sa date de vérification à la main.
// « officiel »: false = vue sur un agenda ou dans la presse, pas sur la page de l'orga.
// « approx » : true = coordonnées de la commune, pas de la salle.
// « attente » : true = repérée ailleurs. Elle n'apparaît que si le robot retrouve lui-même son nom et sa date sur la page officielle.
// « guichet » : true = les billets sont sur la page citée, sans adresse directe ; une adresse = la boutique du lieu, où chercher la soirée dans la liste.
// « acces » : « libre » (entrée gratuite) ou « place » (se paie à l'entrée). « caisse » : true = une caisse sur place en plus des billets. « enLigne » : true = rien à l'entrée.
// « deduit » : le style n'est pas écrit sur la page, il vient de ce que jouent d'habitude le club ou les artistes. L'appli le dit.
import { readFileSync } from 'node:fs';
import { billetterie, cleBillet, dansPays, codePays, estGuichet, lienDeVente, telecharge, verifieRobots, texteHtml, jsonLd, finCalcul, nomSite } from '../outils.mjs';
import { classe, cle } from '../../lib/styles.js';

const PERIME = 44 * 36e5, BUDGET = 6 * 6e4;   // relecture au plus tous les 2 jours, 6 minutes par passage
const insta = u => /instagram\.com/.test(u);

export default {
  id: 'manuel', nom: 'Pages officielles (clubs, salles, festivals)', site: null, acces: 'relevées une par une, puis page recontrôlée', videOk: true, pages: true,
  async lis(cache = {}) {
    const liste = JSON.parse(readFileSync(new URL('../../data/manuel.json', import.meta.url))), pages = {}, lues = new Map(), depart = Date.now();
    for (const e of liste) {
      const k = `${e.lien}|${e.debut}`, avant = cache[k] || {}, p = pages[k] = { ...avant };
      const billets = !e.billetterie && avant.vente === undefined;   // page jamais ouverte pour y chercher le lien des billets
      if (!e.lien || e.relire === false || insta(e.lien) || finCalcul(e) < Date.now() || !billets && Date.now() - Math.max(!e.attente && Date.parse(e.vu) || 0, avant.essai || 0) < PERIME || Date.now() - depart > BUDGET) continue;
      p.essai = Date.now();
      try {
        if (!lues.has(e.lien)) {
          lues.set(e.lien, null);
          await verifieRobots(e.lien);
          lues.set(e.lien, await telecharge(e.lien, { type: 'texte', essais: 1, delai: 12000 }));
        }
        const verdict = lues.get(e.lien) && confirme(lues.get(e.lien), e);
        if (!e.billetterie) p.vente = verdict && liste.filter(x => x.lien === e.lien).length === 1 && new URL(e.lien).pathname.length > 1 ? lienDeVente(lues.get(e.lien), e.lien) : null;
        if (verdict) { p.vu = new Date().toISOString(); p.statut = verdict.statut; }
      } catch { p.vente ??= null; /* site injoignable ou robots interdits : l'ancienne date de vérification reste affichée */ }
    }
    const enAttente = liste.filter(e => e.attente && finCalcul(e) > Date.now()), trouvees = enAttente.filter(e => pages[`${e.lien}|${e.debut}`]?.vu);
    if (enAttente.length) console.log(`· en attente de confirmation : ${enAttente.length}, dont ${trouvees.length} retrouvées sur leur page officielle`);
    return { liste, pages };
  },
  traduis({ liste, pages }) {
    // Le même lien de billets trouvé sur les pages de plusieurs soirées : un bandeau du site, il ne compte pas.
    const fois = new Map(); for (const p of Object.values(pages)) if (p.vente) fois.set(cleBillet(p.vente), (fois.get(cleBillet(p.vente)) || 0) + 1);
    return liste.filter(e => e.nom && e.debut && e.lien && (!e.attente || pages[`${e.lien}|${e.debut}`]?.vu)).map(e => { const p = pages[`${e.lien}|${e.debut}`]; return traduis(e, p?.vente && fois.get(cleBillet(p.vente)) > 1 ? { ...p, vente: null } : p); });
  },
};

const MOIS = [['janvier', 'january', 'januar', 'januari', 'jan'], ['fevrier', 'february', 'februar', 'februari', 'fev', 'feb'], ['mars', 'march', 'marz', 'maart', 'mar'], ['avril', 'april', 'avr', 'apr'],
  ['mai', 'may', 'mei'], ['juin', 'june', 'juni', 'jun'], ['juillet', 'july', 'juli', 'juil', 'jul'], ['aout', 'august', 'augustus', 'aug'], ['septembre', 'september', 'sept', 'sep'],
  ['octobre', 'october', 'oktober', 'oct', 'okt'], ['novembre', 'november', 'nov'], ['decembre', 'december', 'dezember', 'dec', 'dez']];

// La page parle-t-elle toujours de cette soirée, à cette date ? Pour une soirée « en attente », vue ailleurs, le nom doit être écrit à côté de la date.
export function confirme(html, { nom, debut, attente }) {
  const [a, m, j] = debut.slice(0, 10).split('-'), t = cle(texteHtml(html)), mois = MOIS[m - 1].join('|');
  const dates = new RegExp(`\\b(?:0?${+j} 0?${+m} (?:${a}|${a.slice(2)})|${a} ${m} ${j}|0?${+j}(?: ?(?:er|st|nd|rd|th))? (?:${mois})|(?:${mois}) 0?${+j}(?: ?(?:st|nd|rd|th))?|(?:mo|di|mi|do|fr|sa|so|lun|mar|mer|jeu|ven|sam|dim|mon|tue|wed|thu|fri|sat|sun|ma|wo|vr|za|zo)[a-z]* 0?${+j} 0?${+m})\\b`);
  const ld = jsonLd(html), fiche = ld.find(b => String(b.startDate || '').startsWith(debut.slice(0, 10)));
  if (!fiche && !dates.test(t) && !html.includes(debut.slice(0, 10))) return null;
  const mots = cle(nom).split(' ').filter(x => x.length > 2 && !/^20\d\d$/.test(x)), dedans = z => mots.filter(x => ` ${z} `.includes(` ${x} `)).length / mots.length >= 0.6;
  if (attente) {
    const iso = debut.slice(0, 10), pres = [...t.matchAll(new RegExp(dates, 'g'))].map(m => t.slice(Math.max(0, m.index - 260), m.index + 260));
    for (let i = html.indexOf(iso); i >= 0; i = html.indexOf(iso, i + 1)) pres.push(cle(texteHtml(html.slice(Math.max(0, i - 1500), i + 1500).replace(/^[^<]*>|<[^>]*$/g, ''))));
    if (!mots.length || !pres.some(dedans)) return null;
  } else if (!fiche && mots.length && !dedans(t)) return null;
  return { statut: /EventCancelled/.test(fiche?.eventStatus) ? 'annule' : /EventPostponed/.test(fiche?.eventStatus) ? 'reporte' : null };
}

export function traduis(e, relu = {}) {
  const pays = codePays(e.pays) || 'FR', place = dansPays(e.lat, e.lon, pays);
  return {
    nom: e.nom, debut: e.debut, fin: e.fin || null, lieu: e.lieu || null, adresse: e.adresse || null, ville: e.ville || null, dep: e.dep || null, pays,
    lat: place ? e.lat : null, lon: place ? e.lon : null, precision: place && e.lieu && !e.approx ? 'exact' : 'ville',
    ...classe(e.styles), deduit: e.deduit || null, lineup: e.lineup || [], orga: e.orga || [], prix: e.prix ? e.prix[0].toUpperCase() + e.prix.slice(1) : null, billetterie: billetterie(e.billetterie || (estGuichet(e.lien) ? e.lien : relu?.vente)), 
    ...(e.guichet === true ? { ticket: true } : e.guichet ? { boutique: billetterie(e.guichet) } : {}), acces: e.acces || null, caisse: e.caisse || null, enLigne: e.enLigne || null,
    insta: insta(e.lien) ? billetterie(e.lien) : null, site: insta(e.lien) || e.officiel === false ? null : new URL(e.lien).href, statut: relu?.statut || e.statut || null, vu: relu?.vu > e.vu ? relu.vu : e.vu,
    source: { nom: insta(e.lien) ? 'Instagram' : nomSite(e.lien), url: new URL(e.lien).href },
  };
}

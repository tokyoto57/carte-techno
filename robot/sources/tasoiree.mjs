// tasoiree.be : l'agenda des soirées, bals et festivals de Wallonie (Liège, Luxembourg belge, Namur, Hainaut), tenu à la main par une personne.
// robots.txt ouvert, mentions légales : textes et affiches protégés, rien contre la lecture automatique. On ne reprend que les faits, avec le lien vers la fiche.
// Une cinquantaine de fiches : seules celles de l'électro sont gardées, d'après leur titre, leur texte et leur line-up.
import { telecharge, verifieRobots, propre, texteHtml, jsonLd, billetterie, heureParis, dansPays } from '../outils.mjs';
import { cle, stylesDansTexte } from '../../lib/styles.js';
import { sortieElectro, electro } from '../filtre.mjs';

const V = 2, SITE = 'https://www.tasoiree.be', PERIME = 2 * 864e5;

export default {
  id: 'tasoiree', nom: 'TaSoirée (Wallonie)', site: `${SITE}/agenda`, acces: 'agenda public du site', pages: true, videOk: true,
  async lis(cache = {}) {
    await verifieRobots(`${SITE}/agenda`);
    const liens = new Set();
    for (let n = 1; n <= 10; n++) {
      const avant = liens.size;
      for (const [, u] of (await telecharge(n === 1 ? `${SITE}/agenda` : `${SITE}/agenda-page-${n}`, { type: 'texte' })).matchAll(/href="(?:https:\/\/www\.tasoiree\.be)?(\/event-[a-z0-9-]+-\d+)["?#]/g)) liens.add(u);
      if (liens.size === avant) break;
    }
    if (!liens.size) throw new Error('la liste de TaSoirée a changé de format');
    const pages = {};
    let lues = 0, ratees = 0;
    for (const u of liens) {
      const deja = cache[u];
      if (deja?.v === V && Date.now() - deja.lu < PERIME) { pages[u] = deja; continue; }
      let html;
      try { await verifieRobots(SITE + u); html = await telecharge(SITE + u, { type: 'texte', essais: 2, delai: 20000 }); }
      catch (e) { if (e.constructor.name === 'Refus') throw e; if (deja) pages[u] = deja; continue; }
      const f = lisFiche(html), fiche = f && traduis(f, SITE + u);
      lues++; if (!f) ratees++;
      pages[u] = { v: V, lu: Date.now(), ...(fiche ? { fiche } : {}) };
    }
    if (lues > 5 && ratees > lues * 0.6) throw new Error('les fiches de TaSoirée ont changé de format');
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche).filter(Boolean),
};

const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
// « Du vendredi 22 janvier au samedi 23 janvier 2027 », « du 1er au 3 juillet 2027 » : le mois et l'année manquants sont ceux de la date qui suit.
const jours = t => {
  const l = [...cle(t).matchAll(new RegExp(`\\b(\\d{1,2})(?: ?er)?(?: (${MOIS.join('|')}))?(?: (20\\d\\d))?(?= au (?:[a-z]+di |dimanche )?\\d{1,2}\\b)|\\b(\\d{1,2})(?: ?er)? (${MOIS.join('|')}) (20\\d\\d)\\b`, 'g'))].map(m => [m[1] || m[4], m[2] || m[5], m[3] || m[6]]);
  for (let i = l.length - 2; i >= 0; i--) l[i] = [l[i][0], l[i][1] || l[i + 1][1], l[i][2] || l[i + 1][2]];
  return l.filter(([, m, a]) => m && a).map(([j, m, a]) => `${a}-${String(MOIS.indexOf(m) + 1).padStart(2, '0')}-${j.padStart(2, '0')}`);
};
const local = d => /Z$/.test(d) ? heureParis(Date.parse(d)) : d.slice(0, 16);

export function lisFiche(html) {
  const h = String(html).split(/Ça pourrait te plaire|&Ccedil;a pourrait te plaire/)[0], ld = jsonLd(html).find(b => b.startDate) || {};
  const i = h.search(/<h1\b/); if (i < 0) return null;
  const corps = h.slice(i), nom = propre(ld.name) || texteHtml(corps.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1]), texte = texteHtml(corps), entete = texte.slice(0, 700);
  const dates = jours(entete), debut = dates[0] || (ld.startDate && local(ld.startDate).slice(0, 10));
  if (!nom || !debut) return null;
  const heures = entete.match(/\b(\d{1,2}:\d{2})\s*(?:→|-|–|à|&rarr;)\s*(\d{1,2}:\d{2})\b/) || entete.match(/\b(\d{1,2}:\d{2})\b/), [, lat, lon] = corps.match(/destination=(-?\d+\.\d+)(?:%2C|,)(-?\d+\.\d+)/i) || [];
  const lieu = corps.match(/<a\b[^>]*href="[^"]*\/lieu-[^"]*"[^>]*>([\s\S]*?)<\/a>([\s\S]{0,3000})/), adresse = texteHtml(lieu?.[2].split(/<a\b/)[0]).match(/^\s*(.+?,\s*[\p{L}' -]+?)(?=\s+(?:Itin|Voir|\d|Copier|$)|$)/u)?.[1] || null;
  const bloc = corps.match(/Line-?up\s*<\/h\d>([\s\S]*?)<\/ul>/i)?.[1] || '';
  return {
    nom, debut, dernier: dates[1] > dates[0] ? dates[1] : null, h1: heures?.[1]?.padStart(5, '0') || null, h2: heures?.[2]?.padStart(5, '0') || null, texte,
    ville: texteHtml(html.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1]).match(/\s–\s([^–·]+?)\s·\s[^·]*$/)?.[1] || null,   // « Teknbass – Liège · sam. 27 févr. 2027 »
    salle: texteHtml(lieu?.[1]) || propre(ld.location?.name) || null, adresse, lat: lat ? +lat : null, lon: lon ? +lon : null, lineup: [...bloc.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map(m => texteHtml(m[1])).filter(n => n && n.length < 60),
    orga: texteHtml(corps.match(/<a\b[^>]*href="[^"]*\/organisateur-[^"]*"[^>]*>([\s\S]*?)<\/a>/)?.[1]) || propre(corps.match(/href="[^"]*\/organisateur-([a-z0-9-]+)-\d+"/)?.[1]?.replace(/-/g, ' ')) || null,
    prix: entete.match(/\b(\d{1,3}(?:[.,]\d{1,2})?)\s?€/)?.[1] || null, gratuit: /\b(entrée (?:libre|gratuite)|gratuit)\b/i.test(entete), vente: corps.match(/<a\b[^>]*href="(https?:[^"]+)"[^>]*>(?:(?!<\/a>)[\s\S])*?Billetterie/i)?.[1] || null, complet: /\b(sold ?out|complet)\b/i.test(entete.replace(/agenda complet/i, '')),
  };
}

export function traduis(f, url) {
  const line = f.lineup.join(', '), retro = /\bretro\b/.test(cle(f.nom));
  let style = sortieElectro(f.nom, `${line} ${f.texte}`, { club: retro }) || (f.lineup.length > 2 && f.lineup.map(a => electro(a, 'dj electro', [])).filter(Boolean).length >= 2 ? { styles: ['autre'], autres: ['Électronique'] } : null);
  if (retro && !stylesDansTexte(f.nom).length) style = { styles: [...new Set([...(style?.styles || []), 'autre'])], autres: ['Retro'] };   // « retro » en Belgique : house, trance et techno des années 90
  // Bal de village, festival de rap : un « électro » au détour d'une phrase ne suffit pas.
  if (!style || (style.styles.every(s => s === 'autre') && !retro && /^(?:le |la |les |grand )*bal\b|\bardentes\b/.test(cle(f.nom)))) return null;
  if (style.styles.every(s => s === 'autre') && !retro) style = { ...style, deduit: 'la description' };   // un style écrit ailleurs passera devant
  const lendemain = f.h2 && (f.dernier || (f.h1 && f.h2 < f.h1 ? new Date(Date.parse(f.debut) + 864e5).toISOString().slice(0, 10) : f.debut)), place = dansPays(f.lat, f.lon, 'BE');
  return {
    nom: f.nom, debut: f.h1 ? `${f.debut}T${f.h1}` : f.debut, fin: f.h1 && f.h2 ? `${lendemain}T${f.h2}` : f.dernier, lieu: f.salle, adresse: f.adresse, ville: f.ville || f.adresse?.split(',').at(-1).replace(/^\s*(?:B-?)?\d{4}\s+/, '').trim() || null, dep: null, pays: 'BE',
    lat: place ? f.lat : null, lon: place ? f.lon : null, precision: place ? 'exact' : 'ville', ...style, lineup: f.lineup, orga: f.orga ? [f.orga] : [], prix: f.prix ? `À partir de ${f.prix.replace('.', ',').replace(/,00$/, '')} €` : f.gratuit ? 'Gratuit' : null,
    billetterie: billetterie(f.vente && propre(f.vente)), statut: f.complet ? 'complet' : null, source: { nom: 'TaSoirée', url },
  };
}

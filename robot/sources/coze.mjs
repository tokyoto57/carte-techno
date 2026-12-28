// coze.fr : l'agenda culturel alsacien (Strasbourg, Mulhouse, Colmar…), le magazine qui remplit aussi l'agenda officiel de l'Eurométropole.
// robots.txt ouvert (sauf /tag/ et /tags/), aucune condition contre la lecture automatique. On part du plan du site : seules les fiches nouvelles ou modifiées sont ouvertes.
// On ne reprend que les faits (nom, date, lieu, line-up, prix, billetterie), avec le lien vers leur fiche.
import { telecharge, verifieRobots, propre, texteHtml, jsonLd, billetterie, heureParis } from '../outils.mjs';
import { cle, classe, stylesDansTexte } from '../../lib/styles.js';
import { sortieElectro, genresDansTexte } from '../filtre.mjs';

const V = 3;   // à augmenter quand la lecture des fiches change : tout est relu
const SITE = 'https://www.coze.fr', RECENT = 150 * 864e5, BUDGET = 6 * 6e4, MAX = 300;
// Les fiches qui ont une chance d'être de l'électro passent en premier, le reste suit au fil des passages.
const PISTE = /techno|tekno|hard|trance|rave|electro|house|club|klub|kalt|saglio|camina|karmen|vault|kulture|dj|bounce|bass|acid|nye|nuit|night|soiree|party|dance|core|warehouse|laiterie|grillen|noumatrouff/;

export default {
  id: 'coze', nom: 'Coze (agenda de l’Alsace)', site: `${SITE}/agenda/`, acces: 'agenda public du site', pages: true, videOk: true,
  async lis(cache = {}) {
    await verifieRobots(`${SITE}/agenda/`);
    const plans = [...(await telecharge(`${SITE}/sitemap_index.xml`, { type: 'texte' })).matchAll(/<loc>\s*(https:\/\/www\.coze\.fr\/agenda-sitemap\d*\.xml)\s*<\/loc>/g)].map(m => m[1]);
    if (!plans.length) throw new Error('le plan du site de Coze a changé');
    const liens = [];
    for (const p of plans) for (const [, bloc] of (await telecharge(p, { type: 'texte' })).matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const url = bloc.match(/<loc>\s*(https:\/\/www\.coze\.fr\/agenda\/[^<\s]+)/)?.[1], maj = bloc.match(/<lastmod>\s*([^<\s]+)/)?.[1] || '';
      if (url && Date.now() - Date.parse(maj) < RECENT) liens.push({ url, maj });
    }
    if (!liens.length) throw new Error('le plan du site de Coze ne donne plus de fiches');
    const pages = {}, depart = Date.now();
    let lues = 0, ratees = 0, reste = 0;
    for (const { url, maj } of liens.sort((a, b) => PISTE.test(b.url) - PISTE.test(a.url) || b.maj.localeCompare(a.maj))) {
      const deja = cache[url];
      if (deja && deja.maj === maj && deja.v === V) { pages[url] = deja; continue; }
      if (lues >= MAX || Date.now() - depart > BUDGET) { reste++; if (deja) pages[url] = deja; continue; }
      let html;
      try { await verifieRobots(url); html = await telecharge(url, { type: 'texte', essais: 2, delai: 20000 }); }
      catch (e) { if (e.constructor.name === 'Refus') throw e; if (deja) pages[url] = deja; continue; }
      lues++;
      const fiche = lisFiche(html);
      if (!fiche) ratees++;
      const trouve = fiche && traduis(fiche, url);
      pages[url] = trouve ? { v: V, maj, fiche: trouve } : { v: V, maj };
    }
    console.log(`· Coze : ${lues} fiches ouvertes, ${reste} à voir aux prochains passages`);
    if (lues > 10 && ratees > lues * 0.8) throw new Error('les fiches de Coze ont changé de format');
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche).filter(f => f && !PAS_UNE_SOIREE.test(cle(f.nom))),
};

// Réunions, cours et ateliers qui parlent de musique électro sans être une sortie.
const PAS_UNE_SOIREE = /\b(permanence|ateliers?|stage|formation|conference|masterclass|rencontres?|exposition|jeune public|enfants?|appel a (?:projets?|candidatures?)|concours|yoga)\b/;
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const jourFr = t => { const m = cle(t).match(/(\d{1,2})(?: ?er)? (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre) (20\d\d)/); return m ? `${m[3]}-${String(MOIS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
const local = d => /Z$/.test(d) ? heureParis(Date.parse(d)) : d.slice(0, 16);

export function lisFiche(html) {
  const h = String(html).split(/Ces (?:é|&eacute;|&#233;)v(?:é|&eacute;|&#232;|è|&egrave;)nements pourraient/i)[0];   // la suite de la page parle d'autres soirées
  // Le titre affiché est découpé lettre par lettre pour l'animation : on prend celui des données structurées ou de l'onglet.
  const ld = jsonLd(html).find(b => b.startDate) || {}, onglet = propre(h.match(/<title\b[^>]*>([\s\S]*?)<\/title>/)?.[1])?.match(/^(.+?)\s+–\s+(?:du|le|les|jusqu|à partir|dès)\b.*\|\s*Coze$/i)?.[1];
  const nom = propre(ld.name) || onglet || texteHtml(h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/)?.[1].replace(/<\/?(?:span|div|b|i|em|strong)\b[^>]*>/g, '')), corps = h.slice(h.search(/<h1\b/));
  const texte = texteHtml(corps), quand = texte.match(/(?:Du|Le|Dès le)\s+(\d{1,2}(?:er)? \p{L}+ 20\d\d)(?:\s+au\s+(\d{1,2}(?:er)? \p{L}+ 20\d\d))?(?:\s*(?:De|À|A|Dès|A partir de|À partir de)\s*(\d{1,2})\s?h(\d{2})?(?:\s*(?:à|-)\s*(\d{1,2})\s?h(\d{2})?)?)?/u);
  const jour = quand ? jourFr(quand[1]) : ld.startDate ? local(ld.startDate).slice(0, 10) : null;
  if (!nom || !jour) return null;
  const hm = (a, b) => a == null ? null : `${a.padStart(2, '0')}:${b || '00'}`, h1 = quand ? hm(quand[3], quand[4]) : null, h2 = quand ? hm(quand[5], quand[6]) : null;
  const adr = ld.location?.address || {}, lieu = corps.match(/<a\b[^>]*href="[^"]*\/lieu\/[^"]*"[^>]*>([\s\S]*?)<\/a>([\s\S]{0,700})/), apres = texteHtml(lieu?.[2]), cp = `${typeof adr === 'string' ? adr : ''} ${apres}`.match(/(.*?)\b(\d{5})\s+([\p{L}][\p{L}' -]+?)(?=\s+(?:Ajouter|Google|Itin|Voir|T[ée]l|www|http|\d)|$)/u);
  const lignes = texteHtml(corps.replace(/<br\s*\/?>|<\/(p|li|h\d|div)>/g, ' ¶ ')).split('¶').map(l => l.trim()).filter(Boolean);
  return {
    nom, type: texteHtml(h.slice(0, h.search(/<h1\b/)).match(/<h4\b[^>]*>([\s\S]*?)<\/h4>(?![\s\S]*<h4\b)/)?.[1]), etiquettes: [...corps.matchAll(/href="[^"]*\/tags?\/[^"]*"[^>]*>([^<]*)</g)].map(m => propre(m[1])).filter(Boolean),
    jour, dernier: quand?.[2] ? jourFr(quand[2]) : null, h1, h2, lignes,
    salle: texteHtml(lieu?.[1]) || propre(ld.location?.name) || null, rue: propre(adr.streetAddress) || cp?.[1]?.trim() || null, cp: propre(adr.postalCode) || cp?.[2] || null, ville: propre(adr.addressLocality) || cp?.[3]?.trim() || null,
    prix: quand ? texteHtml(texte.slice(texte.indexOf(quand[0]) + quand[0].length, texte.indexOf(quand[0]) + quand[0].length + 260)).split(texteHtml(lieu?.[1]) || '\u0000')[0] : '',
    vente: corps.match(/<a\b[^>]*href="\s*([^"]+)"[^>]*>\s*(?:<[^>]+>\s*)*(?:Billetterie|R[ée]server|Billets)/i)?.[1],
  };
}

const ELECTRO = /^(techno|hard techno|tekno|electro|electronique|musiques? electroniques?|house|trance|psytrance|hardcore|hardstyle|drum (?:and |n )?bass|dj|dj set|clubbing|rave|minimale?|acid)$/;
export function traduis(f, url) {
  const texte = f.lignes.join(' '), etiq = f.etiquettes.filter(t => ELECTRO.test(cle(t))), nuit = /soiree/.test(cle(f.type)) || f.etiquettes.some(t => /nocturne|clubbing/.test(cle(t)));
  // « Hardgroove / Hard techno / Indus » : chaque morceau du titre est une étiquette à part entière.
  const bouts = f.nom.split(/\s+[/—–]\s+|\s*,\s*/), duTitre = [...new Set(bouts.flatMap(b => { const c = classe([b]); return c.autres.length ? stylesDansTexte(b) : c.styles; }))], genres = genresDansTexte(f.nom), sur = duTitre.some(s => !['hardcore', 'trance'].includes(s));
  if (!etiq.length && !sur && !nuit) return null;
  if (PAS_UNE_SOIREE.test(cle(`${f.type} ${f.nom}`)) || f.type && !/concert|soiree|festival|fete|club|dj/.test(cle(f.type))) return null;
  // Le titre d'abord (« House / Tech house » reste de la house, même étiqueté techno), puis le texte, puis les étiquettes du magazine.
  let style = (etiq.length || sur || nuit) && (sur || (duTitre.length && (etiq.length || nuit)) || (genres.length && etiq.length)) ? { styles: [...duTitre, ...(genres.length ? ['autre'] : [])], autres: genres } : sortieElectro(f.nom, `${etiq.join(', ')} ${texte}`, { club: nuit && etiq.length > 0 });
  if (!style && etiq.length && nuit) style = classe(etiq);
  if (!style) return null;
  const de = f.lignes.findIndex(l => /^line[\s-]?up\b/i.test(l)), lineup = [];
  if (de >= 0) for (const l of [f.lignes[de].replace(/^line[\s-]?up\s*:?\s*/i, ''), ...f.lignes.slice(de + 1, de + 45)]) {
    if (!l || /^(floor|salle|room|sc[èe]ne|stage)\s*\d?\b.{0,8}$/i.test(l)) continue;
    if (/^(values|infos?\b|tarifs?|billet|o[uù]\b|quand|horaires?|adresse|plus d|early|respect|dress|entr[ée]e|ouverture)/i.test(l) || /\b\d{5}\b|https?:|€/.test(l) || (f.salle && cle(l).includes(cle(f.salle)) && l.length > f.salle.length + 3) || l.length > 70) break;
    lineup.push(...l.split(/\s*[,•|]\s*|\s+\/\s+/).map(n => n.replace(/\s*[[(].*$/, '').trim()).filter(n => n && n.length < 45));
  }
  const sommes = [...f.prix.matchAll(/(\d{1,3})(?:[.,](\d{1,2}))?(?=\s*(?:€|euros?\b|(?:à|-|–)\s*\d{1,3}(?:[.,]\d{1,2})?\s*(?:€|euros?\b)))/g)].map(m => +`${m[1]}.${m[2] || 0}`), mini = Math.min(...sommes);
  // « De 23h à 0h » : l'heure de fin n'est pas la vraie, on la laisse de côté.
  if (f.h1 >= '20:00' && f.h2 === '00:00') f = { ...f, h2: null };
  const lendemain = f.h2 && (f.dernier && f.dernier > f.jour ? f.dernier : f.h1 && f.h2 < f.h1 ? new Date(Date.parse(f.jour) + 864e5).toISOString().slice(0, 10) : f.jour);
  return {
    nom: f.nom, debut: f.h1 ? `${f.jour}T${f.h1}` : f.jour, fin: f.h2 && f.h1 ? `${lendemain}T${f.h2}` : f.dernier && f.dernier > f.jour ? f.dernier : null,
    lieu: f.salle && f.ville ? f.salle.replace(new RegExp(`\\s+-\\s+${f.ville.replace(/[^\p{L}\p{N} -]/gu, '.')}$`, 'iu'), '') : f.salle, adresse: f.rue && f.cp && f.ville ? `${f.rue}, ${f.cp} ${f.ville}` : null, ville: f.ville, dep: f.cp?.slice(0, 2) || null, pays: 'FR', lat: null, lon: null, precision: 'ville',
    ...style, lineup: [...new Set(lineup)], orga: [], prix: sommes.length ? `${new Set(sommes).size > 1 ? 'À partir de ' : ''}${String(mini).replace('.', ',')} €` : /\b(gratuit|entr[ée]e libre|free)\b/i.test(f.prix) ? 'Gratuit' : null,
    billetterie: billetterie(propre(f.vente)), statut: /\b(annul[ée]e?)\b/i.test(f.nom) ? 'annule' : /\b(complet|sold out)\b/i.test(f.nom) ? 'complet' : null, source: { nom: 'Coze', url },
  };
}

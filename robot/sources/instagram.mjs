// Instagram, uniquement par la voie officielle de Meta : l'API « Business Discovery » lit les posts publics
// des comptes professionnels (clubs, orgas). Pas de connexion simulée, pas d'aspiration de pages.
// Source en option. Secrets GitHub : IG_TOKEN (jeton) et IG_USER_ID (identifiant de ton compte Insta pro).
import { readFileSync } from 'node:fs';
import { telecharge, propre, lienOk, billetterie, centreVille, VILLES, cleBillet } from '../outils.mjs';
import { cle, stylesDansTexte } from '../../lib/styles.js';

const API = 'https://graph.facebook.com/v26.0';
const lisComptes = () => JSON.parse(readFileSync(new URL('../../data/comptes-insta.json', import.meta.url)));

export default {
  id: 'instagram', nom: 'Instagram (comptes d’orgas)', site: 'https://www.instagram.com', acces: 'API officielle Meta', cles: ['IG_TOKEN', 'IG_USER_ID'],
  async lis() {
    const { IG_TOKEN, IG_USER_ID } = process.env, posts = [], rates = [];
    const comptes = lisComptes();
    for (const c of comptes) {
      const champs = `business_discovery.username(${c.compte}){username,media.limit(12){caption,permalink,timestamp}}`;
      try {
        const r = await telecharge(`${API}/${IG_USER_ID}?${new URLSearchParams({ fields: champs, access_token: IG_TOKEN })}`, { pause: 700, essais: 2 });
        for (const m of r.business_discovery?.media?.data || []) posts.push({ compte: c, texte: m.caption || '', lien: m.permalink, publie: m.timestamp });
      } catch { rates.push(c.compte); }
    }
    if (rates.length === comptes.length) throw new Error('Meta refuse toutes les demandes : jeton expiré ou droits manquants (voir INSTAGRAM.md)');
    return posts;
  },
  async traduis(posts) {
    const sorties = [];
    for (const p of posts) sorties.push(await traduis(p));
    return sorties.filter(Boolean);
  },
};

// Un post devient une soirée seulement s'il annonce UNE date à venir, écrite noir sur blanc.
export async function traduis({ compte, texte, lien, publie }) {
  const t = texte.normalize('NFKC');
  const dates = datesDans(t, new Date(publie));
  if (dates.length !== 1 || !lienOk(lien)) return null;
  const [{ debut, fin }] = dates;
  if (Date.parse((fin || debut).slice(0, 10)) < Date.now() - 864e5) return null;
  if (/\b(aftermovie|after movie|merci (à|a) (tous|toutes|vous)|throwback|retour en images|photos de la soir)/i.test(t)) return null;
  const v = await villeDans(t);
  const premiere = t.split('\n').map(propre).find(l => l && /\p{L}{3}/u.test(l)) || `Annonce de ${compte.nom}`;
  const liens = (t.match(/(?:https?:\/\/)?(?:[\w-]+\.)+(?:live|fr|com|net|org|eu)\/[^\s)]+/gi) || []).map(u => billetterie(/^http/i.test(u) ? u : 'https://' + u));
  return {
    nom: premiere.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N})!?.]+$/gu, '').slice(0, 90), debut, fin,
    lieu: lieuDans(t), ville: v?.nom || null, dep: v?.dep || null, lat: v?.lat ?? null, lon: v?.lon ?? null, precision: 'ville',
    styles: stylesDansTexte(t).length ? stylesDansTexte(t) : ['autre'], autres: [], orga: [compte.nom], lineup: [],
    prix: null, billetterie: liens.find(cleBillet) || null, insta: lien, statut: null,
    source: { nom: `Instagram @${compte.compte}`, url: lien },
  };
}

const MOIS = ['jan', 'fev', 'mar', 'avr', 'mai', 'juin', 'juil', 'aou', 'sep', 'oct', 'nov', 'dec'];
const NOMS_MOIS = 'janvier|janv|jan|january|fevrier|fevr|fev|feb|february|mars|mar|march|avril|avr|apr|april|mai|may|juin|june|juillet|juil|july|aout|aug|august|septembre|sept|sep|september|octobre|oct|october|novembre|nov|november|decembre|dec|december';
const numMois = m => {
  const x = { february: 'fev', feb: 'fev', april: 'avr', apr: 'avr', may: 'mai', june: 'juin', july: 'juil', august: 'aou', aug: 'aou', march: 'mar' }[m] || m;
  return MOIS.findIndex(d => x.startsWith(d)) + 1;
};
const JOURS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];

export function datesDans(texte, publie) {
  let t = texte.normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const trouvees = new Map();
  const ajoute = (jours, mois, an, jourSemaine) => {
    if (mois < 1 || mois > 12 || jours.some(j => j < 1 || j > 31)) return;
    let annee = an ? (an < 100 ? 2000 + an : an) : publie.getUTCFullYear();
    const faire = a => jours.map(j => new Date(Date.UTC(a, mois - 1, j)));
    // Sans année écrite : la prochaine fois que cette date tombe après le post.
    if (!an && faire(annee)[0] < publie.getTime() - 864e5) annee++;
    const ds = faire(annee);
    if (ds.some((d, i) => d.getUTCDate() !== jours[i]) || annee > publie.getUTCFullYear() + 2) return;
    if (jourSemaine && JOURS[ds[0].getUTCDay()] !== jourSemaine) return;   // « samedi 16 » qui n'est pas un samedi : douteux
    const iso = ds.map(d => d.toISOString().slice(0, 10));
    trouvees.set(iso[0], { debut: iso[0], fin: iso.length > 1 ? iso.at(-1) : null });
  };
  const jour = `(?:(dim|lun|mar|mer|jeu|ven|sam)[a-z]*\\.?\\s+)?`;
  const nombre = '(\\d{1,2})(?:er|st|nd|rd|th)?';
  for (const m of t.matchAll(new RegExp(`${jour}${nombre}((?:\\s*(?:,|&|\\+|et|au|-|/)\\s*(?:(?:dim|lun|mar|mer|jeu|ven|sam)[a-z]*\\s+)?\\d{1,2}(?:er)?)*)\\s+(${NOMS_MOIS})\\b\\.?(?:\\s+(20\\d\\d))?`, 'g')))
    ajoute([+m[2], ...(m[3].match(/\d+/g) || []).map(Number)], numMois(m[4]), m[5] && +m[5], m[1]);
  // « 31.07 / 01.08.2027 » : deux dates qui se suivent = une seule soirée sur deux jours
  t = t.replace(/(?<![\d./])(\d{1,2})[./](\d{1,2})\s*(?:[-/>→–&]|au|et)\s*(\d{1,2})[./](\d{1,2})[./](20\d\d|\d\d)(?![\d./])/g, (tout, j1, m1, j2, m2, a) => {
    const an = +a < 100 ? 2000 + +a : +a, d1 = Date.UTC(an, m1 - 1, j1), d2 = Date.UTC(an, m2 - 1, j2);
    if (m1 > 12 || m2 > 12 || d2 - d1 !== 864e5) return tout;
    trouvees.set(new Date(d1).toISOString().slice(0, 10), { debut: new Date(d1).toISOString().slice(0, 10), fin: new Date(d2).toISOString().slice(0, 10) });
    return ' ';
  });
  for (const m of t.matchAll(new RegExp(`(?<![\\d./:-])${jour}(\\d{1,2})([./-])(\\d{1,2})\\3(20\\d\\d|\\d\\d)(?![\\d./-])`, 'g')))
    ajoute([+m[2]], +m[4], +m[5], m[1]);
  // jj/mm sans année : seulement avec un jour de semaine ou un calendrier juste devant
  for (const m of t.matchAll(/(?:(dim|lun|mar|mer|jeu|ven|sam)[a-z]*\.?\s+|[📅🗓️📆]\s*(?:le\s+)?|\ble\s+)(\d{1,2})[./](\d{1,2})(?![\d./€]|\s*€)/gu))
    ajoute([+m[2]], +m[3], null, m[1]);
  return [...trouvees.values()];
}

const lieuDans = t => propre(t.match(/📍\s*([^\n,(•|]{3,60})/u)?.[1]);

// Ville seulement si elle est écrite : « Nom (57) », ou une grande ville sur la ligne 📍 ou dans le texte.
const PIEGES = new Set(['nice', 'tours', 'lens', 'sens', 'vienne', 'dole', 'die', 'gap', 'pau', 'bar', 'rue', 'cannes', 'sete']);
async function villeDans(t) {
  const m = t.match(/([\p{Lu}][\p{L}' -]{2,40}?)\s*\((\d{2}|2[AB])\d{0,3}\)/u);
  if (m) {
    const mots = m[1].trim().split(/\s+/);
    for (let i = 0; i < mots.length; i++) { const v = await centreVille(mots.slice(i).join(' '), m[2]); if (v) return v; }
  }
  const ligne = t.match(/📍[^\n]*/u)?.[0];
  for (const [zone, liste] of [[ligne, VILLES], [t, VILLES.slice(0, 250).filter(v => !PIEGES.has(v.cle))]]) {
    if (!zone) continue;
    const z = ` ${cle(zone)} `;
    const v = liste.filter(x => x.cle.length > 3 && z.includes(` ${x.cle} `)).sort((a, b) => b.cle.length - a.cle.length)[0];
    if (v) return v;
  }
  return null;
}

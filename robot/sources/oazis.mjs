// Oazis : accord écrit de Nicolas, le 29/12/2026, pour les dates techno (nom, date, lieu, line-up, prix), avec un lien vers la page Oazis de chaque soirée.
// Ses règles : un passage par jour, 5 secondes entre deux pages. Première étape : regarder comment les pages sont faites (six pages, une seule fois).
import { jsonLd, telecharge, verifieRobots } from '../outils.mjs';

const OAZIS = 'https://oazis.app', PAUSE = 5000;
const lisPage = async u => { await verifieRobots(u); return telecharge(u, { type: 'texte', essais: 1, delai: 20000, pause: PAUSE }); };

export default {
  id: 'oazis', nom: 'Oazis (Allemagne, Pays-Bas, Suisse, France…)', site: OAZIS, acces: 'JSON-LD des pages, avec l’accord écrit d’Oazis', videOk: true, pages: true,
  async lis(cache = {}) {
    if (cache.vu) return cache;
    const vu = { le: new Date().toISOString() };
    const essaie = async (nom, u, garde) => { try { const t = await lisPage(u); vu[nom] = { u, octets: t.length, ...garde(t) }; } catch (e) { vu[nom] = { u, souci: e.message }; } };
    const adresses = t => { const l = [...t.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => m[1]); return { nb: l.length, techno: l.filter(u => /\/techno(\/|$)/.test(u)).slice(0, 400), exemples: l.filter((_, i) => i % Math.ceil(l.length / 25) === 0) }; };
    const donnees = t => ({ blocs: jsonLd(t).map(b => JSON.stringify(b)).map(b => b.length > 6000 ? b.slice(0, 6000) + `… (${b.length})` : b), liens: [...new Set([...t.matchAll(/href=["'](\/[^"'#]+)["']/g)].map(m => m[1]))].slice(0, 160) });
    await essaie('pages0', `${OAZIS}/sitemaps/pages-0.xml`, adresses);
    await essaie('portail', `${OAZIS}/sitemaps/portail.xml`, adresses);
    await essaie('ville', `${OAZIS}/sorties/cologne/techno`, donnees);
    await essaie('mois', `${OAZIS}/sorties/cologne/techno/janvier-2027`, donnees);
    await essaie('soiree', `${OAZIS}/evenements/hardbounce`, donnees);
    console.log(`· oazis : ${Object.entries(vu).filter(([, v]) => v.u).map(([k, v]) => `${k} ${v.souci || v.octets}`).join(', ')}`);
    return { vu };
  },
  traduis: () => [],
};

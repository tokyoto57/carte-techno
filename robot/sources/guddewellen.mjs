// De Gudde Wëllen (Luxembourg-Ville) : agenda public du bar-club. On ouvre chaque soirée « Clubbing » pour l'heure et le style.
import { telecharge, verifieRobots, propre, texteHtml, dateAnglaise, heure24 } from '../outils.mjs';
import { sortieElectro } from '../filtre.mjs';

const SITE = 'https://deguddewellen.lu', PERIME = 4 * 864e5;
const champ = (bloc, classe) => propre(texteHtml(bloc.match(new RegExp(`class="[^"]*\\b${classe}\\b[^"]*"[^>]*>([\\s\\S]*?)</`))?.[1]));

export default {
  id: 'guddewellen', nom: 'De Gudde Wëllen (Luxembourg)', site: `${SITE}/agenda`, acces: 'agenda public du site', pages: true,
  async lis(cache = {}) {
    await verifieRobots(`${SITE}/agenda`);
    const liste = lisAgenda(await telecharge(`${SITE}/agenda`, { type: 'texte' })), pages = {};
    if (!liste.length) throw new Error('l’agenda de De Gudde Wëllen a changé de format');
    for (const e of liste) {
      if (e.genre !== 'clubbing' || Date.parse(e.jour) < Date.now() - 864e5) continue;
      const avant = cache[e.url];
      if (avant && avant.jour === e.jour && avant.nom === e.nom && Date.now() - avant.lu < PERIME) { pages[e.url] = avant; continue; }
      await verifieRobots(e.url);
      pages[e.url] = { jour: e.jour, nom: e.nom, lu: Date.now(), fiche: traduis(await telecharge(e.url, { type: 'texte' }), e) };
    }
    return pages;
  },
  traduis: pages => Object.values(pages).map(p => p.fiche).filter(Boolean),
};

export function lisAgenda(html) {
  return html.split(/(?=<div[^>]*class="[^"]*\bw-dyn-item\b)/).slice(1).map(bloc => {
    const chemin = bloc.match(/href="(\/events\/[^"#?]+)"/)?.[1], jour = dateAnglaise(champ(bloc, 'agenda_event-date'));
    return chemin && jour ? { url: SITE + chemin, jour, nom: champ(bloc, 'agenda_event-name'), salle: champ(bloc, 'agenda_event-venue'), genre: (champ(bloc, 'agenda_event-genre') || '').toLowerCase() } : null;
  }).filter(e => e?.nom);
}

export function traduis(html, e) {
  const t = texteHtml(html), portes = heure24(t.match(/DOORS:\s*(\d{1,2}[:.]\d{2})/i)?.[1]), son = heure24(t.match(/SHOW:\s*(\d{1,2}[:.]\d{2})/i)?.[1]);
  const texte = t.replace(/^.*?SHOW:\s*\S+/i, '').replace(/©.*$/, '');
  const genre = sortieElectro(e.nom, texte);
  if (!genre) return null;
  const h = son || portes, fin = texte.match(/\b(\d{1,2})[.:h](\d{2})\s*[-–]\s*(\d{1,2})[.:h](\d{2})\b/);
  // Fin écrite sur la page (« 23.00-03.00 »), seulement si elle part de la même heure
  const duree = fin && h === `${fin[1].padStart(2, '0')}:${fin[2]}` ? `${fin[3].padStart(2, '0')}:${fin[4]}` : null;
  const lendemain = new Date(Date.parse(e.jour) + 864e5).toISOString().slice(0, 10);
  const prix = texte.match(/(?:\||entr\w+|tickets?|doors?|pre-?sale|abendkasse|caisse|eintritt|prix|price)[^€]{0,25}?(?<![\d.,])(\d{1,3}(?:[.,]\d{2})?) ?€/i)?.[1];
  return {
    nom: e.nom.replace(/^(postponed|cancelled|canceled)\s*[-–:]\s*/i, ''), debut: h ? `${e.jour}T${h}` : e.jour, fin: duree ? `${duree < h ? lendemain : e.jour}T${duree}` : null,
    lieu: e.salle || 'De Gudde Wëllen', adresse: e.salle === 'De Gudde Wëllen' || !e.salle ? '17 rue du Saint-Esprit, 1475 Luxembourg' : null, ville: 'Luxembourg', dep: null, pays: 'LU',
    lat: null, lon: null, precision: 'ville', ...genre, prix: /\b(free entry|free entrance|entr[ée]e (libre|gratuite))\b/i.test(texte) && !prix ? 'Gratuit' : prix ? `${prix.replace('.', ',')} €` : null,
    billetterie: null, site: e.url, statut: /^(cancelled|canceled)\b/i.test(e.nom) ? 'annule' : /^postponed\b/i.test(e.nom) ? 'reporte' : null,
    source: { nom: 'De Gudde Wëllen', url: e.url },
  };
}

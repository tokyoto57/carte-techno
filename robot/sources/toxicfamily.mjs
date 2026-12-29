// toxicfamily.de : l'agenda techno de Francfort et du Rhin-Main (Tanzhaus West, Robert Johnson, Silbergold, Mayence, Darmstadt…), tenu depuis 1999 par la Toxic Family.
// API publique du calendrier WordPress, robots.txt ouvert. Mentions légales : textes et images protégés, copie privée et non commerciale admise.
// On ne reprend que les faits (nom, date, lieu, line-up, style), avec le lien vers leur page.
import { propre } from '../outils.mjs';
import { cle } from '../../lib/styles.js';
import { sortieElectro } from '../filtre.mjs';
import { lisCalendrier, faits } from '../calendrier-wp.mjs';

const SITE = 'https://www.toxicfamily.de';
// Ce que joue la salle ou la soirée quand la fiche ne dit rien.
const SERIES = [[/\bgebrochene freitag\b/, { styles: ['autre'], autres: ['Drum & bass'] }]];   // rangée en « techno » dans l'agenda, mais c'est une soirée drum & bass
const HABITUDES = [[/^(tanzhaus west|dora brilliant)/, ['techno'], 'le club'], [/\btechnoclub\b/, ['techno', 'trance'], 'les éditions précédentes']];

export default {
  id: 'toxicfamily', nom: 'Toxic Family (Francfort, Rhin-Main)', site: `${SITE}/events/`, acces: 'API publique du calendrier',
  lis: () => lisCalendrier(SITE),
  traduis: l => l.map(traduis).filter(Boolean),
};

export function traduis(e) {
  const f = faits(e);
  if (!f || /\b(bustour|bus tour|flohmarkt|lesung|ausstellung|workshop)\b/.test(cle(f.fiche.nom))) return null;
  const { texte, salle, fiche } = f, trouve = sortieElectro(fiche.nom, texte, { club: true }), habitude = HABITUDES.find(([r]) => r.test(cle(salle)) || r.test(cle(fiche.nom)));
  // Tout ce qui est dans cet agenda est de l'électro ; sans style écrit, on le dit plutôt que de deviner.
  const style = SERIES.find(([r]) => r.test(cle(fiche.nom)))?.[1] || (trouve?.styles.some(s => s !== 'autre') || (trouve && !habitude) ? trouve
    : habitude ? { styles: habitude[1], autres: [], deduit: habitude[2] } : { styles: ['autre'], autres: ['Électronique'], deduit: 'l’agenda' });
  return { ...fiche, pays: 'DE', ...style, source: { nom: 'Toxic Family', url: propre(e.url) } };
}

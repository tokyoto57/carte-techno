// mjctrier.de : le Mergener Hof de Trèves (soirées Clouds, LUST, SPIN dans la cave voûtée). Programme officiel, API publique du calendrier, robots.txt ouvert.
// La maison fait aussi du métal, de l'humour et des lectures : seules les soirées électro sont gardées, d'après leurs étiquettes et leur texte.
import { propre } from '../outils.mjs';
import { cle } from '../../lib/styles.js';
import { electro, sortieElectro } from '../filtre.mjs';
import { lisCalendrier, faits } from '../calendrier-wp.mjs';

const SITE = 'https://mjctrier.de';

export default {
  id: 'mjctrier', nom: 'Mergener Hof (Trèves)', site: `${SITE}/events/list/`, acces: 'API publique du calendrier', videOk: true,
  lis: () => lisCalendrier(SITE, 6),
  traduis: l => l.map(traduis).filter(Boolean),
};

export function traduis(e) {
  const f = faits(e);
  if (!f) return null;
  const { texte, etiquettes, fiche } = f, fete = etiquettes.some(x => /^(party|rave|techno|hardtechno|house|electro)$/.test(cle(x))), techno = etiquettes.some(x => /^(rave|techno|hardtechno|hard techno|trance|hardstyle|hardcore)$/.test(cle(x)));
  const style = fete && (techno ? electro(`${fiche.nom} techno`, `${etiquettes.join(', ')} ${texte}`, []) : sortieElectro(fiche.nom, `${etiquettes.join(', ')} ${texte}`));
  return style ? { ...fiche, pays: 'DE', ...style, source: { nom: 'Mergener Hof', url: propre(e.url) } } : null;
}

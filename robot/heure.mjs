// GitHub saute des passages programmés, ou les lance avec deux ou trois heures de retard. On lui demande donc un passage toutes les deux heures,
// et le robot ne travaille que si le dernier date d'au moins cinq heures : ça donne environ quatre vrais passages par jour. Une mise à jour ou un lancement à la main passe toujours.
import { appendFileSync, readFileSync } from 'node:fs';

export const cestLheure = (evenement, genere, maintenant = Date.now()) => evenement !== 'schedule' || !(maintenant - Date.parse(genere) < 5 * 36e5);

if (process.argv[1]?.endsWith('heure.mjs')) {
  let genere = null; try { genere = JSON.parse(readFileSync(new URL('../data/etat.json', import.meta.url))).genere; } catch { /* premier passage */ }
  const oui = cestLheure(process.env.GITHUB_EVENT_NAME, genere);
  console.log(oui ? 'C’est l’heure, le robot passe.' : `Dernier passage : ${genere}. Rien à faire pour l’instant.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `oui=${oui ? 'oui' : 'non'}\n`);
}

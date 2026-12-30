// GitHub ne lance presque plus les passages programmés (panne connue depuis fin août 2026 : 5 lancés du 28 au 30/12/2026, et aucun en quinze heures le 30). Le robot prend donc
// lui-même rendez-vous : après chaque passage, .github/workflows/relais.yml attend cinq heures et le relance. L'horaire demandé à GitHub reste en secours.
// Dans les deux cas, il ne travaille que si le dernier passage date d'au moins cinq heures. Une mise à jour ou un lancement à la main passe toujours.
import { appendFileSync, readFileSync } from 'node:fs';

export const cestLheure = (evenement, genere, maintenant = Date.now()) => !['schedule', 'relais'].includes(evenement) || !(maintenant - Date.parse(genere) < 5 * 36e5);

if (process.argv[1]?.endsWith('heure.mjs')) {
  let genere = null; try { genere = JSON.parse(readFileSync(new URL('../data/etat.json', import.meta.url))).genere; } catch { /* premier passage */ }
  const oui = cestLheure(process.env.RELAIS === 'true' ? 'relais' : process.env.GITHUB_EVENT_NAME, genere);
  console.log(oui ? 'C’est l’heure, le robot passe.' : `Dernier passage : ${genere}. Rien à faire pour l’instant.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `oui=${oui ? 'oui' : 'non'}\n`);
}

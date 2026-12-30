// GitHub ne lance presque plus les passages programmés (panne connue depuis fin août 2026 : 5 lancés du 28 au 30/12/2026, et aucun en quinze heures le 30). Le robot prend donc
// lui-même rendez-vous : après chaque passage, .github/workflows/relais.yml attend cinq heures et le relance. L'horaire demandé à GitHub reste en secours.
// Dans les deux cas, il ne travaille que si le dernier passage date d'au moins cinq heures. Une mise à jour ou un lancement à la main passe toujours.
import { execSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

export const cestLheure = (evenement, genere, maintenant = Date.now()) => !['schedule', 'relais'].includes(evenement) || !(maintenant - Date.parse(genere) < 5 * 36e5);

// Deux passages ne travaillent jamais en même temps, sinon Oazis et Techno Airlines seraient lus deux fois. Le plus récent attend toujours que les plus anciens aient fini.
// Un passage programmé laisse la place à tout passage plus récent, une mise à jour seulement à une mise à jour plus récente : sinon elle ne serait pas mise en ligne.
// Un passage coincé dans la file d'attente de GitHub ne bloque personne (vu le 30/12/2026 : plus de 40 minutes sans machine), c'est pour ça qu'il n'y a pas de « concurrency » dans collecte.yml.
export const place = (moi, passages, evenement) => {
  const enCours = passages.filter(p => p.status === 'in_progress' && p.id !== moi), programme = ['schedule', 'relais'].includes(evenement);
  return enCours.some(p => p.id > moi && (programme || p.event === 'push')) ? 'remplacé' : enCours.some(p => p.id < moi) ? 'attends' : 'libre';
};

async function passages() {
  const { GITHUB_REPOSITORY: depot, GH_TOKEN: cle } = process.env;
  if (!depot) return [];
  try {
    const r = await fetch(`https://api.github.com/repos/${depot}/actions/workflows/collecte.yml/runs?per_page=30`, { headers: { ...(cle && { authorization: `Bearer ${cle}` }), accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(20000) });
    return r.ok ? (await r.json()).workflow_runs || [] : [];
  } catch { return []; }   // GitHub ne répond pas : on fait comme si on était seul
}

if (process.argv[1]?.endsWith('heure.mjs')) {
  const moi = Number(process.env.GITHUB_RUN_ID) || 0, evenement = process.env.RELAIS === 'true' ? 'relais' : process.env.GITHUB_EVENT_NAME, debut = Date.now();
  let p = place(moi, await passages(), evenement), attendu = false;
  while (p === 'attends' && Date.now() - debut < 35 * 6e4) {
    console.log('Un passage plus ancien tourne encore, j’attends qu’il finisse.');
    await new Promise(r => setTimeout(r, 30000)); attendu = true; p = place(moi, await passages(), evenement);
  }
  if (attendu) execSync('git fetch -q origin main && git reset -q --hard origin/main');   // ce que l'autre vient d'écrire, dont la date de ses passages du jour
  let genere = null; try { genere = JSON.parse(readFileSync(new URL('../data/etat.json', import.meta.url))).genere; } catch { /* premier passage */ }
  const oui = p !== 'remplacé' && cestLheure(evenement, genere);
  console.log(oui ? 'C’est l’heure, le robot passe.' : p === 'remplacé' ? 'Un passage plus récent tourne déjà, je lui laisse la place.' : `Dernier passage : ${genere}. Rien à faire pour l’instant.`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `oui=${oui ? 'oui' : 'non'}\n`);
}

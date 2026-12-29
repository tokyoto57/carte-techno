// Dernier contrôle avant la mise en ligne : au moindre fichier illisible le passage s'arrête et le site garde sa version d'avant.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const fichiers = d => readdirSync(d).flatMap(n => { const f = join(d, n); return statSync(f).isDirectory() ? fichiers(f) : [f]; });

export function controle(dossier) {
  const soucis = [];
  for (const f of fichiers(dossier)) {
    if (!/\.(json|webmanifest|js|css|html)$/.test(f)) continue;
    const texte = readFileSync(f, 'utf8');
    if (/^(<{7}|>{7}) /m.test(texte)) soucis.push(`${f} : deux versions mélangées`);
    else if (/\.(json|webmanifest)$/.test(f)) { try { JSON.parse(texte); } catch (e) { soucis.push(`${f} : ${e.message}`); } }
    else if (/\.js$/.test(f)) { try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch { soucis.push(`${f} : erreur dans le code`); } }
  }
  // Les pages pour Google (robot/pages.mjs) : si l'une manque ou affiche un trou du code, on ne met pas en ligne.
  if (existsSync(join(dossier, 'soirees'))) {
    for (const f of ['soirees/index.html', 'mentions/index.html', 'sitemap.xml']) if (!existsSync(join(dossier, f))) soucis.push(`${f} : absent`);
    for (const f of fichiers(join(dossier, 'soirees'))) if (/>[^<]*\b(undefined|NaN|\[object Object\])\b/.test(readFileSync(f, 'utf8'))) soucis.push(`${f} : un trou dans la page`);
  }
  try {
    const { soirees } = JSON.parse(readFileSync(join(dossier, 'data/soirees.json'), 'utf8'));
    if (!soirees?.length) soucis.push('data/soirees.json : aucune soirée');
  } catch { if (!soucis.some(s => s.includes('soirees.json'))) soucis.push('data/soirees.json : illisible'); }
  return soucis;
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const soucis = controle(process.argv[2] || '.');
  soucis.forEach(s => console.error(`✗ ${s}`));
  if (soucis.length) process.exit(1);
  console.log('✓ site lisible');
}

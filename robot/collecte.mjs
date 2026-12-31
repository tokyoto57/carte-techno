// Le robot : interroge chaque source, réunit les doublons, écrit data/soirees.json et data/etat.json.
// Une source en panne ne casse rien : ses dernières soirées connues restent, avec leur ancienne date de vérification.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { centreVille, finCalcul, finCredible, instant, Refus } from './outils.mjs';
import { fusionne, gardeIds } from './fusion.mjs';
import { placeAdresses } from './adresses.mjs';
import { relieBoites } from './boites.mjs';
import { completeBillets } from './billets.mjs';
import programmes from './sources/boites.mjs';
import stagedates from './sources/stagedates.mjs';
import oazis from './sources/oazis.mjs';
import technoairlines from './sources/technoairlines.mjs';
import xceed from './sources/xceed.mjs';
import guddewellen from './sources/guddewellen.mjs';
import mauerpfeiffer from './sources/mauerpfeiffer.mjs';
import robertjohnson from './sources/robertjohnson.mjs';
import silbergold from './sources/silbergold.mjs';
import weareone from './sources/weareone.mjs';
import openagenda from './sources/openagenda.mjs';
import billetteries from './sources/billetteries.mjs';
import harderstylemap from './sources/harderstylemap.mjs';
import raveparty from './sources/raveparty.mjs';
import goabase from './sources/goabase.mjs';
import kulturs from './sources/kulturs.mjs';
import sitraka from './sources/sitraka.mjs';
import wou from './sources/wou.mjs';
import toxicfamily from './sources/toxicfamily.mjs';
import mjctrier from './sources/mjctrier.mjs';
import coze from './sources/coze.mjs';
import tasoiree from './sources/tasoiree.mjs';
import ticketmaster from './sources/ticketmaster.mjs';
import instagram from './sources/instagram.mjs';
import manuel from './sources/manuel.mjs';

const SOURCES = [openagenda, billetteries, harderstylemap, raveparty, goabase, manuel, programmes, stagedates, xceed, oazis, technoairlines, guddewellen, mauerpfeiffer, robertjohnson, silbergold, weareone, mjctrier, wou, sitraka, coze, tasoiree, toxicfamily, kulturs, ticketmaster, instagram];
const ici = p => new URL(p, import.meta.url);
const lis = (p, defaut) => { try { return JSON.parse(readFileSync(ici(p))); } catch { return defaut; } };
// Une entrée par ligne : l'historique GitHub reste lisible.
const lignes = l => '[\n' + l.map(x => JSON.stringify(x)).join(',\n') + '\n]';
const maintenant = new Date().toISOString();

async function passe(src) {
  const memoire = lis(`cache/${src.id}.json`, { ok: null, fiches: [] });
  const etat = { id: src.id, nom: src.nom, site: src.site, acces: src.acces };
  const manque = (src.cles || []).filter(c => !process.env[c]);
  if (manque.length) return { etat: { ...etat, etat: 'eteinte', message: `Il manque ${manque.join(' et ')} dans les secrets GitHub` }, fiches: [] };
  try {
    const brut = await src.lis(lis(`cache/${src.id}-pages.json`, {})), lu = src.luLe?.(brut) ? new Date(src.luLe(brut)).toISOString() : maintenant;
    const fiches = (await src.traduis(brut)).filter(f => f.nom && f.debut).map(f => ({ ...f, src: src.id, vu: f.vu || maintenant }));
    const avenir = memoire.fiches.filter(f => finCalcul(f) > Date.now()).length;
    if (!src.videOk && (!fiches.length && avenir || fiches.length < avenir / 4)) throw new Error(`réponse suspecte : ${fiches.length} soirées au lieu d'environ ${avenir}`);
    for (const f of fiches) {
      if (f.pays === 'FR') delete f.pays;                                // absent = France
      if (!f.ville || (!f.pays && f.lat != null)) continue;
      const v = await centreVille(f.ville, f.dep, f.pays);
      if (!v) continue;
      if (f.pays) f.ville = v.nom;                                       // Trier, Köln, Gent… → le nom français
      if (f.lat == null) Object.assign(f, { lat: v.lat, lon: v.lon, precision: 'ville' });
    }
    mkdirSync(ici('cache'), { recursive: true });
    writeFileSync(ici(`cache/${src.id}.json`), `{"ok":"${lu}","fiches":${lignes(fiches)}}\n`);
    if (src.pages) writeFileSync(ici(`cache/${src.id}-pages.json`), '{\n' + Object.entries(brut.pages || brut).map(([u, p]) => `${JSON.stringify(u)}:${JSON.stringify(p)}`).join(',\n') + '\n}\n');
    const souci = src.souci?.(brut);
    return { etat: { ...etat, etat: souci ? 'refus' : 'ok', ok: lu, ...(souci ? { message: souci } : {}) }, fiches };
  } catch (e) {
    console.error(`✗ ${src.nom} : ${e.message}`);
    return { etat: { ...etat, etat: e.attente ? 'attente' : e instanceof Refus ? 'refus' : 'panne', ok: memoire.ok, message: e.attente || e.message }, fiches: memoire.fiches };
  }
}

const passages = await Promise.all(SOURCES.map(passe));
const fiches = passages.flatMap(p => p.fiches).map(finCredible).filter(f => finCalcul(f) > Date.now() && instant(f.debut) < Date.now() + 3 * 365 * 864e5);
await placeAdresses(fiches);
const soirees = gardeIds(fusionne(fiches), lis('../data/soirees.json', {}).soirees || []);
// Comment on entre : le robot ouvre la page des soirées sans lien de billetterie, et celles d'aujourd'hui et de demain pour savoir si c'est complet.
const refusees = new Set(lis('../data/manuel.json', []).filter(e => e.relire === false && e.lien).map(e => new URL(e.lien).href));
const notes = await completeBillets(soirees, lis('cache/billets.json', {}), { exclues: refusees, essai: true }).catch(e => { console.error(`✗ billets : ${e.message}`); return null; });
if (notes) writeFileSync(ici('cache/billets.json'), '{\n' + Object.entries(notes).map(([id, n]) => `${JSON.stringify(id)}:${JSON.stringify(n)}`).join(',\n') + '\n}\n');
for (const p of passages) {
  p.etat.nb = fiches.filter(f => f.src === p.etat.id).length;
  console.log(`${p.etat.etat === 'ok' ? '✓' : '·'} ${p.etat.nom} : ${p.etat.nb} soirées${p.etat.message ? ` (${p.etat.message})` : ''}`);
}
if (!soirees.length) { console.error('Aucune soirée : on garde le fichier précédent.'); process.exit(1); }
writeFileSync(ici('../data/soirees.json'), `{"genere":"${maintenant}","soirees":${lignes(soirees)}}\n`);
writeFileSync(ici('../data/etat.json'), JSON.stringify({ genere: maintenant, total: soirees.length, sources: passages.map(p => p.etat) }, null, 1) + '\n');
const boites = await relieBoites(lis('../data/annuaire.json', []), soirees);
writeFileSync(ici('../data/boites.json'), lignes(boites) + '\n');
console.log(`→ ${soirees.length} soirées après fusion de ${fiches.length} fiches. ${boites.length} boîtes, dont ${boites.filter(b => b.s.length).length} avec des dates.`);

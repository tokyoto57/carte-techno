// Essais du serveur contre une vraie base Postgres vide :
//   BASE=postgres://postgres@127.0.0.1:5432/postgres deno test -A serveur/essais.mjs
// Le but principal : quelqu'un qui n'est ni ami ni dans le groupe ne doit RIEN voir.
import postgres from 'npm:postgres@3.4.7';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { repond } from './amis.js';

const BASE = process.env.BASE || 'postgres://postgres@127.0.0.1:5432/postgres';
const base = 'essai_' + Math.random().toString(36).slice(2, 10);
const racine = postgres(BASE, { max: 1 });
await racine.unsafe(`create database ${base}`);
const sql = postgres(BASE.replace(/\/[^/]*$/, '/' + base), { prepare: false, max: 5, onnotice() { } });
await sql.unsafe(await Deno.readTextFile(new URL('tables.sql', import.meta.url)));

let ip = 1;
async function brut(corps, { origine = 'https://tokyoto57.github.io', methode = 'POST', adresse = '10.0.0.' + ip } = {}) {
  const r = await repond(new Request('https://x.supabase.co/functions/v1/amis', { method: methode, headers: { ...(origine && { origin: origine }), 'x-forwarded-for': adresse }, body: methode === 'POST' ? (typeof corps === 'string' ? corps : JSON.stringify(corps)) : undefined }), sql, { sel: 'essai' });
  const t = await r.text();
  return { code: r.status, tetes: r.headers, ...(t ? JSON.parse(t) : {}) };
}
const perso = () => Array.from({ length: 12 }, () => '23456789ABCDEFGHJKMNPQRSTUVWXYZ'[Math.random() * 31 | 0]).join('');
class Tel {   // le téléphone de quelqu'un
  static async nouveau(nom, soirees) { ip++; const cle = perso(), r = await brut({ action: 'inscrire', nom, cle, soirees }); assert.equal(r.code, 200, r.erreur); return Object.assign(new Tel(), { nom, cle, etat: r }); }
  async fait(action, plus = {}) { const r = await brut({ action, cle: this.cle, ...plus }); if (r.code === 200) this.etat = r; return r; }
  async voit() { const r = await this.fait('etat'); return r.sorties.map(s => `${[r.moi, ...r.amis, ...r.groupes.flatMap(g => g.membres)].find(p => p.id === s.qui)?.nom}:${s.nom}`).sort(); }
}
const dans = j => new Date(Date.now() + j * 864e5).toISOString().slice(0, 10);
const soiree = (nom, j = 10, plus = {}) => ({ id: [...nom].reduce((a, c) => a * 31 + c.charCodeAt() >>> 0, 7).toString(16).padStart(10, '0'), nom, debut: `${dans(j)}T23:00`, lieu: 'Studio Saglio', ville: 'Strasbourg', lien: 'https://exemple.fr/x', ...plus });
const refuse = async (p, code, motif) => { const r = await p; assert.equal(r.code, code, JSON.stringify(r)); if (motif) assert.match(r.erreur, motif); return r; };

test('un inconnu ne voit rien, même en essayant tout', async () => {
  const coco = await Tel.nouveau('Coco', [soiree('Hard Bunker')]), lea = await Tel.nouveau('Léa', [soiree('Tekno Forest')]), x = await Tel.nouveau('Inconnu', [soiree('Chez lui')]);
  await coco.fait('groupe', { nom: 'Les potes' });
  const g = coco.etat.groupes[0];
  await lea.fait('rejoindre', { code: g.invitation });
  assert.deepEqual(await lea.voit(), ['Coco:Hard Bunker', 'Léa:Tekno Forest']);
  assert.deepEqual(await coco.voit(), ['Coco:Hard Bunker', 'Léa:Tekno Forest']);
  assert.deepEqual(await x.voit(), ['Inconnu:Chez lui']);
  // Il demande Coco en ami : tant que Coco n'accepte pas, rien.
  await x.fait('demander', { nom: 'coco' });
  assert.deepEqual(await x.voit(), ['Inconnu:Chez lui']);
  assert.deepEqual(await coco.voit(), ['Coco:Hard Bunker', 'Léa:Tekno Forest'], 'et Coco ne voit pas non plus ses soirées');
  await refuse(x.fait('accepter', { id: coco.etat.moi.id }), 404);   // il n'accepte pas sa propre demande
  await refuse(x.fait('accepter', { id: lea.etat.moi.id }), 404);
  await refuse(x.fait('renouveler', { groupe: g.id }), 403);
  await refuse(x.fait('exclure', { groupe: g.id, id: lea.etat.moi.id }), 403);
  await refuse(x.fait('quitter', { groupe: g.id }), 404);
  await refuse(x.fait('rejoindre', { code: 'AAAAAAAA' }), 404);
  await x.fait('oublier', { id: soiree('Hard Bunker').id });
  const texte = JSON.stringify(x.etat);
  for (const secret of ['Hard Bunker', 'Tekno Forest', 'Léa', 'Les potes', g.invitation, coco.etat.moi.invitation]) assert.ok(!texte.includes(secret), `il voit « ${secret} »`);
  assert.deepEqual(await coco.voit(), ['Coco:Hard Bunker', 'Léa:Tekno Forest'], 'rien n’a bougé chez Coco');
  await coco.fait('retirer', { id: x.etat.moi.id });   // demande refusée
  assert.deepEqual((await x.fait('etat')).envoyees, []);
});

test('sans clé, ou avec une mauvaise, rien', async () => {
  for (const c of [{ action: 'etat' }, { action: 'etat', cle: 'x' }, { action: 'etat', cle: null }, { action: 'etat', cle: { a: 1 } }, { action: 'supprimer', cle: perso() }]) await refuse(brut(c), 401);
  for (const c of ['', 'pas du json', '3', 'null', '{"action":"constructor"}', '{"action":"__proto__"}', '{}']) assert.equal((await brut(c)).code, 400, c);
});

test('amis : demande, accord, refus, demandes croisées, fin', async () => {
  const a = await Tel.nouveau('Ana', [soiree('A')]), b = await Tel.nouveau('Béa', [soiree('B')]), c = await Tel.nouveau('Cyril', [soiree('C')]);
  await a.fait('demander', { nom: ' BEA ' });
  assert.deepEqual(a.etat.envoyees.map(p => p.nom), ['Béa']);
  await b.fait('etat'); assert.deepEqual(b.etat.recues.map(p => p.nom), ['Ana']);
  await b.fait('accepter', { id: a.etat.moi.id });
  assert.deepEqual(await a.voit(), ['Ana:A', 'Béa:B']); assert.deepEqual(await b.voit(), ['Ana:A', 'Béa:B']);
  await a.fait('demander', { nom: 'bea' });   // redemander ne casse rien
  assert.deepEqual(await a.voit(), ['Ana:A', 'Béa:B']);
  await b.fait('demander', { nom: 'cyril' }); await c.fait('demander', { nom: 'béa' });   // chacun a demandé l'autre
  assert.deepEqual(await c.voit(), ['Béa:B', 'Cyril:C'], 'pas Ana : l’amie de mon amie n’est pas mon amie');
  await c.fait('retirer', { id: a.etat.moi.id });   // il ne peut pas casser l'amitié des autres
  assert.deepEqual(await a.voit(), ['Ana:A', 'Béa:B']);
  await a.fait('retirer', { id: b.etat.moi.id });
  assert.deepEqual(await a.voit(), ['Ana:A']); assert.deepEqual(await b.voit(), ['Béa:B', 'Cyril:C']);
  // Béa a été retirée : ni une demande ni le vieux lien d'Ana ne la font revenir, et rien ne lui dit pourquoi.
  await b.fait('rejoindre', { code: a.etat.moi.invitation }); await b.fait('demander', { nom: 'ana' });
  assert.deepEqual(await b.voit(), ['Béa:B', 'Cyril:C']); assert.deepEqual(b.etat.envoyees.map(p => p.nom), ['Ana']);
  assert.deepEqual(await a.voit(), ['Ana:A']); assert.deepEqual(a.etat.recues, []);
  await a.fait('demander', { nom: 'béa' });   // Ana change d'avis : la demande de Béa attendait, elles redeviennent amies
  assert.deepEqual(await a.voit(), ['Ana:A', 'Béa:B']);
  // Demande refusée, puis redemandée : Dora n'est plus embêtée. Une demande que j'annule moi-même ne bloque personne.
  const d = await Tel.nouveau('Dora', [soiree('Do')]); await c.fait('demander', { nom: 'dora' }); await d.fait('retirer', { id: c.etat.moi.id });
  await c.fait('demander', { nom: 'dora' }); await d.fait('etat'); assert.deepEqual(d.etat.recues, []); assert.deepEqual(await c.voit(), ['Béa:B', 'Cyril:C']);
  await a.fait('demander', { nom: 'dora' }); await a.fait('retirer', { id: d.etat.moi.id }); await d.fait('demander', { nom: 'ana' }); await a.fait('etat'); assert.deepEqual(a.etat.recues.map(p => p.nom), ['Dora']);
  await refuse(a.fait('demander', { nom: 'personne ici' }), 404); await refuse(a.fait('demander', { nom: 'ana' }), 400); await refuse(a.fait('demander', {}), 404);
});

test('lien d’ami : ami tout de suite, et un lien changé ne marche plus', async () => {
  const a = await Tel.nouveau('Dan', [soiree('D')]), b = await Tel.nouveau('Eva', [soiree('E')]), code = a.etat.moi.invitation;
  assert.deepEqual((await brut({ action: 'apercu', code })).apercu, { type: 'ami', nom: 'Dan' });
  await b.fait('rejoindre', { code: code.toLowerCase().replace(/(.{4})/, '$1 - ') });
  assert.deepEqual(await b.voit(), ['Dan:D', 'Eva:E']);
  await refuse(a.fait('rejoindre', { code }), 400);
  await a.fait('renouveler'); assert.notEqual(a.etat.moi.invitation, code);
  await refuse(brut({ action: 'apercu', code }), 404);
  assert.deepEqual(await b.voit(), ['Dan:D', 'Eva:E'], 'les amis déjà faits restent');
});

test('groupe : on se voit entre membres, l’exclu ne voit plus et son vieux lien est mort', async () => {
  const a = await Tel.nouveau('Fab', [soiree('F')]), b = await Tel.nouveau('Gus', [soiree('G')]), c = await Tel.nouveau('Hal', [soiree('H')]);
  await a.fait('groupe', { nom: '  Nibirii\n\t2027 ' });
  const g = a.etat.groupes[0]; assert.equal(g.nom, 'Nibirii 2027'); assert.equal(g.chef, true);
  assert.deepEqual((await brut({ action: 'apercu', code: g.invitation })).apercu, { type: 'groupe', nom: 'Nibirii 2027', membres: 1 });
  await b.fait('rejoindre', { code: g.invitation }); await c.fait('rejoindre', { code: g.invitation }); await c.fait('rejoindre', { code: g.invitation });
  assert.equal(c.etat.groupes[0].membres.length, 3); assert.equal(c.etat.groupes[0].chef, false);
  assert.deepEqual(await c.voit(), ['Fab:F', 'Gus:G', 'Hal:H']);
  await refuse(b.fait('exclure', { groupe: g.id, id: c.etat.moi.id }), 403);
  await a.fait('exclure', { groupe: g.id, id: c.etat.moi.id });
  assert.deepEqual(await c.voit(), ['Hal:H']); assert.deepEqual(await a.voit(), ['Fab:F', 'Gus:G']);
  await refuse(c.fait('rejoindre', { code: g.invitation }), 404);
  await refuse(a.fait('exclure', { groupe: g.id, id: a.etat.moi.id }), 400);
  await a.fait('quitter', { groupe: g.id });   // le chef part : le suivant prend la main
  await b.fait('etat'); assert.equal(b.etat.groupes[0].chef, true); assert.deepEqual(await a.voit(), ['Fab:F']);
  await b.fait('quitter', { groupe: g.id });
  assert.equal((await sql`select count(*)::integer as n from amis.groupes where id = ${g.id}`)[0].n, 0);
});

test('mes soirées : ajout, mise à jour, retrait, infos propres', async () => {
  const a = await Tel.nouveau('Ivo');
  await a.fait('aller', { soirees: [soiree('I', 5)] });
  await a.fait('aller', { soirees: [{ ...soiree('I', 6), lieu: 'Autre salle' }] });
  assert.equal(a.etat.sorties.length, 1); assert.equal(a.etat.sorties[0].lieu, 'Autre salle'); assert.equal(a.etat.sorties[0].debut.slice(0, 10), dans(6));
  await a.fait('aller', { soirees: [{ ...soiree('J'), nom: '<img src=x onerror=alert(1)>', lien: 'javascript:alert(1)', qui: 999, prix: 'x'.repeat(5000), debut: dans(12) }] });
  const j = a.etat.sorties[1]; assert.equal(j.lien, undefined); assert.equal(j.prix, undefined); assert.equal(j.qui, a.etat.moi.id); assert.equal(j.debut, dans(12));
  for (const s of [null, 3, {}, soiree('K', -30), soiree('K', 3000), { ...soiree('K'), id: "x'; drop table amis.sorties; --" }, { ...soiree('K'), nom: ' ' }, { ...soiree('K'), debut: '2027-13-45T99:99' }]) await refuse(a.fait('aller', { soirees: [s] }), 400);
  await a.fait('oublier', { id: soiree('I').id }); assert.equal(a.etat.sorties.length, 1);
  await a.fait('aller', { soirees: Array.from({ length: 320 }, (_, i) => soiree('m' + i, 20)) }); assert.equal(a.etat.sorties.length, 300);
});

test('pseudos : unicité, accents, longueur, deux inscriptions au même instant', async () => {
  const inscris = (nom, plus) => brut({ action: 'inscrire', nom, cle: perso(), ...plus }, { adresse: '10.8.' + (ip++) + '.1' });
  const zoe = await Tel.nouveau('Zoé_57');
  for (const nom of ['zoe57', 'ZOÉ 57', 'Zoe-57']) await refuse(inscris(nom), 409, /déjà pris/);
  for (const nom of ['', ' ', 'a', 'x'.repeat(21), '<b>x</b>', '!!', null, 12, '-', '__--', 'L\u0435a', '東京レイブ']) assert.equal((await inscris(nom)).code, 400, String(nom));
  await refuse(inscris('Toi'), 409); await refuse(inscris(' MOI '), 409);
  for (const cle of [undefined, '', '123', 'AAAA', 'O0IL'.repeat(3), 7]) assert.equal((await inscris('Code Nul', { cle })).code, 400, String(cle));
  // La réponse s'est perdue en route : le même téléphone réessaie avec le même code, et retrouve son pseudo.
  const encore = await inscris('Zoé_57', { cle: zoe.cle }); assert.equal(encore.code, 200); assert.equal(encore.moi.id, zoe.etat.moi.id);
  const autre = await inscris('Zoé_58', { cle: zoe.cle }); assert.equal(autre.moi.id, zoe.etat.moi.id); assert.equal(autre.moi.nom, 'Zoé_58');
  await refuse(inscris('Zoe 58'), 409);
  const r = await Promise.all([1, 2, 3, 4].map(() => inscris('Même Nom')));
  assert.deepEqual(r.map(x => x.code).sort(), [200, 409, 409, 409]);
  const y = await Tel.nouveau('Yann'); await refuse(y.fait('renommer', { nom: 'zoe 58' }), 409); await y.fait('renommer', { nom: 'Yannou' }); assert.equal(y.etat.moi.nom, 'Yannou');
  await Tel.nouveau('Yann');   // l'ancien pseudo est libéré
  await Tel.nouveau('Łukasz'); await Tel.nouveau('Øyvind Ñandú');
  assert.equal((await Tel.nouveau('Pi\u202e\u200b  Pou')).etat.moi.nom, 'Pi Pou');   // signes invisibles retirés
});

test('le code perso n’est jamais gardé sur le serveur, ni les adresses IP', async () => {
  const a = await Tel.nouveau('Kim');
  for (const { relname } of await sql`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname = 'amis' and relkind = 'r'`) {
    const l = await sql.unsafe(`select t::text as l from amis.${relname} t`);
    assert.ok(!l.some(x => x.l.includes(a.cle)), relname); assert.ok(!l.some(x => /10\.0\.0\.\d/.test(x.l)), 'une adresse IP est lisible dans ' + relname);
  }
});

test('deuxième appareil avec le code perso, et changement de code', async () => {
  const a = await Tel.nouveau('Lou', [soiree('L')]), tape = ` ${a.cle.toLowerCase().replace(/(.{4})(.{4})/, '$1-$2 - ')} `;
  const pc = await brut({ action: 'etat', cle: tape }); assert.equal(pc.code, 200); assert.equal(pc.moi.nom, 'Lou'); assert.equal(pc.sorties.length, 1);
  await brut({ action: 'oublier', cle: tape, id: soiree('L').id }); assert.deepEqual(await a.voit(), [], 'les deux appareils partagent le même agenda');
  const nouvelle = perso(); await a.fait('changer', { nouvelle });
  await refuse(brut({ action: 'etat', cle: tape }), 401); a.cle = nouvelle; assert.deepEqual(await a.voit(), []);
  await refuse(a.fait('changer', { nouvelle: '1' }), 400);
});

test('effacer mon pseudo efface tout, et me retire chez les autres', async () => {
  const a = await Tel.nouveau('Max', [soiree('M')]), b = await Tel.nouveau('Nina', [soiree('N')]);
  await b.fait('rejoindre', { code: a.etat.moi.invitation }); await a.fait('groupe', { nom: 'G' }); await b.fait('rejoindre', { code: a.etat.groupes[0].invitation });
  assert.deepEqual(await b.voit(), ['Max:M', 'Nina:N']);
  const r = await a.fait('supprimer'); assert.equal(r.supprime, true); assert.equal(r.moi, undefined);
  await refuse(a.fait('etat'), 401);
  assert.deepEqual(await b.voit(), ['Nina:N']); assert.deepEqual(b.etat.amis, []); assert.equal(b.etat.groupes[0].chef, true); assert.equal(b.etat.groupes[0].membres.length, 1);
  await Tel.nouveau('Max');
});

test('registre : réservé au modérateur, et rien sur les amis, les groupes ou les soirées', async () => {
  const chef = await Tel.nouveau('Le Modo', [soiree('Sa soirée')]), a = await Tel.nouveau('Rita', [soiree('Rendez-vous secret')]), b = await Tel.nouveau('Sam', [soiree('Autre secret')]);
  await a.fait('rejoindre', { code: b.etat.moi.invitation }); await a.fait('groupe', { nom: 'Club caché' });
  await refuse(chef.fait('registre'), 403, /modérateur/); await refuse(a.fait('registre', { moderateur: true, moi: { moderateur: true } }), 403); await refuse(brut({ action: 'registre' }), 401);
  assert.ok(!('moderateur' in a.etat.moi));
  await sql`update amis.personnes set moderateur = true where id = ${chef.etat.moi.id}`;
  await sql`update amis.personnes set cree = '2026-12-28T23:30:00Z', vu = '2026-12-30' where id = ${b.etat.moi.id}`;
  const r = await brut({ action: 'registre', cle: chef.cle }); assert.equal(r.code, 200);
  assert.deepEqual(r.registre.slice(0, 3).map(p => p.nom), ['Sam', 'Rita', 'Le Modo'], 'les derniers arrivés d’abord');
  assert.deepEqual(r.registre[0], { nom: 'Sam', cree: '2026-12-29', vu: '2026-12-30' });   // date de Paris, et ces trois infos seulement
  const [{ empreinte }] = await sql`select empreinte from amis.personnes where id = ${a.etat.moi.id}`, texte = JSON.stringify(r.registre);
  for (const secret of ['secret', 'caché', a.etat.moi.invitation, b.etat.moi.invitation, empreinte, a.cle]) assert.ok(!texte.includes(secret), `le registre montre « ${secret} »`);
  assert.deepEqual(await chef.voit(), ['Le Modo:Sa soirée'], 'être modérateur ne montre pas où vont les autres'); assert.equal(chef.etat.moi.moderateur, true);
  await chef.fait('renommer', { nom: 'Le Modo 2' }); assert.equal(chef.etat.moi.moderateur, true); await refuse(a.fait('registre'), 403);
});

test('freins contre les robots', async () => {
  let r; for (let i = 0; i < 61; i++) r = await brut({ action: 'etat', cle: perso() }, { adresse: '66.6.6.6' });
  assert.equal(r.code, 429); assert.equal((await brut({ action: 'etat', cle: perso() }, { adresse: '66.6.6.7' })).code, 401);
  const a = await Tel.nouveau('Pia'); for (let i = 0; i < 61; i++) r = await a.fait('demander', { nom: 'fantome' + i });   // les essais ratés comptent aussi
  assert.equal(r.code, 429); assert.equal((await a.fait('etat')).code, 200);
  await refuse(brut('x'.repeat(150001)), 413);
});

test('ouvert seulement au site, et ménage automatique', async () => {
  assert.equal((await brut({ action: 'etat' })).tetes.get('access-control-allow-origin'), 'https://tokyoto57.github.io');
  assert.equal((await brut({ action: 'etat' }, { origine: 'https://ailleurs.example' })).tetes.get('access-control-allow-origin'), null);
  assert.equal((await brut(null, { methode: 'OPTIONS' })).code, 204);
  const a = await Tel.nouveau('Oscar', [soiree('O')]); await sql`update amis.sorties set jour = current_date - 40 where personne = ${a.etat.moi.id}`;
  const vieux = await Tel.nouveau('Oublié'); await sql`update amis.personnes set vu = current_date - 401 where id = ${vieux.etat.moi.id}`;
  assert.equal((await brut(null, { methode: 'GET' })).ok, true); assert.equal((await sql`select count(*)::integer as n from amis.sorties where personne = ${a.etat.moi.id}`)[0].n, 0);
  await refuse(vieux.fait('etat'), 401); assert.equal((await a.fait('etat')).code, 200);
  assert.equal((await brut(null, { methode: 'DELETE' })).code, 405);
});

test('fin', async () => { await sql.end(); await racine.unsafe(`drop database ${base}`); await racine.end(); });

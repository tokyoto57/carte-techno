// Le serveur de l'agenda commun. Une seule adresse, une demande JSON par action, toujours la même réponse : ce que la personne a le droit de voir.
// Une seule règle : on ne voit les soirées de quelqu'un que si on est son ami (accepté des deux côtés) ou membre d'un même groupe.
const SITE = 'https://tokyoto57.github.io';
const LETTRES = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';   // sans 0, O, 1, I ni L, pour se dicter un code sans erreur
const MAX = { sorties: 300, amis: 200, groupes: 20, membres: 60 };

class Non extends Error { constructor(message, code = 400) { super(message); this.code = code; } }

function nouveauCode(n = 8) {   // tiré sans biais parmi 31 signes
  let c = '';
  while (c.length < n) for (const o of crypto.getRandomValues(new Uint8Array(2 * n))) if (o < 248 && c.length < n) c += LETTRES[o % 31];
  return c;
}
const empreinte = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map(x => x.toString(16).padStart(2, '0')).join('');
const cleNom = t => String(t).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const lisCode = t => typeof t === 'string' ? t.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 40) : '';
const phrase = (t, max) => typeof t === 'string' ? t.normalize('NFC').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, max) || null : null;
const numero = n => Number.isInteger(n) && n > 0 && n < 2 ** 31 ? n : 0;

// Le code perso est tiré sur le téléphone : si la réponse se perd en route, la personne l'a déjà.
async function lisPerso(t) {
  const c = lisCode(t);
  if (c.length !== 12 || [...c].some(x => !LETTRES.includes(x))) throw new Non('Code perso illisible.');
  return empreinte(c);
}
// Alphabet latin seulement : un « Lеa » écrit avec un « е » russe se ferait passer pour Lea dans une demande d'ami.
function lisNom(t) {
  const nom = (phrase(t, 40) || '').normalize('NFKC');
  if (!/^[\p{Script=Latin}\d][\p{Script=Latin}\d ._-]*$/u.test(nom) || nom.length > 20 || cleNom(nom).length < 2) throw new Non('Un pseudo fait 2 à 20 signes : lettres, chiffres, espace, point ou tiret.');
  if (['toi', 'moi'].includes(cleNom(nom))) throw new Non('Ce pseudo est déjà pris.', 409);   // l'appli écrit « Toi » pour la personne elle-même
  return nom;
}
function lisSoiree(s) {
  const debut = String(s?.debut || ''), jour = debut.slice(0, 10), quand = Date.parse(jour);
  if (!/^[0-9a-f]{6,20}$/.test(s?.id) || !/^\d{4}-\d\d-\d\d(T\d\d:\d\d)?$/.test(debut) || !(quand > Date.now() - 4 * 864e5 && quand < Date.now() + 1100 * 864e5)) throw new Non('Soirée illisible.');
  const infos = { debut, nom: phrase(s.nom, 140), lieu: phrase(s.lieu, 90), ville: phrase(s.ville, 60), lien: /^https:\/\/[^\s"<>]{4,400}$/.test(s.lien) ? s.lien : null };
  if (!infos.nom) throw new Non('Soirée illisible.');
  for (const k of Object.keys(infos)) if (infos[k] === null) delete infos[k];
  return { id: s.id, jour, infos };
}

// Pas plus de `max` essais par heure (ou par jour) pour une même clé. Toujours hors transaction : un essai raté compte aussi.
async function freine(sql, cle, max, pas = 'hour') {
  const [{ nb }] = await sql`insert into amis.freins (cle, heure) values (${cle}, date_trunc(${pas}, now())) on conflict (cle, heure) do update set nb = amis.freins.nb + 1 returning nb`;
  if (nb > max) throw new Non('Trop d’essais. Réessaie plus tard.', 429);
}
const FREINS = { demander: [60, 'day'], rejoindre: [60], renommer: [10, 'day'], groupe: [30, 'day'], renouveler: [60, 'day'], changer: [20, 'day'] };

async function etat(sql, moi) {
  const [amities, groupes, sorties] = await Promise.all([
    sql`select p.id, p.nom, x.acceptee, x.demandeur, exists (select 1 from amis.refus r where r.qui = ${moi.id} and r.contre = p.id) as refusee
        from amis.amities x join amis.personnes p on p.id = case when x.a = ${moi.id} then x.b else x.a end where ${moi.id} in (x.a, x.b) order by p.cle_nom`,
    sql`select g.id, g.nom, g.invitation, coalesce(g.chef = ${moi.id}, false) as chef, (select json_agg(json_build_object('id', p.id, 'nom', p.nom) order by m.cree, p.id) from amis.membres m join amis.personnes p on p.id = m.personne where m.groupe = g.id) as membres
        from amis.groupes g where g.id in (select groupe from amis.membres where personne = ${moi.id}) order by g.cree, g.id`,
    sql`with visibles as (
          select ${moi.id}::integer as id
          union select case when a = ${moi.id} then b else a end from amis.amities where acceptee and ${moi.id} in (a, b)
          union select autres.personne from amis.membres miens join amis.membres autres on autres.groupe = miens.groupe where miens.personne = ${moi.id})
        select s.personne as qui, s.soiree, s.infos from amis.sorties s join visibles v on v.id = s.personne
        where s.jour >= current_date - 3 order by s.jour, s.cree limit 4000`,
  ]);
  const gens = l => l.map(({ id, nom }) => ({ id, nom }));
  return {
    moi: { id: moi.id, nom: moi.nom, invitation: moi.invitation, ...(moi.moderateur && { moderateur: true }) },
    amis: gens(amities.filter(x => x.acceptee)),
    recues: gens(amities.filter(x => !x.acceptee && x.demandeur !== moi.id && !x.refusee)),
    envoyees: gens(amities.filter(x => !x.acceptee && x.demandeur === moi.id)),
    groupes: groupes.map(g => ({ ...g })), sorties: sorties.map(s => ({ qui: s.qui, id: s.soiree, ...s.infos })),
  };
}

const paire = (x, y) => x < y ? [x, y] : [y, x];
// parLien : j'ouvre le lien que l'autre m'a donné, son accord est donc déjà acquis, sauf s'il m'a retiré depuis.
async function lieAmis(sql, moi, autre, parLien) {
  const [a, b] = paire(moi.id, autre.id);
  await sql`delete from amis.refus where qui = ${moi.id} and contre = ${autre.id}`;   // je le demande : je ne le refuse plus
  const [{ n, refuse }] = await sql`select (select count(*)::integer from amis.amities where ${moi.id} in (a, b)) as n, exists (select 1 from amis.refus where qui = ${autre.id} and contre = ${moi.id}) as refuse`;
  if (n >= MAX.amis) throw new Non('Ta liste d’amis est pleine.');
  // Deux demandes croisées valent accord. Une demande refusée reste « envoyée » pour celui qui l'a faite : il n'est pas prévenu.
  await sql`insert into amis.amities (a, b, demandeur, acceptee) values (${a}, ${b}, ${moi.id}, ${parLien && !refuse})
    on conflict (a, b) do update set acceptee = amis.amities.acceptee or excluded.acceptee or amis.amities.demandeur <> excluded.demandeur`;
}
async function parInvitation(sql, code) {
  const [ami] = await sql`select id, nom from amis.personnes where invitation = ${code}`;
  if (ami) return { type: 'ami', ...ami };
  const [groupe] = await sql`select g.id, g.nom, (select count(*)::integer from amis.membres where groupe = g.id) as membres from amis.groupes g where g.invitation = ${code}`;
  if (groupe) return { type: 'groupe', ...groupe };
  throw new Non('Ce lien ou ce code ne marche plus. Demande-en un nouveau.', 404);
}
async function quitte(sql, groupe, qui) {
  await sql`delete from amis.membres where groupe = ${groupe} and personne = ${qui}`;
  const [suivant] = await sql`select personne from amis.membres where groupe = ${groupe} order by cree, personne limit 1`;
  if (!suivant) await sql`delete from amis.groupes where id = ${groupe}`;
  else await sql`update amis.groupes set chef = ${suivant.personne} where id = ${groupe} and (chef = ${qui} or chef is null)`;
}
const pris = e => { if (e.code === '23505' && /cle_nom/.test(e.constraint_name || e.message)) throw new Non('Ce pseudo est déjà pris.', 409); throw e; };
const place = async (sql, moi) => { const [{ n }] = await sql`select count(*)::integer as n from amis.membres where personne = ${moi.id}`; if (n >= MAX.groupes) throw new Non('Tu es déjà dans beaucoup de groupes. Quittes-en un d’abord.'); };

// ---------- Sans pseudo ----------
const LIBRES = {
  async inscrire(sql, { nom, cle, soirees }, ip) {
    const n = lisNom(nom), perso = await lisPerso(cle);
    await freine(sql, `inscrire:${ip}`, 30);
    return sql.begin(async t => {
      // Même code perso : c'est un deuxième essai après une coupure réseau, peut-être avec un autre pseudo.
      const [moi] = await t`insert into amis.personnes (nom, cle_nom, empreinte, invitation) values (${n}, ${cleNom(n)}, ${perso}, ${nouveauCode()})
        on conflict (empreinte) do update set nom = excluded.nom, cle_nom = excluded.cle_nom returning id, nom, invitation, moderateur`.catch(pris);
      await ACTIONS.aller(t, { soirees }, moi);
      return etat(t, moi);
    });
  },
  async apercu(sql, { code }, ip) {
    await freine(sql, `apercu:${ip}`, 120);
    const { type, nom, membres } = await parInvitation(sql, lisCode(code));
    return { apercu: { type, nom, membres } };
  },
};

// ---------- Avec un pseudo : une action finit par renvoyer l'état à jour, sauf si elle a sa propre réponse ----------
const ACTIONS = {
  async etat() { },
  async aller(sql, { soirees }, moi) {
    const l = (Array.isArray(soirees) ? soirees : []).slice(0, MAX.sorties).map(lisSoiree);
    for (const s of l) await sql`insert into amis.sorties (personne, soiree, jour, infos) values (${moi.id}, ${s.id}, ${s.jour}, ${sql.json(s.infos)}) on conflict (personne, soiree) do update set jour = excluded.jour, infos = excluded.infos`;
    if (l.length) await sql`delete from amis.sorties where personne = ${moi.id} and soiree not in (select soiree from amis.sorties where personne = ${moi.id} order by cree desc limit ${MAX.sorties})`;
  },
  async oublier(sql, { id }, moi) { await sql`delete from amis.sorties where personne = ${moi.id} and soiree = ${String(id)}`; },

  async demander(sql, { nom }, moi) {
    const [autre] = await sql`select id, nom from amis.personnes where cle_nom = ${cleNom(phrase(nom, 40) || '')}`;
    if (!autre) throw new Non('Personne n’a ce pseudo. Vérifie l’orthographe, ou envoie ton lien.', 404);
    if (autre.id === moi.id) throw new Non('C’est toi, ça.');
    await lieAmis(sql, moi, autre, false);
  },
  async accepter(sql, { id }, moi) {
    const [a, b] = paire(moi.id, numero(id));
    const r = await sql`update amis.amities set acceptee = true where a = ${a} and b = ${b} and demandeur <> ${moi.id} returning a`;
    if (!r.length) throw new Non('Cette demande n’existe plus.', 404);
  },
  // Annuler ma demande, refuser la sienne, ou ne plus être amis. Dans les deux derniers cas il ne peut pas revenir tout seul, ni par une demande ni par un vieux lien.
  async retirer(sql, { id }, moi) {
    const [a, b] = paire(moi.id, numero(id));
    const [x] = await sql`delete from amis.amities where a = ${a} and b = ${b} returning demandeur, acceptee`;
    if (x && (x.acceptee || x.demandeur !== moi.id)) await sql`insert into amis.refus (qui, contre) values (${moi.id}, ${numero(id)}) on conflict do nothing`;
  },

  async rejoindre(sql, { code }, moi) {
    const x = await parInvitation(sql, lisCode(code));
    if (x.type === 'ami') { if (x.id === moi.id) throw new Non('C’est ton propre lien : envoie-le à quelqu’un d’autre.'); return lieAmis(sql, moi, x, true); }
    const [deja] = await sql`select 1 from amis.membres where groupe = ${x.id} and personne = ${moi.id}`;
    if (deja) return;
    await place(sql, moi);
    if (x.membres >= MAX.membres) throw new Non('Ce groupe est plein.');
    await sql`insert into amis.membres (groupe, personne) values (${x.id}, ${moi.id}) on conflict do nothing`;
  },
  async groupe(sql, { nom }, moi) {
    const n = phrase(nom, 30);
    if (!n) throw new Non('Donne un nom au groupe.');
    await place(sql, moi);
    const [g] = await sql`insert into amis.groupes (nom, invitation, chef) values (${n}, ${nouveauCode()}, ${moi.id}) returning id`;
    await sql`insert into amis.membres (groupe, personne) values (${g.id}, ${moi.id})`;
  },
  async quitter(sql, { groupe }, moi) {
    const [m] = await sql`select 1 from amis.membres where groupe = ${numero(groupe)} and personne = ${moi.id}`;
    if (!m) throw new Non('Tu n’es pas dans ce groupe.', 404);
    await quitte(sql, groupe, moi.id);
  },
  async exclure(sql, { groupe, id }, moi) {
    await chef(sql, groupe, moi);
    if (id === moi.id) throw new Non('Pour partir toi-même, quitte le groupe.');
    await sql`delete from amis.membres where groupe = ${groupe} and personne = ${numero(id)}`;
    await sql`update amis.groupes set invitation = ${nouveauCode()} where id = ${groupe}`;   // sinon il reviendrait avec l'ancien lien
  },
  async renouveler(sql, { groupe }, moi) {   // l'ancien lien d'invitation ne marche plus
    if (groupe) { await chef(sql, groupe, moi); await sql`update amis.groupes set invitation = ${nouveauCode()} where id = ${groupe}`; }
    else [{ invitation: moi.invitation }] = await sql`update amis.personnes set invitation = ${nouveauCode()} where id = ${moi.id} returning invitation`;
  },
  async renommer(sql, { nom }, moi) {
    const n = lisNom(nom);
    await sql`update amis.personnes set nom = ${n}, cle_nom = ${cleNom(n)} where id = ${moi.id}`.catch(pris);
    moi.nom = n;
  },
  async changer(sql, { nouvelle }, moi) { await sql`update amis.personnes set empreinte = ${await lisPerso(nouvelle)} where id = ${moi.id}`; },   // déconnecte tous les autres appareils
  async supprimer(sql, _, moi) {
    for (const { groupe } of await sql`select groupe from amis.membres where personne = ${moi.id}`) await quitte(sql, groupe, moi.id);
    await sql`delete from amis.personnes where id = ${moi.id}`;
    return { supprime: true };
  },
  // Pour la modération : les pseudos et leurs dates, rien d'autre. Même le modérateur ne voit ni les amitiés, ni les groupes, ni où vont les gens.
  async registre(sql, _, moi) {
    if (!moi.moderateur) throw new Non('Réservé au modérateur.', 403);
    return { registre: await sql`select nom, to_char(cree at time zone 'Europe/Paris', 'YYYY-MM-DD') as cree, to_char(vu, 'YYYY-MM-DD') as vu from amis.personnes order by id desc limit 3000` };
  },
};
async function chef(sql, groupe, moi) {
  const [g] = await sql`select 1 from amis.groupes where id = ${numero(groupe)} and chef = ${moi.id}`;
  if (!g) throw new Non('Seule la personne qui gère le groupe peut faire ça.', 403);
}

const propre = (o, k) => Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null;
async function traite(sql, texte, ip) {
  let c;
  try { c = JSON.parse(texte); } catch { throw new Non('Demande illisible.'); }
  if (!c || typeof c !== 'object') throw new Non('Demande illisible.');
  const libre = propre(LIBRES, c.action);
  if (libre) return libre(sql, c, ip);
  const action = propre(ACTIONS, c.action);
  if (!action) throw new Non('Demande inconnue.');
  const [moi] = await sql`select id, nom, invitation, moderateur, vu < current_date as revient from amis.personnes where empreinte = ${await empreinte(lisCode(c.cle))}`;
  if (!moi) { await freine(sql, `code:${ip}`, 60); throw new Non('Ce code perso ne correspond à aucun pseudo.', 401); }
  if (moi.revient) await sql`update amis.personnes set vu = current_date where id = ${moi.id}`;
  if (FREINS[c.action]) await freine(sql, `${c.action}:${moi.id}`, ...FREINS[c.action]);
  return await sql.begin(t => action(t, c, moi)) || etat(sql, moi);
}

// sel : un secret du serveur, pour que les adresses IP comptées par les freins ne soient jamais lisibles.
export async function repond(req, sql, { sel = '', origines = [SITE] } = {}) {
  const origine = req.headers.get('origin'), entetes = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'origin' };
  if (origines.includes(origine)) entetes['access-control-allow-origin'] = origine;
  const rends = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: entetes });
  try {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...entetes, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' } });
    if (req.method === 'GET') {   // le robot passe ici plusieurs fois par jour : ça garde la base éveillée et ça fait le ménage
      await sql`delete from amis.sorties where jour < current_date - 30`;
      await sql`delete from amis.freins where heure < now() - interval '2 days'`;
      for (const { id } of await sql`select id from amis.personnes where vu < current_date - 400 limit 50`) await sql.begin(t => ACTIONS.supprimer(t, {}, { id }));
      return rends({ ok: true });
    }
    if (req.method !== 'POST') throw new Non('Demande inconnue.', 405);
    const texte = await req.text();
    if (texte.length > 150000) throw new Non('Demande trop longue.', 413);
    return rends(await traite(sql, texte, await empreinte(`${sel}|${(req.headers.get('x-forwarded-for') || '').split(',')[0].trim()}`)));
  } catch (e) {
    if (e instanceof Non) return rends({ erreur: e.message }, e.code);
    console.error(e);
    return rends({ erreur: 'Le serveur a un souci. Réessaie dans un moment.' }, 500);
  }
}

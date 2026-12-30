// L'agenda commun : qui va à quelle soirée, avec ses amis et ses groupes.
// Le serveur (serveur/amis.js) n'envoie que ce que la personne a le droit de voir ; ici on l'affiche, et on garde une copie pour les endroits où ça ne capte pas.
import { cle, FAMILLES, familleDe } from './styles.js';

const SERVEUR = 'https://pnmfvluyoljrhpkuiewr.supabase.co/functions/v1/amis';
const LETTRES = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';   // les mêmes que sur le serveur
const RANGE = 'carte-techno-amis', PROPOSE = 'carte-techno-propose', JOUR = 864e5;
// Sur iPhone, le navigateur et l'appli posée sur l'écran d'accueil ne partagent rien : un pseudo choisi dans l'un n'est pas dans l'autre.
const IPHONE = /iP(hone|ad)/.test(navigator.userAgent), POSEE = matchMedia('(display-mode: standalone)').matches, SAFARI = IPHONE && !POSEE;

const vide = () => ({ cle: null, nouvelle: null, moi: null, amis: [], recues: [], envoyees: [], groupes: [], sorties: [], attente: {} });
function tireCode() {
  let c = '';
  while (c.length < 12) for (const o of crypto.getRandomValues(new Uint8Array(24))) if (o < 248 && c.length < 12) c += LETTRES[o % 31];
  return c;
}
const lisible = c => c.match(/.{1,4}/g).join('-');
const nu = t => String(t).toUpperCase().replace(/[^0-9A-Z]/g, '');
const phrase = l => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`;
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const moisAn = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }), jourLong = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
const jourCourt = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: '2-digit' });
const majuscule = t => t[0].toUpperCase() + t.slice(1);

export function creeAgenda({ $, el, remplis, ouvre, ferme, ouvreFlyer, ouvrePile, ligne, moment, iso, change }) {
  // ---------- Le carnet, gardé sur l'appareil ----------
  let c = (() => { try { return { ...vide(), ...JSON.parse(localStorage.getItem(RANGE)) }; } catch { return vide(); } })();
  const garde = () => { try { localStorage.setItem(RANGE, JSON.stringify(c)); } catch { /* navigation privée */ } };
  let soirees = [], index = new Map(), noms = new Map(), vu = 0;

  const monId = () => c.moi?.id ?? 0;   // 0 tant qu'on n'a pas de pseudo : l'agenda marche quand même, pour soi
  const nom = id => id === monId() ? 'Toi' : noms.get(id);
  const jour = s => s.debut.slice(0, 10);
  const adresse = s => [s.billetterie, s.site, ...s.sources.map(x => x.url)].find(u => /^https:/.test(u || ''));
  const fiche = s => ({ debut: s.debut, nom: s.nom, lieu: s.lieu, ville: s.ville, lien: adresse(s) });
  // Une soirée retirée de la carte reste dans l'agenda avec ce qu'on savait d'elle.
  const partie = x => ({ id: x.id, nom: x.nom, debut: x.debut, lieu: x.lieu, ville: x.ville, styles: ['autre'], sources: x.lien ? [{ nom: 'sa page', url: x.lien }] : [], partie: true });

  // index : identifiant de soirée → la soirée et les gens qui y vont
  function resous() {
    noms = new Map([...c.groupes.flatMap(g => g.membres), ...c.amis].map(p => [p.id, p.nom]));
    const parId = new Map(soirees.map(s => [s.id, s])), parNom = new Map(soirees.map(s => [`${cle(s.nom)}|${jour(s)}`, s]));
    index = new Map();
    for (const x of c.sorties) {
      if (x.qui !== monId() && !noms.has(x.qui)) continue;
      const s = parId.get(x.id) || parNom.get(`${cle(x.nom)}|${jour(x)}`) || partie(x);
      if (!index.has(s.id)) index.set(s.id, { s, gens: new Map() });
      index.get(s.id).gens.set(x.qui, x);
    }
  }
  const range = ids => [...ids].sort((a, b) => (b === monId()) - (a === monId()) || nom(a).localeCompare(nom(b)));
  const gens = id => range(index.get(id)?.gens.keys() || []);

  function bascule(s) {
    const deja = index.get(s.id)?.gens.get(monId());
    if (deja) { c.sorties = c.sorties.filter(x => x !== deja); c.attente[deja.id] = null; }
    else { c.attente[s.id] = fiche(s); c.sorties.push({ qui: monId(), id: s.id, ...c.attente[s.id] }); }
    rend(); pousse();
  }

  // ---------- Le serveur ----------
  async function demande(action, plus = {}) {
    let r, d;
    try {
      r = await fetch(SERVEUR, { method: 'POST', body: JSON.stringify({ action, cle: c.cle, ...plus }), signal: AbortSignal.timeout?.(15000) });
      d = await r.json();
    } catch { throw Object.assign(new Error('Pas de connexion. Réessaie quand ça capte.'), { code: 0 }); }
    if (!r.ok) throw Object.assign(new Error(d.erreur || 'Le serveur a un souci. Réessaie dans un moment.'), { code: r.status });
    return d;
  }
  async function avecPseudo(action, plus) {
    try { return await demande(action, plus); } catch (e) {
      if (e.code !== 401) throw e;
      if (c.nouvelle) { [c.cle, c.nouvelle] = [c.nouvelle, null]; garde(); return avecPseudo(action, plus); }   // le changement de code était passé, sa réponse s'était perdue
      c = { ...vide(), sorties: c.sorties.filter(x => x.qui === monId()).map(x => ({ ...x, qui: 0 })) };
      rend();
      throw new Error('Ton code perso a été changé sur un autre appareil. Entre le nouveau pour retrouver ton pseudo.');
    }
  }
  // Une demande à la fois, dans l'ordre où elles ont été faites.
  let file = Promise.resolve();
  const enFile = f => { const p = file.then(f); file = p.catch(() => {}); return p; };
  const fait = (action, plus) => enFile(async () => recoit(await avecPseudo(action, plus)));

  function recoit({ moi, amis, recues, envoyees, groupes, sorties }) {
    Object.assign(c, { moi, amis, recues, envoyees, groupes, sorties });
    for (const [id, infos] of Object.entries(c.attente)) {   // ce qui n'est pas encore parti reste affiché
      c.sorties = c.sorties.filter(x => x.qui !== moi.id || x.id !== id);
      if (infos) c.sorties.push({ qui: moi.id, id, ...infos });
    }
    vu = Date.now();
    rend();
  }
  // Envoie les « j'y vais » en attente, puis reprend l'état du serveur. Sans réseau, ils restent en attente jusqu'au prochain passage.
  const pousse = () => enFile(async () => {
    if (!c.cle) { c.attente = {}; return garde(); }
    const envoi = Object.entries(c.attente), plus = envoi.filter(([, i]) => i).map(([id, i]) => ({ id, ...i }));
    let d = null;
    try {
      if (plus.length) d = await avecPseudo('aller', { soirees: plus });
      for (const [id, i] of envoi) if (!i) d = await avecPseudo('oublier', { id });
    } catch (e) { if (e.code !== 400) throw e; }   // refusé pour de bon (soirée déjà passée) : on n'insiste pas
    for (const [id, i] of envoi) if (c.attente[id] === i) delete c.attente[id];
    recoit(d || await avecPseudo('etat'));
  }).catch(() => {});
  const synchro = (age = 6e4) => { if (c.cle && Date.now() - vu > age) { vu = Date.now(); pousse(); } };

  // ---------- Pseudo ----------
  const recentes = () => c.sorties.filter(x => x.qui === monId() && Date.parse(jour(x)) > Date.now() - 3 * JOUR).map(({ qui, ...x }) => x);
  const inscris = pseudo => enFile(async () => {
    c.nouvelle ||= tireCode(); garde();   // gardé avant l'envoi : si la réponse se perd, on réessaie avec le même code
    const d = await demande('inscrire', { nom: pseudo, cle: c.nouvelle, soirees: recentes() });
    [c.cle, c.nouvelle, c.attente] = [c.nouvelle, null, {}];
    navigator.storage?.persist?.().catch(() => {});
    recoit(d);
  });
  const reprends = code => enFile(async () => {
    const d = await demande('etat', { cle: code }), miennes = recentes();
    c = { ...vide(), cle: nu(code), attente: Object.fromEntries(miennes.map(({ id, ...i }) => [id, i])) };
    recoit(d); if (miennes.length) pousse();
  });
  const changeCode = () => enFile(async () => {
    c.nouvelle = tireCode(); garde();
    recoit(await avecPseudo('changer', { nouvelle: c.nouvelle }));
    if (c.nouvelle) [c.cle, c.nouvelle] = [c.nouvelle, null];
    garde();
  });
  const efface = () => enFile(async () => { await avecPseudo('supprimer'); c = { ...vide(), sorties: recentes().map(x => ({ qui: 0, ...x })) }; rend(); });

  // ---------- Étiquettes : blanche pour moi, noire pour les autres ----------
  const etiquettes = id => { const g = gens(id); return g.length ? el('p', { class: 'gens' }, g.slice(0, 7).map(i => el('span', { class: i === monId() ? 'moi' : null }, nom(i))), g.length > 7 && el('span', {}, `+${g.length - 7}`)) : null; };
  function initiales(ids) {
    const debut = new Map();
    for (const [id, n] of noms) if (id !== monId()) debut.set(n[0].toUpperCase(), (debut.get(n[0].toUpperCase()) || 0) + 1);
    const l = ids.map(i => i === monId() ? el('i', { class: 'moi' }, '✓') : el('i', {}, debut.get(noms.get(i)[0].toUpperCase()) > 1 ? majuscule(noms.get(i).slice(0, 2)) : noms.get(i)[0].toUpperCase()));
    return l.length > 4 ? [...l.slice(0, 3), el('i', {}, `+${l.length - 3}`)] : l;
  }

  // ---------- Sur le flyer ----------
  let bloc = null, duFlyer = null;
  function pourFlyer(s) { duFlyer = s; bloc = el('div', { class: 'jyvais' }); rendBloc(); return bloc; }
  function rendBloc() {
    if (!bloc) return;
    const tous = gens(duFlyer.id), autres = tous.filter(i => i !== monId()).map(nom), moi = tous.includes(monId());
    remplis(bloc,
      tous.length > 0 && el('p', { role: 'status' }, moi ? `Tu y vas${autres.length ? ` avec ${phrase(autres)}` : ''}.` : `${phrase(autres)} ${autres.length > 1 ? 'y vont' : 'y va'}.`),
      el('button', { class: moi ? 'dedans' : null, onclick: () => bascule(duFlyer) }, moi ? 'Je n’y vais plus' : autres.length ? 'J’y vais aussi' : 'J’y vais'),
      moi && !c.cle && el('p', {}, 'Tes potes ne le voient pas encore. ', el('button', { class: 'lien', onclick: () => ouvreAmis() }, 'Choisis un pseudo')));
  }

  // ---------- L'onglet Agenda ----------
  let mois = new Date(new Date().getFullYear(), new Date().getMonth(), 1), cercle = 'tous', place = false;
  function dansCercle() {
    if (cercle === 'tous') return null;
    if (cercle === 'moi') return new Set([monId()]);
    const id = +cercle.slice(1);
    return new Set(cercle[0] === 'g' ? c.groupes.find(g => g.id === id)?.membres.map(p => p.id) : [id]);
  }
  // Une nuit se colle sur son soir ; un festival sur chacun de ses jours.
  function joursDe(s) {
    const d = moment(s.debut), l = [iso(d)], f = s.fin && +moment(s.fin) + (s.fin.length === 10 ? JOUR : 0);
    if (f - d > 30 * 36e5) for (let i = 1; i < 12; i++) { const j = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i); if (+j + 9 * 36e5 >= f) break; l.push(iso(j)); }
    return l;
  }
  const versMois = (a, m) => { mois = new Date(a, m, 1); rendAgenda(); };

  function rendAgenda() {
    const choix = [['tous', 'Tout le monde'], ['moi', 'Moi'], ...c.groupes.map(g => [`g${g.id}`, g.nom]), ...c.amis.map(p => [`p${p.id}`, p.nom])];
    if (!choix.some(([k]) => k === cercle)) cercle = 'tous';
    $('#cercles').hidden = choix.length < 3;
    $('#cercles').replaceChildren(...choix.map(([k, t]) => el('button', { 'aria-pressed': String(k === cercle), onclick: () => { cercle = k; rendAgenda(); } }, t)));
    $('#ouvreAmis').hidden = !c.cle;
    remplis($('#ouvreAmis'), 'Amis et groupes', c.recues.length > 0 && el('span', {}, String(c.recues.length)));
    remplis($('#sansPseudo'), !c.cle && [el('p', {}, 'Choisis un pseudo, ajoute tes potes, et vous voyez qui va à quelle soirée. Personne d’autre ne le voit.'), el('button', { class: 'plein', onclick: () => ouvreAmis() }, 'Choisir un pseudo')]);
    $('#sansPseudo').hidden = !!c.cle;

    const qui = dansCercle();
    const entrees = [...index.values()].map(({ s, gens: g }) => ({ s, qui: range([...g.keys()].filter(i => !qui || qui.has(i))) })).filter(e => e.qui.length).sort((a, b) => a.s.debut.localeCompare(b.s.debut));
    if (!place) {   // en arrivant : le mois en cours, ou celui de la prochaine sortie s'il n'y a rien
      place = true;
      const [a, m] = (entrees.find(e => e.s.debut.slice(0, 7) >= iso(new Date()).slice(0, 7))?.s.debut || iso(new Date())).split('-').map(Number);
      mois = new Date(a, m - 1, 1);
    }
    const an = mois.getFullYear(), m = mois.getMonth(), ici = iso(mois).slice(0, 7), auj = iso(new Date());
    $('#moisNom').textContent = majuscule(moisAn.format(mois));
    $('#moisAvant').disabled = ici <= auj.slice(0, 7);

    const parJour = new Map();
    for (const e of entrees) for (const j of joursDe(e.s)) parJour.set(j, [...(parJour.get(j) || []), e]);
    const rang = d => (d.getDay() + 6) % 7, n = new Date(an, m + 1, 0).getDate(), auJour = new Date();
    const depuis = ici === auj.slice(0, 7) ? Math.max(1, auJour.getDate() - rang(auJour)) : 1;   // mois en cours : les semaines finies ne prennent pas de place
    $('#mur').replaceChildren(...Array.from({ length: n - depuis + 1 }, (_, i) => {
      const d = new Date(an, m, depuis + i), j = iso(d), l = parJour.get(j), chiffre = el('b', {}, String(d.getDate()));
      const attrs = { class: j < auj ? 'passe' : j === auj ? 'auj' : null, style: i ? null : `grid-column-start:${rang(d) + 1}` };
      if (!l) return el('li', attrs, chiffre);
      const tons = [...new Set(l.map(e => FAMILLES[familleDe(e.s.styles)].couleur))], part = 100 / tons.length, ids = range(new Set(l.flatMap(e => e.qui)));
      return el('li', attrs, el('button', {
        papier: tons.length === 1 ? tons[0] : `linear-gradient(100deg,${tons.map((t, k) => `${t} ${k * part}% ${(k + 1) * part}%`).join(',')})`,
        'aria-label': `${jourLong.format(d)} : ${l.map(e => `${e.s.nom}, ${phrase(e.qui.map(nom))}`).join(' ; ')}`,
        onclick: () => l.length === 1 ? ouvreFlyer(l[0].s) : ouvrePile(majuscule(jourLong.format(d)), l.map(e => e.s)),
      }, chiffre, el('span', {}, initiales(ids))));
    }));

    // Sous le mur : tout ce qui vient à partir de ce mois-là, avec un titre à chaque changement de mois.
    const suite = entrees.filter(e => e.s.debut.slice(0, 7) >= ici);
    let titre = ici;
    remplis($('#sorties'),
      suite.flatMap(({ s }) => {
        const change = s.debut.slice(0, 7) !== titre;
        titre = s.debut.slice(0, 7);
        return [change && el('li', { class: 'titreMois' }, el('h3', {}, majuscule(moisAn.format(moment(s.debut))))), ligne(s)];
      }),
      !suite.length && el('li', { class: 'vide' }, el('p', {}, !entrees.length && cercle === 'tous' ? 'Rien de prévu. Ouvre une soirée et touche « J’y vais » : elle se colle ici.' : 'Rien de prévu à partir de ce mois.')));
  }

  // ---------- Amis et groupes ----------
  let premier = false;   // le pseudo est proposé tout seul, à la première ouverture
  let invite = null, neuf = false, mot = null, reglages = false, montre = null;   // invite : { code, type, nom, membres } ; montre : quel panneau est affiché
  let registre = { ouvert: false, le: 0, liste: null, mot: null };   // pour le modérateur, jamais gardé sur l'appareil
  const lienInvite = code => `${location.href.split('#')[0]}#i=${code}`;
  async function envoie(b, titre, texte, url) {
    try { if (navigator.share) await navigator.share({ title: titre, text: texte, url }); else { await navigator.clipboard.writeText(`${texte} ${url}`); b.textContent = 'Lien copié'; } } catch { /* partage annulé */ }
  }
  // Pendant l'aller-retour, le bouton est éteint. Le résultat s'écrit en haut du panneau ; après un refus, ce qui était tapé reste.
  async function agis(b, promesse, reussi) {
    b.disabled = true;
    try { await promesse(); mot = typeof reussi === 'function' ? reussi() : reussi || null; rendAmis(); }
    catch (e) { mot = e.message; if (montre !== !!c.cle) rendAmis(); else $('#amisMot').textContent = mot; }
    b.disabled = false;
    if (mot) $('#amis').scrollTop = 0;
  }
  const sur = (question, suite) => e => {   // un geste qui retire quelque chose se confirme en touchant deux fois
    const b = e.currentTarget, avant = b.textContent;
    if (b.dataset.sur) return suite(b);
    b.dataset.sur = '1'; b.textContent = question;
    setTimeout(() => { if (b.isConnected && !b.disabled) { delete b.dataset.sur; b.textContent = avant; } }, 4000);
  };
  const formulaire = (attrs, bouton, suite) => el('form', { class: 'ligneForm', onsubmit: e => { e.preventDefault(); const i = e.target.querySelector('input'); if (i.value.trim()) suite(i.value, e.target.querySelector('button')); else i.focus(); } },
    el('input', { autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', ...attrs }), el('button', { class: 'plein' }, bouton));
  const personne = (p, ...boutons) => el('li', {}, el('b', {}, p.nom), boutons);

  function rendAmis() {
    if (!$('#amis').open) return;
    montre = !!c.cle;
    $('#amisTitre').textContent = c.cle ? 'Amis et groupes' : 'Choisis un pseudo';
    $('#amisMot').textContent = mot || '';
    remplis($('#amisCorps'), c.cle ? avecCompte() : sansCompte());
  }
  function sansCompte() {
    return [
      premier && el('p', {}, 'Ajoute tes potes, et vous voyez qui va à quelle soirée.'),
      invite && el('p', { class: 'invite' }, invite.type === 'ami' ? `${invite.nom} t’invite : vous verrez chacun à quelles soirées l’autre va.` : `Tu es invité dans « ${invite.nom} » (${pluriel(invite.membres, 'personne')}). Entre membres, vous voyez qui va à quelle soirée.`),
      el('label', { for: 'pseudo' }, 'Ton pseudo'),
      formulaire({ id: 'pseudo', maxlength: '20', placeholder: '2 à 20 signes' }, invite ? 'Rejoindre' : 'C’est parti', (v, b) => agis(b, async () => { await inscris(v); neuf = true; if (invite) { await fait('rejoindre', { code: invite.code }); invite = null; } })),
      el('p', { class: 'note' }, 'Ni e-mail ni mot de passe. Seuls tes amis et les membres de tes groupes voient où tu vas. C’est rangé sur un serveur à Paris, et tu peux tout effacer quand tu veux.'),
      SAFARI && el('p', { class: 'note' }, 'Tu veux la carte sur ton écran d’accueil ? Pose-la d’abord (Partager, puis « Sur l’écran d’accueil ») et choisis ton pseudo là-bas : sur iPhone, il ne suit pas tout seul.'),
      el('label', { for: 'codePerso' }, IPHONE && POSEE ? 'Déjà un pseudo, dans Safari ou sur un autre appareil ?' : 'Déjà un pseudo sur un autre appareil ?'),
      formulaire({ id: 'codePerso', maxlength: '20', placeholder: 'Ton code perso' }, 'Le retrouver', (v, b) => agis(b, () => reprends(v))),
      premier && el('button', { class: 'large plusTard', onclick: ferme }, 'Plus tard'),
    ];
  }
  function codePerso() {
    return el('div', { class: 'code' }, el('p', {}, 'Ton code perso'), el('b', {}, lisible(c.cle)),
      el('p', {}, `Il te rend ton pseudo sur un autre téléphone ou un PC. Garde-le, et ne le donne à personne.${SAFARI ? ' Safari peut oublier ton pseudo si tu n’ouvres pas la carte pendant une semaine : ce code le ramène.' : ''}`),
      el('button', { onclick: async e => { const b = e.currentTarget; try { await navigator.clipboard.writeText(lisible(c.cle)); b.textContent = 'Copié'; } catch { b.textContent = 'Copie-le à la main'; } } }, 'Copier'));
  }
  function avecCompte() {
    const accueil = invite && el('div', { class: 'invite' },
      el('p', {}, invite.type === 'ami' ? `Devenir ami avec ${invite.nom} ? Vous verrez chacun à quelles soirées l’autre va.` : `Rejoindre « ${invite.nom} » (${pluriel(invite.membres, 'personne')}) ? Entre membres, vous voyez qui va à quelle soirée.`),
      el('div', { class: 'choix' },
        el('button', { class: 'oui', onclick: e => { const { code, type, nom: n } = invite; agis(e.currentTarget, async () => { await fait('rejoindre', { code }); invite = null; }, type === 'ami' ? `${n} est dans tes amis.` : `Tu es dans « ${n} ».`); } }, invite.type === 'ami' ? 'Devenir ami' : 'Rejoindre'),
        el('button', { onclick: () => { invite = null; rendAmis(); } }, 'Non merci')));
    const ajoute = (v, b) => {   // un pseudo, un lien d'invitation ou son code
      const lien = v.match(/#i=([0-9A-Za-z]+)/)?.[1], avant = [new Set(c.amis.map(p => p.id)), new Set(c.groupes.map(g => g.id))];
      return agis(b, async () => {
        if (lien) return fait('rejoindre', { code: lien });
        try { await fait('demander', { nom: v }); } catch (e) { if (e.code !== 404 || nu(v).length !== 8) throw e; await fait('rejoindre', { code: v }).catch(() => { throw e; }); }
      }, () => {
        const ami = c.amis.find(p => !avant[0].has(p.id)), g = c.groupes.find(x => !avant[1].has(x.id));
        return ami ? `${ami.nom} est dans tes amis.` : g ? `Tu es dans « ${g.nom} ».` : 'Demande envoyée. Vous verrez vos soirées dès qu’elle est acceptée.';
      });
    };
    return [
      neuf && el('p', { class: 'fait' }, `C’est bon, ${c.moi.nom}.`), neuf && codePerso(),
      accueil,
      c.recues.length > 0 && el('section', {}, el('h3', {}, 'On te demande en ami'), el('ul', { class: 'gensListe' }, c.recues.map(p => personne(p,
        el('button', { class: 'oui', onclick: e => agis(e.currentTarget, () => fait('accepter', { id: p.id }), `${p.nom} est dans tes amis.`) }, 'Accepter'),
        el('button', { onclick: e => agis(e.currentTarget, () => fait('retirer', { id: p.id })) }, 'Refuser'))))),
      el('section', {}, el('h3', {}, 'Amis'),
        el('ul', { class: 'gensListe' }, c.amis.map(p => personne(p, el('button', { onclick: sur('Sûr ?', b => agis(b, () => fait('retirer', { id: p.id }), `${p.nom} ne voit plus où tu vas.`)) }, 'Retirer'))),
          c.envoyees.map(p => personne({ nom: `${p.nom}, en attente` }, el('button', { onclick: e => agis(e.currentTarget, () => fait('retirer', { id: p.id })) }, 'Annuler')))),
        el('label', { for: 'ajout' }, 'Ajouter quelqu’un'),
        formulaire({ id: 'ajout', placeholder: 'Son pseudo' }, 'Ajouter', ajoute),
        el('button', { class: 'large', onclick: e => envoie(e.currentTarget, 'Carte techno', `${c.moi.nom} t’ajoute sur Carte techno : vous verrez qui va à quelle soirée.`, lienInvite(c.moi.invitation)) }, 'Envoyer mon lien d’invitation')),
      el('section', {}, el('h3', {}, 'Groupes'), c.groupes.map(groupe),
        el('label', { for: 'nouveauGroupe' }, 'Nouveau groupe'),
        formulaire({ id: 'nouveauGroupe', maxlength: '30', autocapitalize: 'sentences', placeholder: 'Les potes, Nibirii 2027…' }, 'Créer', (v, b) => agis(b, () => fait('groupe', { nom: v }), 'Groupe créé. Envoie le lien aux autres.'))),
      el('details', { open: reglages, ontoggle: e => { reglages = e.currentTarget.open; } }, el('summary', {}, `Mon pseudo : ${c.moi.nom}`),
        !neuf && codePerso(),
        el('label', { for: 'autrePseudo' }, 'Changer de pseudo'),
        formulaire({ id: 'autrePseudo', maxlength: '20', placeholder: c.moi.nom }, 'Changer', (v, b) => agis(b, () => fait('renommer', { nom: v }), 'Pseudo changé.')),
        el('div', { class: 'choix' },
          el('button', { onclick: sur('Sûr ? Tes autres appareils seront déconnectés', b => agis(b, changeCode, 'Nouveau code perso. L’ancien ne marche plus.')) }, 'Changer de code perso'),
          el('button', { onclick: sur('Sûr ? L’ancien lien ne marchera plus', b => agis(b, () => fait('renouveler'), 'Nouveau lien d’invitation.')) }, 'Changer mon lien d’invitation'),
          el('button', { onclick: sur('Sûr ? Amis, groupes, tout part', b => agis(b, async () => { await efface(); neuf = reglages = false; }, 'Ton pseudo est effacé du serveur.')) }, 'Effacer mon pseudo'))),
      c.moi.moderateur && lesPseudos(),
    ];
  }
  // Le registre des pseudos. Le serveur ne le donne qu'au modérateur, et n'y met ni les amis, ni les groupes, ni les soirées des gens.
  function lesPseudos() {
    const l = registre.liste, court = j => jourCourt.format(moment(j));
    return el('details', { open: registre.ouvert, ontoggle: e => { registre.ouvert = e.currentTarget.open; if (registre.ouvert && Date.now() - registre.le > 5000) chargeRegistre(); } },
      el('summary', {}, `Registre des pseudos${l ? ` (${l.length})` : ''}`),
      registre.mot ? el('p', { class: 'note' }, registre.mot) : !l ? el('p', { class: 'note' }, 'Chargement…') : [
        el('table', { class: 'registre' }, el('thead', {}, el('tr', {}, ['Pseudo', 'Inscrit', 'Vu'].map(t => el('th', { scope: 'col' }, t)))),
          el('tbody', {}, l.map(p => el('tr', {}, el('td', {}, p.nom), el('td', {}, court(p.cree)), el('td', {}, court(p.vu)))))),
        el('p', { class: 'note' }, 'Seul le modérateur voit cette liste. Elle ne dit pas où vont les gens.')]);
  }
  async function chargeRegistre() {
    registre.le = Date.now();
    try { Object.assign(registre, { liste: (await enFile(() => avecPseudo('registre'))).registre, mot: null }); } catch (e) { registre.mot = e.message; }
    if (!$('#amis input:focus')) rendAmis();
  }
  function groupe(g) {
    return el('div', { class: 'groupe' }, el('h4', {}, g.nom),
      g.chef && g.membres.length > 1
        ? el('ul', { class: 'gensListe' }, g.membres.filter(p => p.id !== monId()).map(p => personne(p, el('button', { onclick: sur('Sûr ?', b => agis(b, () => fait('exclure', { groupe: g.id, id: p.id }), `${p.nom} n’est plus dans « ${g.nom} ». Le lien du groupe a changé.`)) }, 'Enlever'))))
        : el('p', {}, g.membres.length > 1 ? phrase(range(g.membres.map(p => p.id)).map(nom)) : 'Toi tout seul pour l’instant.'),
      el('div', { class: 'choix' },
        el('button', { class: 'oui', onclick: e => envoie(e.currentTarget, g.nom, `Rejoins « ${g.nom} » sur Carte techno : on voit qui va à quelle soirée.`, lienInvite(g.invitation)) }, 'Inviter'),
        el('button', { onclick: sur('Sûr ?', b => agis(b, () => fait('quitter', { groupe: g.id }), `Tu as quitté « ${g.nom} ».`)) }, 'Quitter')));
  }
  function ouvreAmis(m = null) { mot = m; ouvre('amis'); rendAmis(); synchro(5000); }
  $('#amis').addEventListener('close', () => {
    if (premier) try { localStorage.setItem(PROPOSE, '1'); } catch { /* navigation privée */ }
    premier = neuf = false; invite = null;
  });
  // Tant qu'on n'a pas répondu, puis plus jamais sur cet appareil. « Plus tard » : le bouton reste dans l'onglet Agenda.
  function propose() {
    let deja = true;
    try { deja = localStorage.getItem(PROPOSE); } catch { /* navigation privée : rien ne serait gardé, on ne propose pas */ }
    if (deja || c.cle || document.hidden || document.querySelector('dialog[open]')) return;
    premier = true; ouvreAmis();
  }

  // Le lien d'invitation : …/carte-techno/#i=CODE. Le code après le # ne part jamais au serveur du site.
  async function lisInvitation() {
    const code = location.hash.match(/^#i=([0-9A-Za-z]{8})$/)?.[1];
    if (!code) return;
    let m = null;
    try { invite = { code, ...(await demande('apercu', { code })).apercu }; } catch (e) { m = e.message; if (!e.code) return ouvreAmis(m); }   // sans réseau, le lien reste : il suffit de recharger
    history.replaceState(history.state, '', location.href.split('#')[0]);
    ouvreAmis(m);
  }
  addEventListener('hashchange', lisInvitation);

  // ---------- Tout redessiner ----------
  function rend() {
    garde(); resous(); rendAgenda(); rendBloc();
    $('#pastille').hidden = !c.recues.length; $('#pastille').textContent = c.recues.length || '';
    if ($('#amis').open && !$('#amis input:focus')) rendAmis();
    change();
  }
  $('#ouvreAmis').onclick = () => ouvreAmis();
  $('#moisAvant').onclick = () => versMois(mois.getFullYear(), mois.getMonth() - 1);
  $('#moisApres').onclick = () => versMois(mois.getFullYear(), mois.getMonth() + 1);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) synchro(); });
  addEventListener('online', () => synchro(0));

  return {
    etiquettes, pourFlyer, gens: id => gens(id).length,
    entre: () => { place = false; rendAgenda(); synchro(2e4); },
    // Les soirées de la carte viennent d'arriver. Si une des miennes a bougé (report, autre identifiant), je préviens le serveur.
    charge(l) {
      soirees = l; resous();
      for (const { s, gens: g } of index.values()) {
        const x = g.get(monId());
        if (!x || s.partie || (x.id === s.id && x.debut === s.debut)) continue;
        if (x.id !== s.id) c.attente[x.id] = null;
        c.attente[s.id] = fiche(s);
        c.sorties = [...c.sorties.filter(y => y !== x), { qui: monId(), id: s.id, ...fiche(s) }];
      }
      garde(); resous(); rendAgenda(); synchro();
    },
    async demarre() {
      await lisInvitation();
      if (document.hidden) await new Promise(r => document.addEventListener('visibilitychange', r, { once: true }));   // lien ouvert dans un onglet en fond
      propose();
    },
  };
}

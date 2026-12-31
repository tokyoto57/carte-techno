import { STYLES, FAMILLES, INFOS, cle, familleDe } from './lib/styles.js';
import { creeAgenda } from './lib/agenda.js';
import { indexe, cherche, dates, morceaux, nomArtiste } from './lib/recherche.js';

const $ = s => document.querySelector(s);
const large = matchMedia('(min-width:900px)');

// Petit constructeur d'éléments : les textes venus des sources restent du texte, jamais du HTML.
function el(balise, attrs = {}, ...enfants) {
  const n = document.createElement(balise);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'papier') n.style.setProperty('--papier', v);
    else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...enfants.flat().filter(x => x != null && x !== false));
  return n;
}
const remplis = (n, ...enfants) => n.replaceChildren(...enfants.flat().filter(x => x != null && x !== false));
const lien = (texte, href, attrs = {}) => el('a', { href, target: '_blank', rel: 'noopener', ...attrs }, texte);

// ---------- Réglages gardés sur l'appareil ----------
const PORTEE = 200;   // bout de la barre de distance, en km
const DEFAUT = { centre: null, rayon: 100, entier: false, pays: [], genre: '', periode: 'tout', du: '', au: '', styles: [], tri: 'date', vue: 'carte' };
const repris = (() => { try { return JSON.parse(localStorage.getItem('carte-techno')) || {}; } catch { return {}; } })();
if (repris.rayon === 0 && !('entier' in repris)) Object.assign(repris, { rayon: 100, entier: true });   // avant la barre, 0 voulait dire « tout un pays »
const etat = { ...DEFAUT, ...repris };
const garde = () => { try { localStorage.setItem('carte-techno', JSON.stringify(etat)); } catch { /* navigation privée */ } };

let soirees = [], boites = [], suivi = null, comptes = [], villes = [], affichees = [];

// ---------- Pays ----------
// [nom, « en France », cadre de la carte] ; une soirée sans pays est en France.
const PAYS = {
  FR: ['France', 'en France', [[-5.2, 41.3], [9.6, 51.1]]], LU: ['Luxembourg', 'au Luxembourg', [[5.65, 49.42], [6.6, 50.2]]],
  BE: ['Belgique', 'en Belgique', [[2.5, 49.47], [6.45, 51.53]]], DE: ['Allemagne', 'en Allemagne', [[5.8, 47.2], [15.1, 55.1]]],
  NL: ['Pays-Bas', 'aux Pays-Bas', [[3.3, 50.7], [7.3, 53.6]]], CH: ['Suisse', 'en Suisse', [[5.9, 45.8], [10.55, 47.85]]],
};
const PARTOUT = [[-5.2, 41.3], [15.1, 55.1]];
etat.pays = Object.keys(PAYS).filter(p => [etat.pays].flat().includes(p));   // autant de pays qu'on veut, aucun = partout ; avant, un seul à la fois (« FR »)
const autour = () => !!etat.centre && !etat.entier;   // sinon : des pays entiers, ou partout

// ---------- Dates ----------
const JOUR = 864e5;
const sansHeure = s => s.length === 10;
const moment = s => new Date(sansHeure(s) ? s + 'T00:00' : s);
const debutDe = s => moment(s.debut);
// Fin inconnue : on considère la soirée passée 10 h après le début. Sert au tri, jamais affiché.
const finDe = s => s.fin ? new Date(+moment(s.fin) + (sansHeure(s.fin) ? JOUR + 6 * 36e5 : 0)) : new Date(+debutDe(s) + (sansHeure(s.debut) ? JOUR + 8 * 36e5 : 10 * 36e5));
const fmt = o => new Intl.DateTimeFormat('fr-FR', o).format.bind(new Intl.DateTimeFormat('fr-FR', o));
const jourCourt = fmt({ weekday: 'short' }), moisCourt = fmt({ month: 'short' }), dateHeure = fmt({ day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
const jourMois = fmt({ day: 'numeric', month: 'short' }), dateLongue = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const heure = s => s.slice(11).replace(':', ' h ').replace(' h 00', ' h').replace(/^0(\d)/, '$1');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function weekend() {
  const v = new Date(), j = v.getDay();
  const ecart = j === 0 ? (v.getHours() >= 20 ? 5 : -2) : j === 6 ? -1 : 5 - j;   // dimanche soir : on passe au suivant
  v.setDate(v.getDate() + ecart); v.setHours(17, 0, 0, 0);
  const l = new Date(v); l.setDate(l.getDate() + 3); l.setHours(5);
  return [v, l];
}
// Le volet « Quand ». « Choisir les dates » ouvre la même fenêtre que le bouton « Dates ».
const QUAND = [['tout', 'Toutes les dates'], ['soir', 'Ce soir'], ['weekend', 'Ce week-end'], ['7', '7 jours'], ['30', '30 jours'], ['2m', '2 mois'], ['3m', '3 mois'], ['6m', '6 mois'], ['dates', 'Choisir les dates…']];
function bornes() {
  const n = new Date(), dansMois = m => new Date(n.getFullYear(), n.getMonth() + m, n.getDate(), n.getHours());
  if (etat.periode === 'soir') return [n, new Date(n.getFullYear(), n.getMonth(), n.getDate() + (n.getHours() >= 6), 6)];   // jusqu'à 6 h du matin
  if (etat.periode === 'weekend') return weekend();
  if (/^\d+$/.test(etat.periode)) return [n, new Date(+n + etat.periode * JOUR)];
  if (/^\dm$/.test(etat.periode)) return [n, dansMois(parseInt(etat.periode))];
  if (etat.periode === 'dates') return [etat.du ? moment(etat.du) : n, etat.au ? new Date(+moment(etat.au) + JOUR + 6 * 36e5) : new Date(+n + 4000 * JOUR)];
  return [n, new Date(+n + 4000 * JOUR)];
}

// ---------- Distances ----------
function km(a, b) {
  const r = Math.PI / 180, x = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
const distance = s => etat.centre && s.lat != null ? km(etat.centre, s) : null;

// ---------- Filtres ----------
const passe = {
  temps: (s, [d, f]) => finDe(s) > d && debutDe(s) < f && finDe(s) > new Date(),
  lieu: s => autour() ? s.lat != null && distance(s) <= etat.rayon : !etat.pays.length || etat.pays.includes(s.pays || 'FR'),
  genre: s => !etat.genre || (etat.genre === 'festival') === !!s.festival,
  style: s => !etat.styles.length || s.styles.some(x => etat.styles.includes(x)),
};
const enBoites = () => etat.genre === 'boite';
function filtre() {
  const b = bornes();
  if (enBoites()) {   // les boîtes : lieu et style comptent, les dates servent à compter les soirées de chacune
    const l = boites.filter(x => passe.lieu(x) && passe.style(x)), n = new Map(l.map(x => [x, datesBoite(x, b).length]));
    return l.sort((x, y) => etat.centre ? (distance(x) ?? 1e9) - (distance(y) ?? 1e9) : n.get(y) - n.get(x) || x.nom.localeCompare(y.nom));
  }
  const l = soirees.filter(s => passe.temps(s, b) && passe.lieu(s) && passe.genre(s) && passe.style(s));
  if (etat.tri === 'distance' && etat.centre) l.sort((a, b) => fermee(a) - fermee(b) || (distance(a) ?? 1e9) - (distance(b) ?? 1e9) || debutDe(a) - debutDe(b));
  return l;   // sinon l'ordre de parJour, posé au chargement
}

// ---------- Boîtes ----------
// Annuaire des boîtes techno (data/boites.json) : chacune connaît ses soirées à venir.
const datesBoite = (x, b = bornes()) => x.soirees.filter(s => passe.temps(s, b));
const villeBoite = x => (x.ville && x.ville !== x.nom ? x.ville : '') + aLetranger(x);
function ligneBoite(x) {
  const n = datesBoite(x).length;
  return el('li', {}, el('button', { class: 'soiree', onclick: () => ouvreBoite(x) },
    el('span', { class: `ticket boite${n ? '' : ' sans'}`, papier: couleur(x) }, el('b', {}, String(n)), n > 1 ? 'dates' : 'date'),
    el('span', {}, el('h3', {}, x.nom), el('p', {}, [villeBoite(x), loin(x)].filter(Boolean).join(' – ')), el('p', { class: 'quoi' }, nomsStyles(x).slice(0, 4).join(', ')))));
}
function ouvreBoite(x) {
  const l = [...x.soirees].sort((a, b) => debutDe(a) - debutDe(b)), trajet = x.adresse || (x.precision === 'exact' ? `${x.lat},${x.lon}` : `${x.nom}, ${x.ville}`);
  ouvrePile(villeBoite(x) ? `${x.nom}, ${villeBoite(x)}` : x.nom, l, [
    el('p', {}, `${x.genre === 'club' ? 'Boîte techno / électro' : 'Soirées techno régulières'} : ${nomsStyles(x).join(', ')}.`),
    (x.adresse || loin(x)) && el('p', {}, [x.adresse, loin(x) && (loin(x) === 'à côté' ? 'à côté' : `${loin(x)} de ${repere()}`)].filter(Boolean).join(', ')),
    el('div', { class: 'actions' }, (x.programme || x.site) && lien(x.programme ? 'Programme' : 'Site', x.programme || x.site), x.insta && lien('Instagram', `https://www.instagram.com/${x.insta}/`),
      lien('Itinéraire', `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(trajet)}`)),
    !l.length && el('p', {}, 'Aucune date trouvée pour l’instant. Son programme dira s’il y a du neuf.')]);
}

// ---------- Morceaux d'affichage ----------
const couleur = s => FAMILLES[familleDe(s.styles)].couleur;
const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
const nomsStyles = s => s.styles.filter(x => x !== 'autre').sort((a, b) => (INFOS[b].famille === familleDe(s.styles)) - (INFOS[a].famille === familleDe(s.styles))).map(x => INFOS[x].nom).concat(s.autres?.length ? s.autres.map(x => x[0].toUpperCase() + x.slice(1)) : s.styles.length === 1 && s.styles[0] === 'autre' ? ['Style non précisé'] : []);
const aLetranger = s => s.pays && s.ville !== PAYS[s.pays][0] ? ` (${PAYS[s.pays][0]})` : '';
const endroit = s => ([s.lieu, s.ville && s.ville !== s.lieu ? s.ville : null].filter(Boolean).join(', ') || 'Lieu non précisé') + aLetranger(s);
// Un festival du 15 au 16 mai sans heure de fin dure bien deux jours ; une soirée qui finit « le lendemain » n'est qu'une nuit.
const plusieursJours = s => !!s.fin && (moment(s.fin) - debutDe(s) > 30 * 36e5 || !!s.festival && s.fin.length === 10 && s.fin > s.debut.slice(0, 10));
const loin = s => { const d = distance(s); return d == null ? null : d < 1 ? 'à côté' : `${Math.round(d)}\u00a0km`; };
const repere = () => etat.centre.nom === 'Ma position' ? 'toi' : etat.centre.nom;   // « à 12 km de Metz »
const STATUTS = { annule: 'Annulée', reporte: 'Reportée', complet: 'Complet' };
const fermee = s => s.statut === 'complet' || s.statut === 'annule';
const enCours = s => plusieursJours(s) && iso(debutDe(s)) < iso(new Date());   // un festival commencé un autre jour : c'est sa fin qui compte
// Jour par jour. Ce qui a déjà commencé compte pour aujourd'hui, et les soirées complètes ou annulées passent à la fin de leur jour.
const parJour = l => l.map(s => ({ s, d: +debutDe(s) })).map(x => ({ ...x, j: iso(new Date(Math.max(x.d, Date.now()))) })).sort((a, b) => a.j.localeCompare(b.j) || fermee(a.s) - fermee(b.s) || a.d - b.d).map(x => x.s);
// Resident Advisor vend souvent les places lui-même, mais aucun robot n'a le droit d'y aller voir.
const chezRA = s => /^https:\/\/(\w+\.)?ra\.co\/events\/\d/.test(s.site || s.sources[0]?.url || '');
// En deux mots, pour la liste : comment on entre quand il n'y a pas de billets à prendre.
const sansBillet = s => s.billetterie || s.guichet || s.statut ? null : s.acces === 'libre' ? 'Gratuit' : s.acces === 'place' ? !s.prix ? 'Caisse sur place' : /libre|gratuit/i.test(s.prix) ? s.prix.split(',')[0] : `${s.prix} sur place` : chezRA(s) ? 'À voir sur RA' : 'Pas de billetterie';
// Complet : les places en revente se cherchent sur TicketSwap. Sa recherche ne comprend que des mots courts : l'artiste ou l'orga cité dans le titre, sinon le début du titre.
const motRevente = s => [...(s.lineup || []), ...(s.orga || [])].find(n => cle(n).length > 2 && ` ${cle(s.nom)} `.includes(` ${cle(n)} `)) || s.nom.split(/\s[–|x-]\s|[:,(]|\spres\.?\s/i)[0].trim();

function ticket(s) {
  const suite = enCours(s), d = suite ? moment(s.fin) : debutDe(s);
  return el('span', { class: 'ticket', papier: couleur(s) }, suite ? 'jusqu’au' : jourCourt(d), el('b', {}, String(d.getDate())), moisCourt(d));
}
function ligne(s) {
  const styles = nomsStyles(s), an = debutDe(s).getFullYear(), etiquette = STATUTS[s.statut] || sansBillet(s);
  return el('li', {}, el('button', { class: `soiree${fermee(s) ? ' fermee' : ''}${s.statut === 'annule' ? ' annule' : ''}`, onclick: () => ouvreFlyer(s) },
    ticket(s),
    el('span', {},
      el('h3', {}, s.nom),
      el('p', {}, [endroit(s), loin(s), enCours(s) ? `commencé le ${jourMois(debutDe(s))}` : plusieursJours(s) ? `jusqu’au ${jourMois(moment(s.fin))}` : null, debutDe(s) - new Date() > 300 * JOUR ? String(an) : null].filter(Boolean).join(' – ')),
      el('p', { class: 'quoi' }, s.partie ? 'Plus sur la carte, à vérifier' : [etiquette && el('b', {}, etiquette), etiquette && ' – ', styles.slice(0, 3).join(', ') + (styles.length > 3 ? ` +${styles.length - 3}` : '')]),
      agenda.etiquettes(s.id))));
}

// ---------- Rendu principal ----------
// vif : le point de la barre est en train de glisser. On ne dessine que le haut de la liste, pour que ça suive le doigt sur un téléphone.
// surPlace : seules les étiquettes « qui y va » ont changé, la liste ne remonte pas.
function maj({ recadre = false, vif = false, surPlace = false } = {}) {
  if (!vif) garde();
  affichees = filtre();
  const c = etat.centre, np = autour() ? 0 : etat.pays.length;
  const zone = autour() ? etat.rayon ? `à moins de ${etat.rayon} km` : 'à 0 km' : !np ? 'sur la carte' : np > 2 ? `dans ces ${np} pays` : etat.pays.map(p => PAYS[p][1]).join(' et ');
  $('#ouTexte').textContent = autour() ? `${c.nom}, ${etat.rayon} km autour` : np > 3 ? `${np} pays` : (etat.pays.map(p => PAYS[p][0]).join(', ') || 'Partout') + (c && np < 2 ? `, depuis ${c.nom}` : '');
  $('#ouvreOu').classList.toggle('long', np === 2 || np === 3);
  $('#portee').hidden = !autour();
  $('#distance legend').textContent = autour() ? `Jusqu'à ${etat.rayon} km` : "Jusqu'à quelle distance ?";
  for (const p of points) {
    p.value = etat.rayon; p.style.setProperty('--v', etat.rayon / PORTEE);
    p.setAttribute('aria-valuetext', `${etat.rayon} km`);
  }
  for (const b of document.querySelectorAll('[data-genre]')) b.setAttribute('aria-pressed', b.dataset.genre === etat.genre);
  const [v, l] = weekend(), dim = new Date(+l - JOUR);
  const choisies = etat.periode === 'dates';
  const jours = (a, b) => `${a.getMonth() === b.getMonth() ? a.getDate() : jourMois(a)}–${jourMois(b)}`, quand = QUAND.map(([id, nom]) => [id, id === 'weekend' ? `${nom} (${jours(v, dim)})` : nom]);
  if ($('#quand').dataset.choix !== String(quand)) { $('#quand').dataset.choix = quand; remplis($('#quand'), quand.map(([id, nom]) => el('option', { value: id }, nom))); }   // refait seulement s'il change : il est peut-être déplié
  $('#quand').value = etat.periode;
  $('.quand').classList.toggle('actif', etat.periode !== 'tout');
  $('#quandTexte').textContent = choisies ? !etat.au ? `Dès le ${jourMois(moment(etat.du))}` : !etat.du ? `Jusqu’au ${jourMois(moment(etat.au))}` : etat.du === etat.au ? jourMois(moment(etat.du)) : jours(moment(etat.du), moment(etat.au))
    : etat.periode === 'tout' ? 'Quand' : QUAND.find(([id]) => id === etat.periode)?.[1] || 'Quand';
  $('#puceDates').setAttribute('aria-pressed', choisies);
  const n = etat.styles.length;
  $('#ouvreStyles').textContent = !n ? 'Styles' : n === 1 ? INFOS[etat.styles[0]].nom : `${n} styles`;
  $('#ouvreStyles').setAttribute('aria-pressed', !!n);

  const combien = pluriel(affichees.length, { festival: 'festival', boite: 'boîte' }[etat.genre] || 'soirée'), texte = affichees.length ? `${combien} ${zone}` : `Rien ${zone}`;
  $('#okOu').textContent = `Voir ${combien}`;
  $('#titre').textContent = texte;
  $('#compteur').textContent = texte;
  $('#tri').hidden = !c || enBoites();
  $('#tri').textContent = etat.tri === 'distance' ? 'Trier par date' : 'Trier par distance';
  const combienDeLignes = vif ? 20 : surPlace ? Math.max(dessinees, TRANCHE) : TRANCHE;
  $('#soirees').replaceChildren(...affichees.length ? [] : [videListe()]);
  dessinees = 0; allonge(combienDeLignes, !vif);
  if (!surPlace) $('#vueListe').scrollTop = 0;
  if (!vif) { rendInsta(); rendLegende(); }
  poseCarte(recadre, vif);
}

// La liste se dessine à mesure qu'on descend : des milliers de lignes d'un coup, un téléphone met des secondes à les faire.
const TRANCHE = 80, amorce = el('li', { class: 'amorce', 'aria-hidden': 'true' });
let dessinees = 0;
const guetteur = new IntersectionObserver(l => { if (l.at(-1).isIntersecting) allonge(); }, { root: $('#vueListe'), rootMargin: '1500px 0px' });
function allonge(n = TRANCHE, suite = true) {
  const l = affichees.slice(dessinees, dessinees + n);
  guetteur.unobserve(amorce); amorce.remove();
  $('#soirees').append(...l.map(enBoites() ? ligneBoite : ligne));
  dessinees += l.length;
  if (suite && dessinees < affichees.length) { $('#soirees').append(amorce); guetteur.observe(amorce); }
}

// Rien dans la zone : on montre la plus proche plutôt qu'un écran vide.
function videListe() {
  const b = bornes();
  const candidates = enBoites() ? boites.filter(x => passe.style(x) && x.lat != null) : soirees.filter(s => passe.temps(s, b) && passe.genre(s) && passe.style(s) && s.lat != null);
  const proche = etat.centre && candidates.sort((a, b) => distance(a) - distance(b))[0], assez = proche && Math.ceil(distance(proche));
  return el('li', { class: 'vide' },
    el('p', {}, proche ? `La plus proche est à ${Math.round(distance(proche))} km : ${proche.nom}, ${enBoites() ? villeBoite(proche) : endroit(proche)}.` : 'Élargis les dates ou les styles.'),
    proche && el('button', { class: 'plein', onclick: () => { Object.assign(etat, assez > PORTEE ? { entier: true, pays: [] } : { rayon: assez, entier: false, pays: [] }); maj({ recadre: true }); } }, assez > PORTEE ? 'Voir partout' : `Élargir à ${assez} km`));
}

// ---------- Le flyer ----------
const VENDEURS = [[/harderstylemap/, 'via HarderstyleMap'], [/awin1\.com/, 'Fnac Spectacles'], [/seetickets/, 'See Tickets'], [/ticketmatic/, 'Ticketmatic'], [/eventim-light/, 'Eventim'], [/^ra\.co/, 'Resident Advisor']];
const memeLien = (a, b) => a.replace(/\/$/, '') === b.replace(/\/$/, '');
// Un artiste qui a d'autres dates se touche : on voit où il joue ensuite.
const lineup = l => l.flatMap((nom, i) => [i ? ', ' : '', ...morceaux(nom).map(m => {
  const a = index.artistes.get(cle(nomArtiste(m)));
  return a && a.soirees.size > 1 ? el('button', { class: 'lien', onclick: () => ouvreArtiste(a) }, m) : m;
})]);
const domaine = u => { const h = new URL(u).host.replace(/^www\./, ''); return VENDEURS.find(([r]) => r.test(h))?.[1] || h; };
function ouvreFlyer(s) {
  ouvre('flyer', () => rendFlyer(s));
  if (carte && large.matches && s.lat != null) carte.easeTo({ center: [s.lon, s.lat], zoom: Math.max(carte.getZoom(), 9), offset: [250, 0] });   // le flyer couvre la gauche de la carte
}
// Le gros bouton noir ne sert qu'à acheter une place. Sans billetterie, le flyer dit comment on entre, et la page d'origine reste un lien à part.
function entree(s, insta, page) {
  const achat = s.billetterie || s.guichet, proche = debutDe(s) - Date.now() < 40 * 36e5, complet = s.statut === 'complet', bouton = (href, texte, suite, vide) => el('a', { class: `billet${vide ? ' vide-billet' : ''}`, href, target: '_blank', rel: 'noopener' }, texte, el('small', {}, suite));
  const chez = s.guichet && !s.billetterie && s.sources.find(x => x.url === s.guichet), ou = s.billetterie ? domaine(s.billetterie) : /^Oazis/.test(chez?.nom) || chez && !/\/cities\//.test(s.guichet) ? `par la page ${chez.nom} ${s.festival ? 'du festival' : 'de la soirée'}` : achat && `${chez?.nom || domaine(s.guichet)}, cherche-la dans la liste`;
  const annonce = insta && !s.site ? bouton(insta, 'Voir l’annonce', 'Instagram', true) : s.site && !(achat && memeLien(achat, s.site)) ? bouton(s.site, 'Page officielle', domaine(s.site), true) : page && bouton(page.url, 'Voir l’annonce', s.partie ? domaine(page.url) : page.nom, true);
  if (s.statut === 'annule' || s.partie) return [annonce];
  const revente = complet && bouton(`https://www.ticketswap.fr/search?query=${encodeURIComponent(motRevente(s))}`, 'Place en revente', 'à chercher sur ticketswap.fr');
  if (achat) {
    const note = [!complet && proche && (s.enVente ? `Encore en vente d’après sa page, vue le ${dateHeure(new Date(s.enVente))}.` : 'Places restantes : à voir sur la billetterie.'), !complet && (s.enLigne ? 'Rien ne se vend sur place.' : s.caisse && 'Il y a aussi une caisse sur place.')].filter(Boolean).join(' ');
    return [revente, bouton(achat, 'Billetterie', complet ? `${ou}, annoncée complète` : ou, complet), note && el('p', { class: 'astuce' }, note)];
  }
  if (!s.acces && chezRA(s) && !complet) return [bouton(s.site || page.url, 'Resident Advisor', 'billets dessus s’il y en a')];
  const [titre, suite] = s.acces === 'libre' ? ['Entrée gratuite', 'pas de billet à prendre'] : s.acces === 'place' ? ['Caisse sur place', 'pas de prévente trouvée'] : ['Pas de billetterie', 'aucune trouvée : vérifie sur sa page si ça se paie à l’entrée'];
  return [revente, !complet && el('p', { class: 'entree' }, titre, el('small', {}, suite)), annonce];
}
function rendFlyer(s) {
  const d = debutDe(s), f = s.fin && moment(s.fin), plusieurs = plusieursJours(s);
  const horaires = sansHeure(s.debut) ? 'Heure non précisée' : `${heure(s.debut)}${s.fin && !sansHeure(s.fin) && !plusieurs ? ` à ${heure(s.fin)}` : ', fin non précisée'}`;
  const adresse = s.adresse || [s.lieu, s.ville].filter(Boolean).join(', ');
  const trajet = s.partie ? s.ville && `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(adresse)}` : s.lat != null && (s.precision === 'exact' || s.ville) ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(s.adresse || (s.precision === 'exact' ? `${s.lat},${s.lon}` : s.ville))}` : null;
  const insta = s.insta || s.sources.find(x => /instagram\.com/.test(x.url))?.url, page = s.sources[0];
  const verif = s.sources.map(x => +new Date(x.vu)).sort().at(-1);
  const texte = `${s.nom}, ${dateLongue(d)} ${d.getFullYear()}, ${endroit(s)}`;
  const partage = s.billetterie || s.site || page?.url || location.href.split('#')[0];
  const pages = [...s.sources, ...(s.site && !s.sources.some(x => memeLien(x.url, s.site)) ? [{ nom: domaine(s.site), url: s.site }] : [])];

  $('#flyer').style.setProperty('--papier', couleur(s));
  remplis($('#flyer'),
    el('button', { class: 'fermer', 'aria-label': 'Fermer' }, '×'),
    el('p', { class: `jour${/[éû]/.test(moisCourt(d) + (plusieurs ? moisCourt(f) : '')) ? ' accent' : ''}${plusieurs && d.getMonth() !== f.getMonth() ? ' long' : ''}` }, el('small', {}, plusieurs ? `du ${dateLongue(d)} au ${dateLongue(f)} ${f.getFullYear()}` : `${dateLongue(d)} ${d.getFullYear()}`),
      plusieurs ? `${d.getDate()}${d.getMonth() !== f.getMonth() ? ' ' + moisCourt(d).replace('.', '') : ''}–${f.getDate()} ${moisCourt(f).replace('.', '')}` : `${d.getDate()} ${moisCourt(d).replace('.', '')}`),
    el('p', { class: 'heures' }, enCours(s) ? `En cours, jusqu’au ${dateLongue(f)}${sansHeure(s.fin) ? '' : `, ${heure(s.fin)}`}` : plusieurs && !sansHeure(s.debut) ? `Ouverture ${heure(s.debut)}` : horaires),
    s.statut && el('p', { class: 'statut' }, STATUTS[s.statut]),
    el('h2', { id: 'flyerNom' }, s.nom),
    el('p', { class: 'endroit' }, endroit(s), s.dep && s.ville ? ` (${s.dep})` : ''),
    s.adresse && el('p', {}, s.adresse),
    etat.centre && loin(s) && el('p', {}, `${loin(s)}${loin(s) === 'à côté' ? '' : ` de ${repere()}`}${s.precision === 'ville' ? ', position approximative' : ''}`),
    el('dl', {},
      el('div', {}, el('dt', {}, 'Styles'), el('dd', {}, nomsStyles(s).join(', '), s.deduit && el('small', {}, `D’après ${s.deduit}, pas écrit sur la page.`))),
      el('div', {}, el('dt', {}, 'Line-up'), el('dd', {}, s.lineup ? lineup(s.lineup) : 'non précisé')),
      el('div', {}, el('dt', {}, 'Entrée'), el('dd', {}, s.prix || 'non précisé')),
      s.orga && el('div', {}, el('dt', {}, 'Orga'), el('dd', {}, s.orga.join(', ')))),
    entree(s, insta, page),
    agenda.pourFlyer(s),
    el('div', { class: 'actions' },
      trajet ? lien('Itinéraire', trajet) : el('span', {}, 'Lieu à venir'),
      el('button', { onclick: async e => {
        const b = e.currentTarget;
        try { if (navigator.share) await navigator.share({ title: s.nom, text: texte, url: partage }); else { await navigator.clipboard.writeText(`${texte} ${partage}`); b.textContent = 'Copié'; } } catch { /* partage annulé */ }
      } }, 'Partager')),
    s.partie ? el('p', { class: 'origine' }, el('b', {}, 'Cette soirée n’est plus sur la carte : elle a pu être annulée ou déplacée. Contrôle avant de prendre la route.')) : el('p', { class: 'origine' }, pages.length > 1 ? 'Sources : ' : 'Source : ',
      pages.flatMap((x, i) => [i ? ', ' : '', lien(x.nom, x.url)]), el('br'), Date.now() - verif > 7 * JOUR ? el('b', {}, `Pas revérifiée depuis le ${dateHeure(verif)}. Contrôle avant de prendre la route.`) : `Vérifié le ${dateHeure(verif)}`));
}

// ---------- Une liste de soirées : même endroit, même jour, même artiste ----------
function ouvrePile(titre, l, note) {
  ouvre('pile', () => {
    $('#pileTitre').textContent = titre;
    $('#pileNote').hidden = !note;
    remplis($('#pileNote'), note);
    $('#pileListe').replaceChildren(...l.map(x => x.genre ? ligneBoite(x) : ligne(x)));
  });
}

// ---------- Chercher un artiste, une boîte, une soirée ----------
let index = indexe([]);
const nbDates = x => pluriel(x.soirees.size, 'date');
const ouvreArtiste = a => ouvrePile(a.nom, dates(a), ['Ses dates connues dans les 6 pays de la carte. ', lien('Chercher ailleurs', `https://www.google.com/search?q=${encodeURIComponent(`"${a.nom}" tour dates ${new Date().getFullYear() + 1}`)}`)]);
const ouvreSalle = x => x.boite ? ouvreBoite(x.boite) : ouvrePile(x.ville && x.ville !== x.nom ? `${x.nom}, ${x.ville}` : x.nom, dates(x));
function rendCherche() {
  const q = $('#quoi').value, r = cherche(index, q), d = x => etat.centre && x.lat != null ? km(etat.centre, x) : null;
  const rang = (nom, infos, suite) => el('li', {}, el('button', { onclick: suite }, el('b', {}, nom), el('span', {}, infos.filter(Boolean).join(' – '))));
  const salle = x => rang(x.nom, [x.ville !== x.nom && x.ville, d(x) != null && `${Math.round(d(x))} km`, x.soirees.size > 0 && nbDates(x)], () => ouvreSalle(x));
  const bloc = (titre, l) => l.length > 0 && el('section', {}, el('h3', {}, titre), el('ul', { class: 'resultats' }, l));
  if (!r) {   // rien de tapé : les endroits où il se passe quelque chose, du plus proche au plus loin
    const l = index.salles.filter(x => (x.soirees.size > 1 || x.boite) && (!etat.centre || d(x) != null)).sort((a, b) => etat.centre ? d(a) - d(b) : b.soirees.size - a.soirees.size).slice(0, 20);
    return remplis($('#trouve'), bloc(etat.centre ? `Boîtes et salles autour de ${repere()}` : 'Boîtes et salles', l.map(salle)));
  }
  const artistes = bloc('Artistes', r.artistes.slice(0, 12).map(a => rang(a.nom, [nbDates(a)], () => ouvreArtiste(a)))), salles = bloc('Boîtes et salles', r.salles.slice(0, 8).map(salle));
  remplis($('#trouve'),
    ...(r.salles[0]?.cle === cle(q) && r.artistes[0]?.cle !== cle(q) ? [salles, artistes] : [artistes, salles]),   // « kalt » : la boîte avant Kalte Liebe
    r.soirees.length > 0 && el('section', {}, el('h3', {}, 'Soirées'), el('ol', {}, r.soirees.slice(0, 30).map(ligne))),
    !r.artistes.length && !r.salles.length && !r.soirees.length && el('p', { class: 'vide' }, `Rien pour « ${q.trim()} » dans les soirées à venir.`));
}

// ---------- Fenêtres (le bouton retour du téléphone les ferme) ----------
// Elles s'empilent : flyer, puis dates d'un artiste, puis un autre flyer. Chacune sait se redessiner (`rend`) quand on revient dessus.
const PAGE = Math.random(), fenetres = [];   // PAGE : après un rechargement, les fenêtres notées dans l'historique d'avant ne comptent plus
function ouvre(id, rend) {
  const d = $('#' + id), haut = fenetres.at(-1);
  if (haut?.id === id) { haut.rend = rend; return rend?.(); }
  if (d.open) d.close();
  fenetres.push({ id, rend });
  rend?.();
  d.showModal(); d.scrollTop = 0;
  history.pushState({ page: PAGE, n: fenetres.length }, '');
}
const ferme = () => { if (document.querySelector('dialog[open]')) history.back(); };
addEventListener('popstate', e => {
  const n = e.state?.page === PAGE ? e.state.n : 0;
  while (fenetres.length > n) $('#' + fenetres.pop().id).close();
  const haut = fenetres.at(-1);
  if (haut && !$('#' + haut.id).open) { haut.rend?.(); $('#' + haut.id).showModal(); }
});
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('cancel', e => { e.preventDefault(); ferme(); });
  d.addEventListener('click', e => { if (e.target === d || e.target.closest('.fermer')) ferme(); });
}

// ---------- Agenda ----------
const agenda = creeAgenda({ $, el, remplis, ouvre, ferme, ouvreFlyer, ouvrePile, ligne, moment, iso, change: () => {
  if (soirees.length) maj({ surPlace: true });
  if ($('#pile').open) fenetres.findLast(f => f.id === 'pile')?.rend();
} });

// ---------- Où ----------
// La barre de distance : un point qu'on glisse de 0 à 200 km, et deux boutons pour régler au kilomètre près.
const points = [];
let image = 0;
function regle(km, fini) {
  Object.assign(etat, { rayon: Math.max(0, Math.min(PORTEE, km)), entier: false, pays: [] });
  cancelAnimationFrame(image);
  if (fini) { maj({ recadre: true }); rendZones(); } else image = requestAnimationFrame(() => maj({ vif: true }));
}
function barreDistance(boite, reperes) {
  const pas = d => el('button', { 'aria-label': d < 0 ? '1 km de moins' : '1 km de plus', onclick: () => regle(etat.rayon + d, true) }, d < 0 ? '−' : '+');
  const point = el('input', { type: 'range', min: '0', max: String(PORTEE), step: '1', 'aria-label': 'Distance en kilomètres', oninput: () => regle(+point.value), onchange: () => regle(+point.value, true) });
  points.push(point);
  remplis(boite, pas(-1), point, pas(1), reperes && el('p', { 'aria-hidden': 'true' }, el('span', {}, '0'), el('span', {}, String(PORTEE / 2)), el('span', {}, `${PORTEE} km`)));
}
barreDistance($('#portee'));
barreDistance($('#porteeOu'), true);

function rendZones() {
  // Les pays se cochent comme les styles : retoucher un pays l'enlève, « Partout » les enlève tous.
  const b = bornes(), base = enBoites() ? boites.filter(passe.style) : soirees.filter(s => passe.temps(s, b) && passe.genre(s) && passe.style(s));
  const choix = (nom, n, actif, pays) => el('button', { 'aria-pressed': String(actif), onclick: () => { Object.assign(etat, { entier: true, pays }); rendZones(); maj({ recadre: true }); } }, nom, el('small', {}, String(n)));
  $('#distance').hidden = !etat.centre;
  $('#pays').replaceChildren(choix('Partout', base.length, !autour() && !etat.pays.length, []), ...Object.keys(PAYS).map(p => choix(PAYS[p][0], base.filter(s => (s.pays || 'FR') === p).length, etat.pays.includes(p),
    Object.keys(PAYS).filter(x => etat.pays.includes(x) !== (x === p)))));
}
function choisitCentre(c) {
  Object.assign(etat, { centre: c, entier: false, pays: [] });
  rendZones(); maj({ recadre: true });
}
// Seul un toucher de « Autour de moi » demande la position, jamais l'ouverture de l'appli.
function localise() {
  const rate = m => { $('#ouErreur').textContent = m; $('#ouErreur').hidden = false; };
  if (!navigator.geolocation) return rate('Cet appareil ne donne pas sa position. Tape une ville.');
  $('#ouErreur').hidden = true;
  $('#maPosition').textContent = 'Recherche de ta position…';
  navigator.geolocation.getCurrentPosition(async p => {
    const lat = +p.coords.latitude.toFixed(3), lon = +p.coords.longitude.toFixed(3);
    let nom = 'Ma position';
    const voisine = villes.filter(v => v.pays).map(v => [km({ lat, lon }, v), v.nom]).sort((a, b) => a[0] - b[0])[0];
    try { nom = (await (await fetch(`https://geo.api.gouv.fr/communes?lat=${lat}&lon=${lon}&fields=nom`)).json())[0]?.nom || (voisine?.[0] < 8 ? voisine[1] : nom); } catch { /* hors ligne */ }
    $('#maPosition').textContent = 'Autour de moi';
    choisitCentre({ nom, lat, lon });
    if ($('#ou').open) ferme();
  }, e => {
    $('#maPosition').textContent = 'Autour de moi';
    rate(e.code === 1 ? 'La position est bloquée pour cette appli. Autorise-la dans les réglages du navigateur, ou tape une ville.' : 'Position introuvable. Tape une ville.');
  }, { timeout: 12000, maximumAge: 6e5 });
}
let demande = 0;
async function chercheVille() {
  const q = cle($('#ville').value).replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte'), n = ++demande;
  if (q.length < 2) return $('#villes').replaceChildren();
  const montre = l => $('#villes').replaceChildren(...l.map(v => el('li', {}, el('button', { onclick: () => { choisitCentre({ nom: v.nom, lat: v.lat, lon: v.lon }); $('#ville').value = ''; $('#villes').replaceChildren(); ferme(); } }, v.nom, el('span', {}, v.dep || PAYS[v.pays][0])))));
  // « Trier » trouve Trèves, « Köln » trouve Cologne ; le nom exact d'abord, puis la plus grande ville.
  const exacte = v => v.cles.includes(q);
  const locales = villes.filter(v => v.cles.some(c => c.startsWith(q))).sort((a, b) => exacte(b) - exacte(a) || b.hab - a.hab).slice(0, 6);
  montre(locales);
  if (locales.length >= 6) return;
  try {   // petites communes : API officielle, gratuite et sans clé
    const r = await (await fetch(`https://geo.api.gouv.fr/communes?nom=${encodeURIComponent(q)}&fields=nom,centre,codeDepartement&boost=population&limit=6`)).json();
    const deja = new Set(locales.map(v => v.cles[0] + v.dep));
    if (n === demande) montre([...locales, ...r.map(c => ({ nom: c.nom, dep: c.codeDepartement, lat: c.centre.coordinates[1], lon: c.centre.coordinates[0], cles: [cle(c.nom)] })).filter(v => !deja.has(v.cles[0] + v.dep))].slice(0, 6));
  } catch { /* hors ligne : les villes embarquées suffisent */ }
}

// ---------- Styles ----------
function rendStyles() {
  const b = bornes(), base = enBoites() ? boites.filter(passe.lieu) : soirees.filter(s => passe.temps(s, b) && passe.lieu(s) && passe.genre(s));
  const nb = Object.fromEntries(STYLES.map(([id]) => [id, base.filter(s => s.styles.includes(id)).length]));
  $('#stylesListe').replaceChildren(...Object.entries(FAMILLES).map(([f, { nom, couleur }]) => {
    const ids = STYLES.filter(s => s[2] === f).map(s => s[0]), tous = ids.every(i => etat.styles.includes(i));
    const bascule = (liste, mettre) => { etat.styles = STYLES.map(s => s[0]).filter(i => liste.includes(i) ? mettre : etat.styles.includes(i)); rendStyles(); maj(); };
    return el('section', { papier: couleur },
      el('h3', {}, el('span', {}, nom), ids.length > 1 && el('button', { onclick: () => bascule(ids, !tous) }, tous ? 'Tout enlever' : 'Tout prendre')),
      el('div', { class: 'choix' }, ids.map(i => el('button', { 'aria-pressed': String(etat.styles.includes(i)), onclick: () => bascule([i], !etat.styles.includes(i)) }, i === 'autre' ? 'Autre ou inconnu' : INFOS[i].nom, el('small', {}, String(nb[i]))))));
  }));
  $('#okStyles').textContent = `Voir ${pluriel(base.filter(passe.style).length, enBoites() ? 'boîte' : 'soirée')}`;
}

// ---------- Insta ----------
function rendInsta() {
  const src = suivi?.sources.find(s => s.id === 'instagram');
  const annonces = soirees.filter(s => finDe(s) > new Date() && s.sources.some(x => /^Instagram/.test(x.nom)) && !s.billetterie);
  $('#instaEtat').replaceChildren(...!src || src.etat === 'eteinte'
    ? ['La lecture automatique est éteinte : il manque le jeton Meta. ', lien('Comment l’allumer', 'https://github.com/tokyoto57/carte-techno/blob/main/INSTAGRAM.md')]
    : src.etat === 'ok' ? [annonces.length ? 'Pas encore de billetterie, vues sur les comptes d’orgas. À confirmer sur le post.' : 'Aucune annonce sans billetterie en ce moment.'] : [`Lecture en panne : ${src.message}`]);
  $('#annonces').replaceChildren(...annonces.map(ligne));
  const c = etat.centre, tries = [...comptes].map(x => ({ ...x, d: c && x.lat != null ? km(c, x) : null })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9) || a.nom.localeCompare(b.nom));
  $('#comptes').replaceChildren(...tries.map(x => el('li', {}, lien([el('b', {}, x.nom), el('span', {}, [x.quoi, x.ville, x.d != null && `${Math.round(x.d)} km`].filter(Boolean).join(' – ')), el('i', {}, 'Ouvrir')], `https://www.instagram.com/${x.compte}/`))));
}

// ---------- Sources ----------
const ECARTEES = [
  ['Resident Advisor', 'Ses conditions (art. 4.4 f) interdisent tout robot, même perso.', 'Ses liens arrivent quand même par RaveParty.'],
  ['Shotgun en direct', 'Ses conditions (art. 11.1) interdisent de réutiliser sa base sans accord écrit.', 'Je prends la partie que Shotgun publie lui-même en données ouvertes sur OpenAgenda. Accord demandé par mail le 28/12/2026.'],
  ['Partyflock (Pays-Bas)', 'Ses conditions interdisent de reprendre son agenda sans accord.', 'Accord demandé par mail, réponse du 29/12/2026 : non. Les dates viennent des sites des clubs et des festivals.'],
  ['HarderDates (Allemagne)', 'Pas de reprise sans son accord écrit.', 'Accord demandé par mail le 28/12/2026.'],
  ['Eventbrite', 'Recherche publique retirée de l’API en 2020, aspiration interdite (art. 13).', 'Pas d’équivalent. Peu de techno dessus.'],
  ['Facebook', 'Aucune API pour les événements publics.', 'Les orgas annoncent aussi sur Insta.'],
  ['Le site de den Atelier (Luxembourg)', 'Il demande une vérification anti-robot aux serveurs de GitHub.', 'Ses dates arrivent par See Tickets, sitraka.lu et mes relevés à la main.'],
  ['ticket.io (petits clubs et orgas allemands)', 'Il demande une vérification anti-robot aux serveurs de GitHub.', 'Accord demandé par mail le 28/12/2026. En attendant, des dates sont relevées à la main, avec le lien vers leur page.'],
  ['regioactive.de (concerts en Allemagne)', 'Il demande une vérification anti-robot aux serveurs de GitHub.', 'Des dates sont relevées à la main, avec le lien vers leur page.'],
  ['Stager (billetterie de clubs néerlandais)', 'Ses conditions (art. 9 a) refusent les robots.', 'Les dates viennent des sites des clubs, et quelques-unes sont relevées à la main.'],
  ['paytix.lu et la Kulturfabrik (Luxembourg)', 'Pas de reprise automatique sans leur accord écrit.', 'Quelques dates sont relevées à la main, avec le lien vers leur page.'],
  ['TechnoBeatsCloud', 'Son robots.txt refuse les robots des autres agendas.', 'Quelques dates sont relevées à la main, avec le lien vers leur page.'],
  ['TicketSwap (revente de billets)', 'Il refuse les robots.', 'Quelques dates sont relevées à la main. Pour une soirée complète, le flyer propose d’y chercher une place.'],
];
function rendSources() {
  const etats = { ok: s => s.id === 'manuel' ? `${pluriel(s.nb, 'soirée')}, la date de vérification est sur chaque flyer` : `${pluriel(s.nb, 'soirée')}, vérifié le ${dateHeure(new Date(s.ok))}`, eteinte: s => `Éteinte. ${s.message}.`,
    attente: s => `En attente : ${s.message}. ${s.nb ? `Les ${s.nb} soirées lues le ${dateHeure(new Date(s.ok))} restent affichées.` : ''}`,
    refus: s => `Bloquée : ${s.message}. ${s.nb ? 'Les dernières soirées connues restent affichées.' : ''}`, panne: s => `En panne : ${s.message}. ${s.nb ? 'Les dernières soirées connues restent affichées.' : ''}` };
  $('#sourcesListe').replaceChildren(
    el('ul', {}, (suivi?.sources || []).filter(s => s.id !== 'manuel' || s.nb).map(s => el('li', {}, s.site ? lien(el('b', {}, s.nom), s.site) : el('b', {}, s.nom), ` (${s.acces})`, el('p', {}, (etats[s.etat] || etats.panne)(s))))),
    el('h3', {}, 'Pas utilisées'),
    el('ul', {}, ECARTEES.map(([n, p, a]) => el('li', {}, el('b', {}, n), el('p', {}, `${p} ${a}`)))),
    el('p', {}, 'Une info absente est marquée « non précisé ». Les prix estimés par un site ne sont pas repris. Vérifie toujours sur la billetterie avant de prendre la route.'),
    el('p', { class: 'pied' }, lien('Les soirées ville par ville', 'soirees/'), lien('Mentions légales et confidentialité', 'mentions/')));
}

// ---------- Carte ----------
let carte = null, carteOk = false, dernierPiquet = [];
const OFM = 'https://tiles.openfreemap.org';
const FOND = {
  version: 8, glyphs: `${OFM}/fonts/{fontstack}/{range}.pbf`,
  sources: {
    ofm: { type: 'vector', url: `${OFM}/planet` },
    dep: { type: 'geojson', data: 'lib/departements.json', attribution: 'Départements IGN' },
    voisins: { type: 'geojson', data: 'lib/pays.json' },
    zone: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    soirees: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
  },
  layers: [
    // De loin, les 6 pays de la carte ressortent ; de près, tout le sol prend la même teinte.
    { id: 'fond', type: 'background', paint: { 'background-color': ['interpolate', ['linear'], ['zoom'], 6.5, '#2d2f32', 8, '#3f4246'] } },
    { id: 'voisins', type: 'fill', source: 'voisins', maxzoom: 8, paint: { 'fill-color': '#3f4246' } },
    { id: 'france', type: 'fill', source: 'dep', paint: { 'fill-color': '#3f4246' } },
    { id: 'bois', type: 'fill', source: 'ofm', 'source-layer': 'landcover', minzoom: 8, filter: ['==', ['get', 'class'], 'wood'], paint: { 'fill-color': '#373b3b', 'fill-opacity': .7 } },
    { id: 'eau', type: 'fill', source: 'ofm', 'source-layer': 'water', paint: { 'fill-color': '#1f2124' } },
    { id: 'rivieres', type: 'line', source: 'ofm', 'source-layer': 'waterway', minzoom: 8, paint: { 'line-color': '#1f2124', 'line-width': 1.2 } },
    { id: 'bati', type: 'fill', source: 'ofm', 'source-layer': 'building', minzoom: 13, paint: { 'fill-color': '#4b4f54' } },
    { id: 'rues', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 11, filter: ['in', ['get', 'class'], ['literal', ['minor', 'service', 'tertiary']]], paint: { 'line-color': '#5a5e64', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, .4, 16, 5] } },
    { id: 'routes', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 7, filter: ['in', ['get', 'class'], ['literal', ['primary', 'secondary', 'trunk']]], paint: { 'line-color': '#666b71', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, .5, 16, 8] } },
    { id: 'autoroutes', type: 'line', source: 'ofm', 'source-layer': 'transportation', minzoom: 5, filter: ['==', ['get', 'class'], 'motorway'], paint: { 'line-color': '#7c8188', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, .5, 10, 2, 16, 10] } },
    { id: 'departements', type: 'line', source: 'dep', paint: { 'line-color': '#2d2f32', 'line-width': ['interpolate', ['linear'], ['zoom'], 5, .7, 10, 2] } },
    { id: 'frontieres', type: 'line', source: 'ofm', 'source-layer': 'boundary', filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1]], paint: { 'line-color': '#8a8f96', 'line-width': 1.2 } },
    { id: 'zone', type: 'line', source: 'zone', paint: { 'line-color': '#ffffff', 'line-width': 1.5, 'line-dasharray': [3, 3], 'line-opacity': .7 } },
    { id: 'noms-rues', type: 'symbol', source: 'ofm', 'source-layer': 'transportation_name', minzoom: 14, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': ['Noto Sans Regular'], 'text-size': 12 }, paint: { 'text-color': '#c3c6ca', 'text-halo-color': '#2d2f32', 'text-halo-width': 1.2 } },
    { id: 'villages', type: 'symbol', source: 'ofm', 'source-layer': 'place', minzoom: 10, filter: ['in', ['get', 'class'], ['literal', ['village', 'suburb']]], layout: { 'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 12.5 }, paint: { 'text-color': '#b4b8bd', 'text-halo-color': '#2d2f32', 'text-halo-width': 1.4 } },
    { id: 'villes', type: 'symbol', source: 'ofm', 'source-layer': 'place', filter: ['any', ['==', ['get', 'class'], 'city'], ['all', ['==', ['get', 'class'], 'town'], ['>=', ['zoom'], 8]]], layout: { 'text-field': ['coalesce', ['get', 'name:fr'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': ['interpolate', ['linear'], ['zoom'], 5, 12, 10, 16], 'symbol-sort-key': ['coalesce', ['get', 'rank'], 20] }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#2d2f32', 'text-halo-width': 1.6 } },
    { id: 'points', type: 'circle', source: 'soirees', layout: { 'circle-sort-key': ['get', 'n'] }, paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, ['+', 4, ['min', 4, ['*', .5, ['-', ['get', 'n'], 1]]]], 8, ['+', 8, ['min', 6, ['-', ['get', 'n'], 1]]], 13, ['+', 12, ['min', 6, ['-', ['get', 'n'], 1]]]],
      'circle-color': ['case', ['get', 'flou'], '#000000', ['get', 'c']],
      'circle-stroke-color': ['case', ['get', 'gens'], '#ffffff', ['get', 'flou'], ['get', 'c'], '#000000'],   // cerclé de blanc : quelqu'un de l'agenda y va
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 4, ['case', ['get', 'gens'], 2.5, 1.2], 8, ['case', ['get', 'gens'], 4, ['get', 'flou'], 3, 2]] } },
    { id: 'nombres', type: 'symbol', source: 'soirees', minzoom: 7, filter: ['>', ['get', 'n'], 1], layout: { 'text-field': ['to-string', ['get', 'n']], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': ['case', ['get', 'flou'], '#ffffff', '#000000'] } },
    { id: 'noms-boites', type: 'symbol', source: 'soirees', minzoom: 8.5, filter: ['has', 'nom'], layout: { 'text-field': ['get', 'nom'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 1.1], 'text-optional': true }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#000000', 'text-halo-width': 1.6 } },
    { id: 'centre', type: 'circle', source: 'zone', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 3.5, 'circle-color': '#000', 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 } },
  ],
};

function cercle({ lat, lon }, r) {
  const p = [];
  for (let i = 0; i <= 72; i++) {
    const a = i * Math.PI / 36, d = r / 6371, y = lat * Math.PI / 180;
    const y2 = Math.asin(Math.sin(y) * Math.cos(d) + Math.cos(y) * Math.sin(d) * Math.cos(a));
    p.push([lon + Math.atan2(Math.sin(a) * Math.sin(d) * Math.cos(y), Math.cos(d) - Math.sin(y) * Math.sin(y2)) * 180 / Math.PI, y2 * 180 / Math.PI]);
  }
  return p;
}
const boite = pts => pts.reduce(([a, b], [x, y]) => [[Math.min(a[0], x), Math.min(a[1], y)], [Math.max(b[0], x), Math.max(b[1], y)]], [[180, 90], [-180, -90]]);

function creeCarte() {
  if (typeof maplibregl === 'undefined') return panneCarte();
  try {
    carte = new maplibregl.Map({ container: 'carte', style: FOND, bounds: PARTOUT, fitBoundsOptions: { padding: 12 }, minZoom: 3.5, maxZoom: 17, dragRotate: false, pitchWithRotate: false, attributionControl: false });
  } catch { return panneCarte(); }   // appareil sans WebGL
  carte.touchZoomRotate.disableRotation();
  carte.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
  carte.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
  carte.on('load', () => { carteOk = true; poseCarte(true); $('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); });
  carte.on('click', e => {
    const p = e.point, m = 12;
    const vus = [...new Set(carte.queryRenderedFeatures([[p.x - m, p.y - m], [p.x + m, p.y + m]], { layers: ['points'] }).flatMap(f => f.properties.ids.split(',')))];
    if (enBoites()) {
      const l = vus.map(id => boites.find(x => x.id === id)).filter(Boolean);
      if (l.length > 8 && carte.getZoom() < 11) return carte.easeTo({ center: e.lngLat, zoom: carte.getZoom() + 2.5 });
      return l.length === 1 ? ouvreBoite(l[0]) : l.length && ouvrePile(`${l.length} boîtes ici`, l);
    }
    const l = vus.map(id => soirees.find(s => s.id === id)).filter(Boolean).sort((a, b) => debutDe(a) - debutDe(b));
    if (!l.length) return;
    if (l.length === 1) return ouvreFlyer(l[0]);
    if (l.length > 20 && carte.getZoom() < 9) return carte.easeTo({ center: e.lngLat, zoom: carte.getZoom() + 2.5 });
    const lieux = [...new Set(l.map(endroit))];
    ouvrePile(lieux.length === 1 ? lieux[0] : `${l.length} soirées ici`, l);
  });
  carte.on('mousemove', 'points', () => { carte.getCanvas().style.cursor = 'pointer'; });
  carte.on('mouseleave', 'points', () => { carte.getCanvas().style.cursor = ''; });
}
function panneCarte() {
  document.body.classList.add('sans-carte');
  $('#carte').replaceChildren(el('p', {}, 'La carte ne se charge pas sur cet appareil. La liste marche quand même.'));
}

const MARGES = { padding: { top: 26, bottom: 48, left: 16, right: 16 }, maxZoom: 13 };
function poseCarte(recadre, vif) {
  if (!carteOk) return;
  const lieux = new Map();
  for (const s of affichees) if (s.lat != null) {
    const k = `${s.lat.toFixed(3)},${s.lon.toFixed(3)}`;
    lieux.set(k, [...(lieux.get(k) || []), s]);
  }
  const b = enBoites() && bornes(), somme = l => l.reduce((n, x) => n + datesBoite(x, b).length, 0);
  carte.getSource('soirees').setData({ type: 'FeatureCollection', features: [...lieux.values()].map(l => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [l[0].lon, l[0].lat] },
    properties: { ids: l.map(s => s.id).join(','), n: b ? somme(l) : l.length, c: !b && l.every(fermee) ? '#9aa0a6' : couleur(l.find(s => !fermee(s)) || l[0]), flou: l.every(s => s.precision === 'ville'), gens: !b && l.some(s => agenda.gens(s.id)), ...(b && { nom: l.length > 1 ? `${l.length} boîtes` : l[0].nom }) } })) });
  const c = etat.centre, zone = autour() ? cercle(c, etat.rayon) : null;
  carte.getSource('zone').setData({ type: 'FeatureCollection', features: [c && { type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [c.lon, c.lat] } }, zone && { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: zone } }].filter(Boolean) });
  // Pendant qu'on glisse, la carte ne bouge que si le cercle va sortir de l'écran ; elle se recadre quand on lâche.
  const cadre = zone ? boite(zone) : etat.pays.length ? boite(etat.pays.flatMap(p => PAYS[p][2])) : PARTOUT;
  if (recadre) carte.fitBounds(cadre, { ...MARGES, duration: 600 });
  else if (vif && !cadre.every(p => carte.getBounds().contains(p))) carte.fitBounds(cadre, { ...MARGES, duration: 0 });
}

// ---------- Navigation ----------
function vue(v) {
  etat.vue = v; garde();
  document.body.dataset.vue = v;
  const active = large.matches && v === 'carte' ? 'liste' : v;
  if (v === 'agenda') agenda.entre();
  for (const b of document.querySelectorAll('[data-vers]')) b.toggleAttribute('aria-current', false), b.dataset.vers === active && b.setAttribute('aria-current', 'page');
  carte?.resize();
}
large.addEventListener('change', () => vue(etat.vue));

document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.vers) vue(b.dataset.vers);
  else if (b.dataset.genre) { etat.genre = etat.genre === b.dataset.genre ? '' : b.dataset.genre; maj(); }   // retoucher un filtre l'enlève
});
const choisitDates = () => { $('#du').min = $('#au').min = iso(new Date()); $('#du').value = etat.du; $('#au').value = etat.au; ouvre('dates'); };
$('#quand').onchange = e => {
  if (e.target.value === 'dates') { e.target.value = etat.periode; return choisitDates(); }   // rien ne change avant « Voir »
  etat.periode = e.target.value; maj();
};
$('#puceDates').onclick = choisitDates;
$('#ouvreOu').onclick = () => { $('#ouErreur').hidden = true; rendZones(); ouvre('ou'); };
$('#maPosition').onclick = localise;
$('#okOu').onclick = ferme;
$('#ville').oninput = chercheVille;
$('#ville').onkeydown = e => { if (e.key === 'Enter') $('#villes button')?.click(); };
$('#okDates').onclick = () => {
  let [du, au] = [$('#du').value, $('#au').value];
  if (du && au && au < du) [du, au] = [au, du];
  Object.assign(etat, { du, au, periode: du || au ? 'dates' : 'tout' });
  maj(); ferme();
};
$('#toutesDates').onclick = () => { Object.assign(etat, { du: '', au: '', periode: 'tout' }); maj(); ferme(); };
$('#ouvreCherche').onclick = () => { ouvre('cherche', rendCherche); $('#quoi').select(); };
$('#quoi').oninput = rendCherche;
$('#quoi').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#trouve button')?.click(); } };
$('#ouvreStyles').onclick = () => { rendStyles(); ouvre('styles'); };
$('#stylesTous').onclick = () => { etat.styles = []; rendStyles(); maj(); };
$('#okStyles').onclick = ferme;
$('#ouvreSources').onclick = () => { rendSources(); ouvre('sources'); };
$('#tri').onclick = () => { etat.tri = etat.tri === 'distance' ? 'date' : 'distance'; maj(); };
function rendLegende() {
  $('#legende').replaceChildren(...Object.entries(FAMILLES).map(([f, { nom, couleur }]) => {
    const ids = STYLES.filter(s => s[2] === f).map(s => s[0]), actif = ids.some(i => etat.styles.includes(i));
    return el('li', {}, el('button', { papier: couleur, 'aria-pressed': String(actif), class: etat.styles.length && !actif ? 'eteint' : null, onclick: () => {
      etat.styles = STYLES.map(s => s[0]).filter(i => ids.includes(i) ? !actif : etat.styles.includes(i)); maj();
    } }, el('span', {}, nom)));
  }));
}

// ---------- Démarrage ----------
const lis = async (f, defaut) => { try { const r = await fetch(f, { cache: 'no-cache' }); return r.ok ? await r.json() : defaut; } catch { return defaut; } };
async function charge() {
  const [s, e, c, v, w, z] = await Promise.all([lis('data/soirees.json'), lis('data/etat.json'), lis('data/comptes-insta.json', []), lis('data/villes.json', []), lis('data/villes-voisins.json', []), lis('data/boites.json', [])]);
  suivi = e; comptes = c;
  villes = [...v.map(([nom, dep, lat, lon, hab]) => ({ nom, dep, lat, lon, hab, cles: [cle(nom)] })),
    ...w.map(([nom, pays, lat, lon, hab, autres]) => ({ nom, pays, lat, lon, hab, cles: [nom, ...(autres || '').split('|')].filter(Boolean).map(cle) }))];
  soirees = parJour(s?.soirees || []);
  if (!soirees.length) {
    $('#titre').textContent = $('#compteur').textContent = s ? 'Première collecte en cours' : 'Pas de connexion';
    $('#soirees').replaceChildren(el('li', { class: 'vide' }, el('p', {}, s ? 'Le robot passe sur les sources. Rouvre l’appli dans quelques minutes.' : 'Rouvre l’appli une fois connecté : elle marchera ensuite hors ligne.')));
    return;
  }
  const avenir = soirees.filter(s => finDe(s) > new Date()), parId = new Map(avenir.map(s => [s.id, s]));
  boites = z.map((x, i) => ({ ...x, id: `b${i}`, soirees: (x.s || []).map(id => parId.get(id)).filter(Boolean) }));
  index = indexe(avenir, boites);
  agenda.charge(soirees);
  const voulue = new URLSearchParams(location.search).get('ville'), v0 = voulue && villes.find(v => v.cles.includes(cle(voulue)));
  if (voulue) history.replaceState(null, '', location.pathname + location.hash);
  if (v0) Object.assign(etat, { centre: { nom: v0.nom, lat: v0.lat, lon: v0.lon }, entier: false, pays: [] });
  $('#fraicheur').textContent = `Dernier passage du robot : ${dateHeure(new Date(s.genere))}.`;
  maj({ recadre: true });
}
vue(etat.vue);
creeCarte();
await charge();
agenda.demarre();
// L'appli reste souvent ouverte en fond : on recharge les données au retour si elles ont plus d'une heure.
let charge0 = Date.now();
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - charge0 > 36e5) { charge0 = Date.now(); charge(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});

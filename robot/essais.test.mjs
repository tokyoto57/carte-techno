// Vérifie les règles qui comptent : styles, prix, dates, robots.txt, doublons. Lancer : npm test
import { dateEcrite, heuresEcrites, ficheEcrite, nettoieNoms } from './date-ecrite.mjs';
import { chezElle, autresSalles } from './boites.mjs';
import { evenements, dateLocale, droitHoraire, sansAttractions, traduis as programme } from './sources/boites.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classe, stylesDansTexte, familleDe } from '../lib/styles.js';
import { finCredible, lisRobots, robotsPermet, cleBillet, billetterie, heureParis, instant, nuit, finCalcul, capitales, codePays, paysVoisin, centreVille, dansPays, decoupeLieu, dateAnglaise, heure24, texteHtml } from './outils.mjs';
import { traduis as raveparty } from './sources/raveparty.mjs';
import { traduis as openagenda } from './sources/openagenda.mjs';
import { traduis as billetteries } from './sources/billetteries.mjs';
import { traduis as harderstylemap } from './sources/harderstylemap.mjs';
import { traduis as instagram, datesDans } from './sources/instagram.mjs';
import { traduis as guddewellen, lisAgenda } from './sources/guddewellen.mjs';
import { traduis as mauerpfeiffer, aVenir } from './sources/mauerpfeiffer.mjs';
import { traduis as sitraka, candidate } from './sources/sitraka.mjs';
import { traduis as wou, lisFiche, lisListe } from './sources/wou.mjs';
import { traduis as kulturs, lisIcs } from './sources/kulturs.mjs';
import { traduis as manuel, confirme } from './sources/manuel.mjs';
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { controle } from './controle.mjs';
import { traduis as toxic } from './sources/toxicfamily.mjs';
import { traduis as mergener } from './sources/mjctrier.mjs';
import { lisFiche as ficheTaSoiree, traduis as taSoiree } from './sources/tasoiree.mjs';
import { lisFiche as ficheCoze, traduis as coze } from './sources/coze.mjs';
import { estFestival, gardeIds, fusionne, PRIORITE } from './fusion.mjs';
import { indexe, cherche, dates } from '../lib/recherche.js';

test('variantes d’écriture regroupées, style inconnu gardé dans Autre', () => {
  for (const v of ['hardtek', 'Hard Tek', 'hard-tek', 'HARDTEKK', 'tekno', 'free tekno']) assert.deepEqual(classe([v]).styles, ['tekno'], v);
  assert.deepEqual(classe(['Acid tekno']).styles, ['acidcore']);
  assert.deepEqual(classe(['raw', 'Rawstyle']).styles, ['rawstyle']);
  assert.deepEqual(classe(['melodic house & techno']).styles, ['melodic']);
  assert.deepEqual(classe(['Jumpstyle', 'hardcore']), { styles: ['hardcore', 'autre'], autres: ['Jumpstyle'] });
  assert.deepEqual(classe([]), { styles: ['autre'], autres: [] });
  assert.deepEqual(stylesDansTexte('Grosse soirée hard techno & frenchcore'), ['hard-techno', 'frenchcore']);
  assert.equal(familleDe(['techno', 'hardcore']), 'hard');
});

test('robots.txt respecté', () => {
  const r = lisRobots('User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /*.pdf$\n\nUser-agent: GPTBot\nDisallow: /');
  assert.equal(robotsPermet(r, '/event/x'), true);
  assert.equal(robotsPermet(r, '/api/x'), false);
  assert.equal(robotsPermet(r, '/a/b.pdf'), false);
  assert.equal(robotsPermet(lisRobots('User-agent: carte-techno\nDisallow: /\n\nUser-agent: *\nAllow: /'), '/event/x'), false);
  assert.equal(robotsPermet(lisRobots('User-agent: *\nDisallow:'), '/x'), true);
});

test('billetterie : liens nettoyés et comparés', () => {
  assert.equal(cleBillet('https://shotgun.live/en/events/raw-x'), cleBillet('https://shotgun.live/fr/festivals/raw-x?utm_source=a'));
  assert.equal(billetterie('https://ticketmaster.evyy.net/c/1/2/3?u=https%3A%2F%2Fwww.ticketmaster.fr%2Ffr%2Fx%3Futm_medium%3Dy'), 'https://www.ticketmaster.fr/fr/x');
  assert.equal(billetterie('javascript:alert(1)'), null);
});

test('heures de Paris, été comme hiver', () => {
  assert.equal(heureParis('2027-01-16T22:59:00Z'), '2027-01-16T23:59');
  assert.equal(instant('2027-07-08T14:00'), Date.parse('2027-07-08T12:00:00Z'));
  assert.equal(nuit({ debut: '2027-01-16T00:30' }), '2027-01-15');
});

const rp = (extra = {}, prix = 'Le tarif d\'entrée le plus bas relevé est de 16,99 €.') => [
  { '@type': 'MusicEvent', name: 'Raw au Kalt', startDate: '2030-01-22T23:00:00+01:00', location: { name: 'KALT', address: { addressLocality: 'Strasbourg', addressCountry: 'France' }, geo: { latitude: 48.56, longitude: 7.74 } }, offers: { price: 16.99, priceCurrency: 'EUR', url: 'https://shotgun.live/en/events/raw' }, ...extra },
  { '@type': 'FAQPage', mainEntity: [{ name: 'Combien coûtent les billets pour Raw ?', acceptedAnswer: { text: prix } }, { name: 'Raw, c\'est quel style de musique ?', acceptedAnswer: { text: 'Techno et Hard Techno, selon les styles annoncés pour cette date.' } }] }];

test('prix estimé ou heure inventée par un site : non repris', () => {
  const vrai = raveparty(rp(), 'https://www.raveparty.fr/event/raw');
  assert.equal(vrai.prix, 'À partir de 16,99 €');
  assert.deepEqual(vrai.styles, ['techno', 'hard-techno']);
  assert.equal(raveparty(rp({}, 'Comptez autour de ≈ 17 € pour le tarif d\'entrée. Ce montant est indicatif'), 'u').prix, null);
  assert.equal(raveparty(rp({ startDate: '2030-06-25T12:00:00+02:00', endDate: '2030-06-27' }), 'u').debut, '2030-06-25');
  assert.equal(raveparty(rp({ offers: { url: 'https://www.raveparty.fr/event/raw' } }), 'u').billetterie, null);
});

const oa = (mots, plus = {}) => ({ title_fr: 'X', keywords_fr: mots, firstdate_begin: '2030-01-16T22:00:00Z', lastdate_end: '2030-01-17T04:00:00Z', timings: '[]', location_name: 'La Station', location_address: '1 Rue Hoche, 54000 Nancy, France', location_city: 'Nancy', location_postalcode: '54000', location_coordinates: { lat: 48.69, lon: 6.18 }, registration: '[]', originagenda_title: 'Shotgun', canonicalurl: 'https://openagenda.com/x', conditions_fr: 'De 16.95 € à 22.61 €', status: 1, ...plus });

test('OpenAgenda : concerts de metal et ateliers laissés de côté', () => {
  assert.equal(openagenda(oa(['metal', 'hardcore', 'punk'])), null);
  assert.equal(openagenda(oa(['Craft industries'])), null);
  const f = openagenda(oa(['hardcore', 'tribe']));
  assert.deepEqual([f.styles, f.prix, f.dep], [['tribe', 'hardcore'], 'De 16,95 € à 22,61 €', '54']);
});

test('Fnac et See Tickets : seulement les vrais concerts électro', () => {
  const r = (title_fr, longdescription_fr, plus = {}) => ({ title_fr, longdescription_fr, firstdate_begin: '2030-01-30T19:00:00Z', lastdate_end: '2030-01-30T21:00:00Z', location_name: 'La Laiterie', location_address: '17 rue du Hohwald 67000 Strasbourg', location_city: 'STRASBOURG', location_postalcode: '67000', location_coordinates: { lat: 48.576, lon: 7.73 }, registration: '[]', conditions_fr: 'Tarif : 31,00 €', status: '{"id": 5}', originagenda_uid: '9364747', canonicalurl: 'https://openagenda.com/x', ...plus });
  const f = billetteries(r('NTO', '<p>Techno mélodique &amp; planante</p>'));
  assert.deepEqual([f.styles, f.ville, f.prix, f.statut, f.fin], [['melodic'], 'Strasbourg', '31 €', 'complet', null]);
  assert.equal(billetteries(r('Antonin Ecce', 'Antonin aime les soirées techno')), null);
  assert.equal(billetteries(r('Mosimann - Dream Tour', 'un show électro')), null);
  assert.equal(billetteries(r('THYLACINE', 'musique électronique', { timings: JSON.stringify(Array(9).fill({ begin: '2030-01-30T19:00:00Z', end: '2030-01-30T21:00:00Z' })) })), null);
  assert.equal(billetteries(r('Rave Lucid - CIE Mazelfreten', 'danse électro et techno')), null);
});

test('Shotgun : une soirée techno sans étiquette de style est retrouvée, le reste non', () => {
  const r = (title_fr, keywords_fr, longdescription_fr = '') => openagenda({ title_fr, keywords_fr, longdescription_fr, firstdate_begin: '2030-01-30T19:00:00Z', lastdate_end: '2030-01-30T23:00:00Z', location_name: 'La Cigale', location_city: 'Paris', originagenda_title: 'Shotgun' });
  assert.deepEqual([r('THYLACINE / Le mem.', ['electro']).styles, r('THYLACINE / Le mem.', ['electro']).autres], [['autre'], ['electro']]);
  assert.deepEqual(r('PACT', ['electro'], 'Trois acteurs majeurs de la techno mélodique').styles, ['melodic', 'autre']);
  assert.deepEqual(r('PULSE 100% LIVE #3', null, 'Une nuit techno').styles, ['techno']);
  assert.equal(r('GENERATION 90 vs 2000', ['pop', 'house', 'hip hop'], 'house et techno'), null);
  assert.equal(r('COMEBACK KID', ['punk', 'metal'], 'énergie hardcore'), null);
  assert.equal(r('MIKA', null, 'pop électro'), null);
});

test('deux vendeurs pour un même concert : complet seulement si les deux le sont', () => {
  const f = (sous, plus) => ({ src: 'billetteries', sous, vu: '2029-12-01T00:00:00Z', nom: 'French 79', debut: '2030-03-27T20:00', fin: null, lieu: 'Zénith de Paris', ville: 'Paris', lat: 48.894, lon: 2.393, precision: 'exact', styles: ['techno'], autres: [], prix: null, statut: null, billetterie: `https://${sous}.fr/1`, source: { nom: sous, url: `https://openagenda.com/${sous}` }, ...plus });
  const [un, ...reste] = fusionne([f('fnac', {}), f('see', { nom: 'FRENCH 79', prix: '46 €', statut: 'complet' })]);
  assert.equal(reste.length, 0);
  assert.deepEqual([un.nom, un.statut, un.billetterie, un.sources.length], ['French 79', undefined, 'https://fnac.fr/1', 2]);
  assert.equal(fusionne([f('fnac', { statut: 'complet' }), f('see', { statut: 'complet' })])[0].statut, 'complet');
  assert.deepEqual(['AIX-EN-PROVENCE', 'LA ROCHELLE', "L'ISLE-D'ABEAU", 'Metz'].map(capitales), ['Aix-en-Provence', 'La Rochelle', "L'Isle-d'Abeau", 'Metz']);
});

test('HarderstyleMap : position par défaut à Paris ignorée', () => {
  const f = harderstylemap({ name: 'Y', start: '2030-01-16T23:00:00+01:00', end: null, city: 'Le Lion-d\'Angers', venue: { name: 'Hippodrome' }, coordinates: [2.3488, 48.85341], location_precision: 'exact', url: '/event/y/' },
    { url: '/fr/event/y/', styles: [['Hardcore']], artists: [], organizers: [], website: '', tickets: '/go/ticket/1/', instagram: '' });
  assert.equal(f.lat, null);
  assert.equal(f.ville, 'Le Lion-d\'Angers');
});

test('Instagram : une date claire ou rien', async () => {
  const le = new Date('2026-12-20T10:00:00Z'), d = t => datesDans(t, le).map(x => x.debut + (x.fin ? '>' + x.fin : ''));
  assert.deepEqual(d('SAMEDI 16 JANVIER 2027'), ['2027-01-16']);
  assert.deepEqual(d('𝗦𝗔𝗠 𝟭𝟲/𝟬𝟭'), ['2027-01-16']);
  assert.deepEqual(d('15 & 16 mai'), ['2027-05-15>2027-05-16']);
  assert.deepEqual(d('31.07 / 01.08.2027'), ['2027-07-31>2027-08-01']);
  assert.deepEqual(d('Vendredi 16 janvier'), [], 'ce n’est pas un vendredi');
  assert.deepEqual(d('10/15€, ouverture 23.00, 24/7'), []);
  const compte = { compte: 'x', nom: 'X' }, lien = 'https://www.instagram.com/p/a/', publie = new Date().toISOString();
  const an = new Date().getFullYear() + 1;
  assert.equal(await instagram({ compte, lien, publie, texte: 'Dates : 03/02/' + an + ' et 10/02/' + an }), null);
  const f = await instagram({ compte, lien, publie, texte: `RÉSURGENCE\n30 mars ${an}\n📍 La Station, Nancy (54)` });
  assert.deepEqual([f.ville, f.lieu, f.billetterie, f.prix], ['Nancy', 'La Station', null, null]);
});

test('doublons réunis, deux salles le même soir séparées', () => {
  const f = (src, nom, plus = {}) => ({ src, nom, debut: '2030-01-16T23:55', fin: null, lieu: 'Le Bikini', ville: 'Toulouse', lat: 43.54, lon: 1.48, precision: 'exact', styles: ['hardcore'], autres: [], vu: '2030-01-01T00:00:00Z', source: { nom: src, url: 'https://' + src + '/' + nom }, ...plus });
  const r = fusionne([f('raveparty', 'Fury! : Dual Damage au Bikini', { prix: 'À partir de 20 €' }), f('harderstylemap', 'Fury! w/ Dual Damage, Cassie Raptor'), f('openagenda', 'Roland Cristal')]);
  assert.equal(r.length, 2);
  const fury = r.find(x => /Fury/.test(x.nom));
  assert.deepEqual([fury.sources.length, fury.prix, 'billetterie' in fury], [2, 'À partir de 20 €', false]);
  assert.ok(finCalcul(fury) > instant(fury.debut));
  // salle de banlieue d'un côté, « Paris » sans adresse de l'autre
  const nye = [f('raveparty', 'Illusion NYE XXL Rave', { lieu: 'Grand Dôme', ville: 'Villebon-sur-Yvette', lat: 48.69, lon: 2.24, lineup: ['Rooler', 'Santos', 'Aza'] }),
    f('openagenda', 'Illusion NYE XXL Rave : Rooler Santos', { lieu: null, ville: 'Paris', lat: 48.86, lon: 2.35, precision: 'ville' })];
  assert.equal(fusionne(nye).length, 1);
  assert.equal(fusionne([nye[0], { ...nye[1], nom: 'After Illusion Rave' }]).length, 2);
  // la même source l'a saisie deux fois sous deux noms, avec les mêmes artistes
  assert.equal(fusionne([f('harderstylemap', 'The Duel', { lineup: ['Sickmode', 'T78', 'Marnik'] }), f('harderstylemap', 'Kodz present Sickmode, T78, Marnik', { source: { nom: 'x', url: 'https://x/2' } })]).length, 1);
});

test('4 pays : frontières, noms de villes et adresses en une ligne', async () => {
  assert.deepEqual([codePays('Germany'), codePays('LU'), codePays('België'), codePays('Pays-Bas'), codePays('Netherlands'), codePays('Schweiz'), codePays('Espagne')], ['DE', 'LU', 'BE', 'NL', 'NL', 'CH', null]);
  assert.deepEqual([paysVoisin(49.5995, 6.1165), paysVoisin(49.234, 6.99), paysVoisin(50.63, 5.57), paysVoisin(52.37, 4.9), paysVoisin(50.85, 5.69), paysVoisin(49.119, 6.176)], ['LU', 'DE', 'BE', 'NL', 'NL', null], 'Metz n’est dans aucun des quatre voisins');
  for (const [nom, pays, attendu] of [['Trier', 'DE', 'Trèves'], ['50667 Köln', 'DE', 'Cologne'], ['L-1475 Luxembourg City', 'LU', 'Luxembourg'], ['Gent', 'BE', 'Gand'], ['Bergen', 'BE', 'Mons'], ['Den Haag', 'NL', 'La Haye'], ['1012 AB Amsterdam', 'NL', 'Amsterdam'], ["'s-Hertogenbosch", 'NL', 'Bois-le-Duc']]) assert.equal((await centreVille(nom, null, pays))?.nom, attendu, nom);
  assert.deepEqual(await decoupeLieu('den Atelier, 54 rue de Hollerich, L-1740 Luxembourg-Hollerich, Luxembourg', 'LU'), { lieu: 'den Atelier', adresse: '54 rue de Hollerich, L-1740 Luxembourg-Hollerich', ville: 'Luxembourg', dep: null, pays: 'LU' });
  assert.deepEqual(await decoupeLieu('Tanzloft Trier, Castelforte-Straße 2, Trier, Rhineland-Palatinate, Germany', 'LU'), { lieu: 'Tanzloft Trier', adresse: 'Castelforte-Straße 2, Trier', ville: 'Trèves', dep: null, pays: 'DE' });
  assert.deepEqual([dateAnglaise('Saturday, March 20, 2027'), heure24('9:00 pm'), heure24('12:30 am'), heure24('23.00')], ['2027-03-20', '21:00', '00:30', '23:00']);
});

test('De Gudde Wëllen : seulement les soirées électro, avec leur vraie heure', () => {
  const html = `<div class="w-dyn-items"><div role="listitem" class="w-dyn-item"><div class="agenda_event-date">January 16, 2030</div><div class="agenda_event-venue">De Gudde W&euml;llen</div><a href="/events/frequency"><div class="agenda_event-name x">Frequency</div></a><div class="agenda_event-genre">Clubbing</div></div></div>`;
  const [e] = lisAgenda(html);
  assert.deepEqual(e, { url: 'https://deguddewellen.lu/events/frequency', jour: '2030-01-16', nom: 'Frequency', salle: 'De Gudde Wëllen', genre: 'clubbing' });
  const f = guddewellen('<div>DOORS:</div><div>20:00</div><div>SHOW:</div><div>23:00</div><p>16.01.2030 | 23.00-03.00 | 10€</p><p>SB77 (live Modular Techno)</p>', e);
  assert.deepEqual([f.debut, f.fin, f.prix, f.styles], ['2030-01-16T23:00', '2030-01-17T03:00', '10 €', ['techno']]);
  assert.equal(guddewellen('<div>SHOW:</div><div>22:00</div><p>Funk and soul on vinyl with DJ X</p>', e), null);
});

test('Mauerpfeiffer : styles du club, portes ouvertes après minuit, soirées passées ignorées', () => {
  const u = 'https://mauerpfeiffer.de/events/raketenparty/';
  assert.deepEqual(aVenir(`<a href="${u}">x</a><a href="${u}">+</a><h3>Vergangene Events</h3><a href="https://mauerpfeiffer.de/events/vieux/">y</a>`), [u]);
  const f = mauerpfeiffer('<li>Menu</li><h1>RAKETENPARTY</h1><span>31.12.2029</span> <span>23:59</span><ul><li>Mauerpfeiffer</li><li>Schranz</li><li>Techhouse</li><li>Techno</li><li><a href="https://www.eventim-light.com/x">Ticket kaufen</a></li></ul><h4>T</h4><p>OPEN DOORS 0:30</p><p>LineUp</p><p>AKA AKA 4h Extended Set<br>????? ????<br/>Tim Grothe</p>', u);
  assert.deepEqual([f.debut, f.styles, f.autres, f.lineup, f.billetterie], ['2030-01-01T00:30', ['techno', 'schranz', 'autre'], ['Tech house'], ['AKA AKA', 'Tim Grothe'], 'https://www.eventim-light.com/x']);
});

test('sitraka.lu : on ne garde que l’électro, sans inventer d’heure de fin', async () => {
  const e = (title, plus = {}) => ({ title, slug: 'x', date: '2030-02-12T21:00:00+01:00', location: 'Ratelach, Kulturfabrik, 116 rue de Luxembourg, Esch-sur-Alzette, Luxembourg', category: 'Culture', url: 'https://www.kulturfabrik.lu/event/x', detail: 'https://sitraka.lu/events/x/', ...plus });
  assert.deepEqual([candidate(e('DJ set: Alisiva')), candidate(e('Kids disco party')), candidate(e('Silvesterlauf', { category: 'Sport' })), candidate(e('Expo', { endDate: '2030-06-01' }))], [true, false, false, false]);
  const f = await sitraka(e('DJ set: Alisiva at Ratelach 2030', { endDate: '2030-02-13' }), 'An acid techno set at the bar.');
  assert.deepEqual([f.nom, f.debut, f.fin, f.styles, f.ville, f.site, f.source.url], ['DJ set: Alisiva', '2030-02-12T21:00', null, ['acid-techno'], 'Esch-sur-Alzette', 'https://www.kulturfabrik.lu/event/x', 'https://sitraka.lu/events/x/']);
  assert.equal(await sitraka(e('MPL at Ratelach'), 'French electro-pop band'), null);
  assert.equal((await sitraka(e('LOA Festival', { date: '2030-05-21T00:00:00+02:00', endDate: '2030-05-22' }), 'Two days of techno')).debut, '2030-05-21');
});

test('7kulturs : calendrier lu, une fiche sans lieu ne crée pas de soirée', async () => {
  const ics = ['BEGIN:VCALENDAR', 'BEGIN:VEVENT', 'DTSTART;TZID=Europe/Brussels:20300206T220000', 'SUMMARY:Alchemy', 'LOCATION:Palais des Congrès\\, Esplanade de l’Europe 2\\, Liège\\, 4020\\, Belgique', 'CATEGORIES:Hardcore,Sélection 7kulturs', 'URL:https://www.7kulturs.com/events/', ' alchemy', 'END:VEVENT',
    'BEGIN:VEVENT', 'DTSTART:20300213T230000', 'SUMMARY:Ailleurs', 'LOCATION:https://weticket.io/x', 'CATEGORIES:Tekno', 'URL:https://www.7kulturs.com/events/y', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const [a, b] = await Promise.all(lisIcs(ics).map(kulturs));
  assert.deepEqual([a.debut, a.lieu, a.ville, a.styles, a.source.url], ['2030-02-06T22:00', 'Palais des Congrès', 'Liège', ['hardcore'], 'https://www.7kulturs.com/events/alchemy']);
  assert.deepEqual([b.incomplet, b.billetterie], [true, 'https://weticket.io/x']);
  assert.equal(fusionne([a, b].map(f => ({ ...f, src: 'kulturs', vu: 'z' }))).length, 1);
});

test('pages officielles : revérifiées seulement si le nom et la date y sont encore', () => {
  const e = { nom: 'Ogazón', debut: '2027-03-20T21:00' };
  for (const d of ['20/03/2027', '20.03.27', 'March 20, 2027', '20 mars', 'Sa 20.03.', '20. März 2027', '20 maart', '2027-03-20']) assert.ok(confirme(`<h1>Ogazón</h1><p>${d}</p>`, e), d);
  assert.equal(confirme('<h1>Ogazón</h1><p>21/03/2027</p>', e), null);
  assert.equal(confirme('<h1>Autre soirée</h1><p>20/03/2027</p>', e), null);
  assert.equal(confirme('<script type="application/ld+json">{"@type":"Event","name":"Ogazón","startDate":"2027-03-20T21:00","eventStatus":"https://schema.org/EventCancelled"}</script>', e).statut, 'annule');
});

test('wou.lu : date, fin, prix, adresse et lien de l’orga ; une nuit house compte, une nuit sans style électro non', async () => {
  const page = (nom, texte, geo = 'Centre+Culturel') => `<h1 class="t">${nom}</h1><dl><div><dt><span><svg></svg></span>Date de début</dt><dd><time>2 janvier 2027</time> – 3 janvier 2027</dd></div><div><dt>Heure</dt><dd><time>23:59</time></dd></div>
    <div><dt>Prix</dt><dd>Dès 17 €</dd></div></dl><a href="https://www.google.com/maps/dir/?api=1&amp;destination=${geo}">Voir l’itinéraire</a><section><h2>Description</h2><p>${texte}</p></section><dl><div><dt>Line-up</dt><dd>Anya, Nico Beiler</dd></div>
    <div><dt>Fin</dt><dd><time>3 janvier 2027 · 06:00</time></dd></div></dl><section aria-label="Accès et contact"><h2><span>Accès et contact</span></h2><div><strong>Gotham</strong><p>14, avenue de la Faïencerie, L-1510 Luxembourg</p></div></section>
    <p>Données événementielles adaptées de <a href="https://shotgun.live/fr/events/gln-invites-2">Gotham · Shotgun</a></p>`;
  const e = await wou(lisFiche(page('GLN invites Anya', 'House und Acid House mit Anya im Gotham.', '49.616831%2C6.121155')), 'https://wou.lu/fr/event/92184/gln-invites-anya', 'GLN invites Anya 23:59 Complet');
  assert.deepEqual([e.debut, e.fin, e.lieu, e.ville, e.pays, e.precision, e.autres, e.lineup, e.prix, e.statut], ['2027-01-02T23:59', '2027-01-03T06:00', 'Gotham', 'Luxembourg', 'LU', 'exact', ['House'], ['Anya', 'Nico Beiler'], 'À partir de 17 €', 'complet']);
  assert.equal(e.billetterie, 'https://shotgun.live/fr/events/gln-invites-2');
  assert.equal((await wou(lisFiche(page('Winter Clubbing', 'Tech House auf zwei Bühnen.')), 'https://wou.lu/fr/event/1/x')).lat, null);
  assert.equal(await wou(lisFiche(page('NYE 2027', 'Silvesternacht mit DJ Ben Leo.')), 'https://wou.lu/fr/event/1/x'), null);
  assert.equal(lisFiche('<h1>Maintenance</h1>'), null);
  assert.deepEqual(lisListe('<a class="c" href="/fr/event/1/x-y"><h4>X &amp; Y</h4><time>22:00</time></a><a href="/fr/clubs/gotham">Gotham</a>'), [{ chemin: '/fr/event/1/x-y', carte: 'X & Y 22:00' }]);
});

test('style déduit : annoncé comme tel, et effacé dès qu’une page donne le vrai style', () => {
  const f = (src, plus) => ({ src, vu: src === 'manuel' ? '2030-01-01' : '2030-01-05', nom: 'Ben Klock', debut: '2030-02-13T23:00', ville: 'Bruxelles', pays: 'BE', lat: 50.84, lon: 4.35, precision: 'exact', styles: ['techno'], autres: [], source: { nom: src, url: 'https://www.fuse.be/x' + (src === 'manuel' ? '/' : '') }, ...plus });
  assert.equal(fusionne([f('manuel', { deduit: 'le club' })])[0].deduit, 'le club');
  const [un] = fusionne([f('manuel', { deduit: 'le club' }), f('openagenda', { styles: ['minimal'] })]);
  assert.deepEqual([un.deduit, un.styles, un.sources.length, un.sources[0].vu], [undefined, ['minimal'], 1, '2030-01-05'], 'même page lue deux fois : une seule ligne, la date la plus fraîche');
  assert.equal(fusionne([f('manuel', { statut: 'complet' })])[0].statut, 'complet');
});

test('doublons entre pays : le pays suit la fiche qui donne le lieu, un nom vide se rapproche par la salle', () => {
  const f = (src, nom, plus = {}) => ({ src, vu: '2030-01-01', nom, debut: '2030-12-31T20:00', lieu: 'Hall du Ceva', ville: 'Ath', pays: 'BE', lat: 50.63, lon: 3.78, precision: 'exact', styles: ['hardcore'], autres: [], source: { nom: src, url: `https://${src}/${nom}` }, ...plus });
  const ath = fusionne([f('harderstylemap', 'Nouvel An 2030 · Pat B'), f('kulturs', 'Nouvel an 2030 Ath', { lieu: 'Ath Hall Ceva' })]);
  assert.deepEqual([ath.length, ath[0].nom, ath[0].pays], [1, 'Nouvel An 2030 · Pat B', 'BE']);
  const [bourg] = fusionne([f('raveparty', 'Crazy Festival', { ville: 'Bourg-en-Bresse', pays: undefined, lat: 46.2, lon: 5.2, billetterie: 'https://shotgun.live/fr/festivals/crazy' }), f('kulturs', 'Crazy Festival', { lieu: null, ville: null, lat: null, lon: null, pays: null, incomplet: true, billetterie: 'https://shotgun.live/fr/festivals/crazy' })]);
  assert.deepEqual([bourg.sources.length, 'pays' in bourg], [2, false]);
  assert.equal(fusionne([f('guddewellen', 'FONCLAIR'), f('manuel', 'Fonclair')])[0].nom, 'Fonclair');
});

test('chaque source a son rang, et data/manuel.json est propre', async () => {
  const ids = await Promise.all(readdirSync(new URL('sources/', import.meta.url)).map(async n => (await import(`./sources/${n}`)).default.id));
  for (const [quoi, l] of Object.entries(PRIORITE)) assert.deepEqual([...l].sort(), [...ids].sort(), quoi);
  for (const e of JSON.parse(readFileSync(new URL('../data/manuel.json', import.meta.url)))) {
    assert.match(e.debut, /^20\d\d-\d\d-\d\d(T\d\d:\d\d)?$/, e.nom);
    assert.ok(e.nom && /^https:/.test(e.lien) && Date.parse(e.vu), e.nom);
    assert.ok(!e.fin || instant(e.fin.length === 10 ? e.fin + 'T23:59' : e.fin) > instant(e.debut), `${e.nom} : fin avant le début`);
    const pays = codePays(e.pays) || 'FR';
    if (e.lat != null) assert.ok(dansPays(e.lat, e.lon, pays), `${e.nom} : coordonnées hors du pays`);
    else if (pays !== 'FR') assert.ok(await centreVille(e.ville, null, pays), `${e.nom} : ville inconnue, ${e.ville}`);
    assert.ok(manuel(e).styles.length, e.nom);
  }
});

test('contrôle avant mise en ligne : un fichier mélangé, coupé ou vide bloque tout', () => {
  const d = mkdtempSync(join(tmpdir(), 'site-')), pose = (f, t) => writeFileSync(join(d, f), t);
  mkdirSync(join(d, 'data'));
  pose('app.js', 'const a = 1;\n'); pose('data/soirees.json', '{"soirees":[{"nom":"x"}]}');
  assert.deepEqual(controle(d), []);
  pose('data/soirees.json', '{\n<<<<<<< HEAD\n"soirees":[]\n=======\n"soirees":[1]\n>>>>>>> 29df445\n}');
  assert.match(controle(d).join(), /soirees\.json : deux versions mélangées/);
  pose('data/soirees.json', '{"soirees":[');
  assert.equal(controle(d).length, 1);
  pose('data/soirees.json', '{"soirees":[]}'); pose('app.js', 'const a = ;\n');
  assert.equal(controle(d).length, 2);
  rmSync(d, { recursive: true });
});

test('identifiants stables : une source en plus, une heure corrigée, un report, une page à plusieurs dates', () => {
  const s = (id, nom, debut, ...urls) => ({ id, nom, debut, sources: urls.map(url => ({ url })) });
  const ids = (apres, avant) => gardeIds(apres, avant).map(x => x.id);
  assert.deepEqual(ids([s('bb', 'Hard', '2030-01-10T23:00', 'https://a', 'https://z')], [s('aa', 'Hard', '2030-01-10T22:00', 'https://z')]), ['aa']);
  assert.deepEqual(ids([s('bb', 'Hard', '2030-03-10T23:00', 'https://z')], [s('aa', 'Hard', '2030-01-10T23:00', 'https://z')]), ['aa']);
  // La page d'un club : janvier est passé, février reste février, mars est nouveau.
  const club = [s('j', 'Club', '2030-01-10', 'https://c'), s('f', 'Club', '2030-02-10', 'https://c')];
  assert.deepEqual(ids([s('f2', 'Club', '2030-02-10T23:00', 'https://c'), s('m', 'Club', '2030-03-10', 'https://c')], club), ['f', 'm']);
  // Jour et nuit sur la même page : chacun garde le sien, et un nouvel identifiant n'écrase jamais un ancien.
  const dn = [s('d', 'Day', '2030-01-10T14:00', 'https://b'), s('n', 'Night', '2030-01-10T23:00', 'https://b')];
  assert.deepEqual(ids([s('x', 'Night', '2030-01-10T22:00', 'https://b'), s('y', 'Day', '2030-01-10T14:00', 'https://b')], dn), ['n', 'd']);
  const r = ids([s('aa', 'Autre', '2030-05-01', 'https://q'), s('bb', 'Hard', '2030-01-10', 'https://z')], [s('aa', 'Hard', '2030-01-10', 'https://z')]);
  assert.equal(r[1], 'aa'); assert.equal(new Set(r).size, 2);
});

test('fins douteuses : onze mois de soirée, ou « lendemain 23:59 »', () => {
  assert.equal(finCredible({ debut: '2026-12-31T22:00', fin: '2027-01-01T23:59' }).fin, '2027-01-01');
  assert.equal(finCredible({ debut: '2027-01-21T20:00', fin: '2027-01-21T23:59' }).fin, '2027-01-21T23:59');
  assert.equal(finCredible({ debut: '2026-12-31T20:00', fin: '2027-12-01T04:00' }).fin, null);
  assert.equal(finCredible({ debut: '2027-04-24', fin: '2027-05-02' }).fin, '2027-05-02');
});

test('festival ou soirée', () => {
  const f = (...a) => estFestival(...a);
  assert.deepEqual([f('Nibirii Festival 2030', '2030-08-09'), f('NATURE ONE 2030', '2030-08-01T19:00', '2030-08-03T08:00'), f('Garosnow', '2030-01-08', null, true), f('Ucami Open Air', '2030-08-14')], [true, true, true, true]);
  assert.deepEqual([f('Kodz', '2030-12-31T22:00', '2031-01-02T07:00'), f('Nina Kraviz au Poney Club', '2030-06-26', null, true), f('Hasardeur Festival – Aftershow', '2030-05-29'), f('Hard Bunker', '2030-01-10T23:00', '2030-01-11T07:00'), f('Festive Rave', '2030-12-20')], [false, false, false, false, false]);
});

test('recherche : artiste (même en b2b, en live ou dans le titre), salle, ville, orga', () => {
  const s = (nom, debut, plus = {}) => ({ nom, debut, lieu: 'Studio Saglio', ville: 'Strasbourg', lat: 48.557, lon: 7.736, ...plus });
  const I = indexe([
    s('Hard', '2030-03-01', { lineup: ['ANGERFIST', 'Charlie Sparks B2B Lola Cerise', 'TBA'] }), s('Raw', '2030-01-01', { lineup: ['Angerfist (live)', 'Dr. Peacock'], orga: ['Distrikt'] }),
    s('Lola Cerise à la Laiterie', '2030-02-01', { lieu: 'La Laiterie' }), s('Ailleurs', '2030-02-01', { lieu: 'Studio Saglio', ville: 'Lyon', lat: 45.7, lon: 4.8 })]);
  const noms = (q, quoi) => cherche(I, q)[quoi].map(x => x.nom);
  assert.deepEqual([noms('anger', 'artistes'), noms('peacock', 'artistes'), noms('tba', 'artistes')], [['Angerfist'], ['Dr. Peacock'], []]);
  assert.deepEqual(dates(cherche(I, 'angerfist').artistes[0]).map(x => x.nom), ['Raw', 'Hard']);
  assert.deepEqual(dates(cherche(I, 'lola').artistes[0]).map(x => x.nom), ['Lola Cerise à la Laiterie', 'Hard']);
  assert.equal(cherche(I, 'saglio').salles.length, 2); assert.equal(cherche(I, 'strasbourg').salles.length, 2);
  assert.deepEqual(noms('distrikt', 'soirees'), ['Raw']); assert.equal(cherche(I, 'x'), null);
});

test('Toxic Family (Francfort) : line-up, prix, style écrit ou déduit', () => {
  const e = (plus = {}) => toxic({ title: 'Friday Frequencies &#8211; Special', start_date: '2030-01-08 23:00:00', end_date: '2030-01-08 23:00:00', all_day: false, url: 'https://www.toxicfamily.de/event/x/', categories: [{ name: 'Clubdate' }], organizer: [],
    description: '<p>Genre: Techno House<br />Eintritt: 12 Euro</p><p><strong>Line-up:</strong></p>\n<ul>\n<li>Daniele Casa</li>\n<li>JOE JAM (iFeelRecords)</li>\n</ul><a href="https://toxicfamily.ticket.io/abc/">Tickets</a>',
    venue: { venue: 'Tanzhaus West (Frankfurt)', address: 'Gutleutstra&#223;e 294', zip: '60327', city: 'Frankfurt am Main' }, ...plus });
  const f = e();
  assert.deepEqual([f.nom, f.debut, f.fin, f.lieu, f.adresse, f.prix, f.lineup, f.billetterie], ['Friday Frequencies – Special', '2030-01-08T23:00', null, 'Tanzhaus West', 'Gutleutstraße 294, 60327 Frankfurt am Main', '12 €', ['Daniele Casa', 'JOE JAM'], 'https://toxicfamily.ticket.io/abc/']);
  assert.ok(f.styles.includes('techno')); assert.equal(f.deduit, undefined);
  assert.deepEqual([e({ description: '<p>Line Up:</p>' }).styles, e({ description: '' }).deduit], [['techno'], 'le club']);
  const bar = e({ description: '<p>Line Up:</p>', venue: { venue: 'Tanzbar', city: 'Frankfurt am Main' }, categories: [{ name: 'Eintritt frei' }] });
  assert.deepEqual([bar.styles, bar.autres, bar.deduit, bar.prix, bar.adresse], [['autre'], ['Électronique'], 'l’agenda', 'Gratuit', null]);
  assert.equal(e({ title: 'Bustour zur Timewarp' }), null);
});

test('Mergener Hof (Trèves) : seulement les soirées électro du programme', () => {
  const e = (title, tags, excerpt, description = '') => mergener({ title, excerpt, description, start_date: '2030-12-31 22:00:00', end_date: '2031-01-01 06:00:00', all_day: false, url: 'https://mjctrier.de/event/x/', website: 'https://cloudskollektiv.tickets.io/', organizer: [{ organizer: 'Clouds Kollektiv' }],
    tags: tags.map(name => ({ name })), categories: [{ name: 'Party' }], venue: { venue: 'Mergener Hof', address: 'Rindertanzstr. 4', zip: '54290', city: 'Trier' } });
  const f = e('CLOUDS &#8211; NYE', ['Rave', 'Techno'], '<p>Feiert ins neue Jahr! Line-Up: JKS (BCCO / PARIS), ALIEN, DAHNE, MERIEM uvm.</p>');
  assert.deepEqual([f.nom, f.debut, f.fin, f.adresse, f.lineup, f.billetterie, f.orga], ['CLOUDS – NYE', '2030-12-31T22:00', '2031-01-01T06:00', 'Rindertanzstr. 4, 54290 Trier', ['JKS', 'ALIEN', 'DAHNE', 'MERIEM'], 'https://cloudskollektiv.tickets.io/', ['Clouds Kollektiv']]);
  assert.ok(f.styles.includes('techno'));
  assert.ok(e('LUST', ['Hardtechno', 'Rave', 'Techno'], 'Rave & Techno im Gewölbekeller').styles.includes('hard-techno'));
  assert.equal(e('TRASH POP PARTY', ['90er', 'Pop'], 'Zurück in die 90er'), null);
  assert.equal(e('Impalement', ['Black Metal'], 'Metal im Keller'), null);
});

test('Coze (Alsace) : fiche lue, soirée électro gardée, concert de rock ou atelier laissé de côté', () => {
  const page = ({ type = 'Concert / Soirée', nom = 'VAULT-Club — Hardgroove / Hard techno / Hardcore', tags = ['Musique', 'Techno', 'Vie nocturne'], quand = 'Du 9 janvier 2030 au 10 janvier 2030<br> De 23h00 à 6h30', prix = '<p>Early Bird — 10 €</p><p>1st Release — 13 €</p>', texte = '', lettres = false } = {}) => ficheCoze(`<main><nav><a href="https://www.coze.fr/agenda/">L'Agenda</a></nav>
    <h4 class="t">${type}</h4><h1>${lettres ? [...nom].map(c => c === ' ' ? ' ' : `<span>${c}</span>`).join('') : nom}</h1><div>${tags.map(t => `<a href="https://www.coze.fr/tags/${t.toLowerCase()}/">${t}</a>`).join(' / ')}</div>
    <div>${texte || '<p>LINE-UP</p><p>Floor 1<br>Luz<br>VS<br>Plaizyr</p><p>Floor 2<br>Kicks<br>Da Punkt</p><p>VAULT CLUB – MULHOUSE<br>74 rue du Sauvage<br>68100 Mulhouse</p><p>VALUES</p>'}</div>
    <p>Plus d'informations :</p><ul><li><a href=" https://fr.ra.co/events/2609103" target="_blank">Billetterie</a></li></ul>
    <div><svg></svg><p>${quand}</p></div><div>${prix}</div><div><a href="https://www.coze.fr/lieu/6673-vault/">VAULT</a> <span>74 Rue du Sauvage<br>68100 Mulhouse</span></div><p>Ajouter à mon agenda</p>
    <h2>Ces événements pourraient aussi vous plaire</h2><a href="https://www.coze.fr/tags/metal/">Metal</a></main>`);
  const f = coze(page(), 'https://www.coze.fr/agenda/x/');
  assert.deepEqual([f.debut, f.fin, f.lieu, f.adresse, f.ville, f.dep, f.prix, f.lineup, f.billetterie], ['2030-01-09T23:00', '2030-01-10T06:30', 'VAULT', '74 Rue du Sauvage, 68100 Mulhouse', 'Mulhouse', '68', 'À partir de 10 €', ['Luz', 'VS', 'Plaizyr', 'Kicks', 'Da Punkt'], 'https://fr.ra.co/events/2609103']);
  assert.deepEqual(f.styles.filter(s => ['hard-groove', 'hard-techno', 'hardcore'].includes(s)).length, 3);
  assert.deepEqual(coze(page({ nom: 'VAULT-Club — Hardgroove / Hard techno / Indus' }), 'x').styles.sort(), ['hard-groove', 'hard-techno', 'industrial']);
  const maison = coze(page({ nom: 'VAULT-Club — House / Tech house', prix: '<p>Prix : 10€</p>' }), 'x');
  assert.deepEqual([maison.styles, maison.prix], [['autre'], '10 €']);
  assert.deepEqual(coze(page({ nom: 'Klub Camina : Curses', prix: '<p>10 à 15 euros</p>', quand: 'Le 20 février 2030<br>À 23h' }), 'x').styles, ['techno']);
  assert.equal(coze(page({ nom: 'Klub Camina : Curses', prix: '<p>10 à 15 euros</p>', quand: 'Le 20 février 2030<br>À 23h' }), 'x').prix, 'À partir de 10 €');
  assert.equal(coze(page({ type: 'Concert', nom: 'ORDEN OGAN', tags: ['Musique', 'Metal'], texte: '<p>Power metal allemand, avec une touche électro.</p>' }), 'x'), null);
  assert.equal(coze(page({ type: 'Concert', nom: 'Tec-Tec, concert jeune public', tags: ['Musique', 'Techno'], texte: '<p>Afrobeat et techno pour les enfants</p>' }), 'x'), null);
  assert.equal(coze(page({ type: 'Rencontre', nom: 'Permanence « appui conseil » musiques actuelles', tags: ['Musique', 'Électro'] }), 'x'), null);
  assert.equal(ficheCoze('<h1>Sans date</h1>'), null);
  const anime = coze(page({ nom: 'VAULT-Club — Techno / Deep', lettres: true, quand: 'Du 31 décembre 2030 au 1er janvier 2031<br>De 23h00 à 00h00' }), 'x');
  assert.deepEqual([anime.nom, anime.debut, anime.fin], ['VAULT-Club — Techno / Deep', '2030-12-31T23:00', '2031-01-01']);
});

test('TaSoirée (Wallonie) : festival hard gardé avec sa place exacte, bal de village laissé de côté', () => {
  const page = (nom, line, texte, quand = 'Le Samedi 27 Février 2030', heures = '21:00 → 06:00') => ficheTaSoiree(`<title>${nom} – Liège · sam. 27 févr. 2030</title><main><nav><a href="/agenda">Agenda</a></nav><h1><span>${nom.split(' ').join('</span> <span>')}</span></h1>
    <div><span>${quand}</span> <span>${heures}</span></div><div><a href="/lieu-liege-expo-142">Liège Expo</a> <span>Place Louis de Geer 2, Liège</span></div><a href="https://www.google.com/maps/dir/?api=1&destination=50.6468,5.60915">Itinéraire</a>
    <div><span>31.99€</span> <span>WAVE 1</span></div><h2>À propos</h2>${line.length ? `<h3><svg></svg>Line-up</h3><ul>${line.map(a => `<li><a href="/artiste-x-1">${a}</a></li>`).join('')}</ul>` : ''}<p>${texte}</p>
    <a href="https://shotgun.live/fr/festivals/teknbass" class="b"><svg></svg> Billetterie en ligne</a><h3>Organisé par</h3><a href="/organisateur-teknbass-109"><img></a><h3>Ça pourrait te plaire</h3><a href="/event-x-1">techno</a></main>`);
  const f = taSoiree(page('Teknbass Indoor Festival - 20th Edition', ['DYEN', 'SLVL', 'Teksa'], 'Une nuit Hard Techno et Hardcore, DJ toute la nuit.'), 'https://www.tasoiree.be/event-x-1263');
  assert.deepEqual([f.nom, f.debut, f.fin, f.lieu, f.adresse, f.ville, f.lat, f.precision, f.prix, f.lineup, f.orga, f.billetterie], ['Teknbass Indoor Festival - 20th Edition', '2030-02-27T21:00', '2030-02-28T06:00', 'Liège Expo', 'Place Louis de Geer 2, Liège', 'Liège', 50.6468, 'exact', 'À partir de 31,99 €', ['DYEN', 'SLVL', 'Teksa'], ['teknbass'], 'https://shotgun.live/fr/festivals/teknbass']);
  assert.ok(f.styles.includes('hard-techno') && f.styles.includes('hardcore'));
  assert.deepEqual(taSoiree(page('Retro Addict', [], 'Les classiques des années 90'), 'x').autres, ['Retro']);
  assert.equal(taSoiree(page("Bal de l'An Neuf à Rahier", [], 'Grand bal de la jeunesse avec DJ Seb, bar à cocktails.'), 'x'), null);
  for (const quand of ['Du Vendredi 22 Janvier 2030 au Samedi 23 Janvier 2030', 'Du Vendredi 22 Janvier au Samedi 23 Janvier 2030', 'Du 22 au 23 janvier 2030']) {
    const deux = taSoiree(page('Energy Festival techno 2030', [], 'Techno', quand, ''), 'x');
    assert.deepEqual([deux.debut, deux.fin], ['2030-01-22', '2030-01-23'], quand);
  }
  assert.equal(taSoiree(page("Bal des jeunes d'Érezée", [], 'DJ électronique toute la nuit'), 'x'), null);
});

test('boîtes : une salle retrouve ses soirées, même écrite autrement, et pas celles des autres', () => {
  const b = { nom: 'Lehmann Club', ville: 'Stuttgart', pays: 'DE', lat: 48.78, lon: 9.17, precision: 'exact' }, s = (lieu, plus) => ({ lieu, ville: 'Stuttgart', pays: 'DE', lat: 48.78, lon: 9.17, precision: 'exact', ...plus });
  assert.ok(chezElle(b, s('Lehmann')) && chezElle(b, s('LEHMANN CLUB')) && chezElle(b, s('Lehmann', { lat: 48.776, lon: 9.183, precision: 'ville' })));
  assert.ok(!chezElle(b, s('Climax Institutes')) && !chezElle(b, s('Lehmann', { ville: 'Berlin', lat: 52.5, lon: 13.4 })) && !chezElle(b, s('Club')) && !chezElle(b, s(null)));
  assert.ok(chezElle({ nom: 'La BAM', ville: 'Metz' }, { lieu: 'LA BAM (Boîte à Musiques)', ville: 'Metz' }) && chezElle({ nom: 'Peacock', alias: ['Gotham'], ville: 'Luxembourg', pays: 'LU' }, { lieu: 'Gotham', ville: 'Luxembourg', pays: 'LU' }));
  const l = ['01', '02', '03'].map(j => ({ lieu: 'Terminus Club', ville: 'Pantin', dep: '93', debut: `2030-01-${j}T23:00`, styles: ['techno', 'autre'], precision: 'ville' }));
  assert.deepEqual(autresSalles(l, []).map(x => [x.nom, x.genre, x.l.length, x.classe.styles]), [['Terminus Club', 'soirees', 3, ['techno']]]);
  assert.equal(autresSalles(l.slice(0, 2), []).length, 0);
  assert.equal(autresSalles(l, [{ nom: 'Terminus', ville: 'Pantin' }]).length, 0, 'déjà dans l’annuaire');
});

test('programmes des boîtes : JSON-LD de la page, seulement les soirées électro, style de la maison dit comme tel', () => {
  const html = `<script type="application/ld+json">{"@type":"ItemList","itemListElement":[{"item":{"@type":"MusicEvent","name":"Klubnacht w/ Surgeon &amp; Lena","startDate":"2030-01-19T22:00:00Z","endDate":"2030-01-20T07:00:00+01:00","url":"/events/klubnacht","performer":[{"name":"Surgeon"}],"offers":{"price":"18.50","priceCurrency":"EUR","availability":"https://schema.org/SoldOut","url":"https://shop.example/123"},"location":{"name":"Club X"}}},{"item":{"@type":"Event","name":"Flohmarkt","startDate":"2030-01-20"}},{"item":{"@type":"Event","name":"Indie Rock Night","startDate":"2030-01-21"}},{"item":{"@type":"Event","name":"Passé","startDate":"2020-01-21"}}]}</script>`;
  const l = evenements(html, 'https://club.example/programm');
  assert.deepEqual(l.map(e => [e.nom, e.debut, e.fin, e.url]), [['Klubnacht w/ Surgeon & Lena', '2030-01-19T23:00', '2030-01-20T07:00', 'https://club.example/events/klubnacht'], ['Flohmarkt', '2030-01-20', null, 'https://club.example/programm'], ['Indie Rock Night', '2030-01-21', null, 'https://club.example/programm']]);
  const club = { nom: 'Club X', ville: 'Cologne', pays: 'DE', genre: 'club', styles: ['techno', 'house'] }, f = l.map(e => programme(e, club)).filter(Boolean);
  assert.deepEqual(f.map(x => [x.nom, x.styles, x.deduit, x.statut, x.prix, x.lieu, x.billetterie]), [['Klubnacht w/ Surgeon & Lena', ['techno', 'autre'], 'le club', 'complet', 'À partir de 18,50 €', 'Club X', 'https://shop.example/123']]);
  assert.equal(l.map(e => programme(e, { ...club, genre: 'soirees' })).filter(Boolean).length, 0, 'salle généraliste : il faut un style écrit');
  assert.deepEqual([dateLocale('2030-07-19T21:00:00Z'), dateLocale('2030-07-19 23:00:00'), dateLocale('2030-07-19T00:00:00'), dateLocale('19.07.2030')], ['2030-07-19T23:00', '2030-07-19T23:00', '2030-07-19', null]);
});

test('date écrite en toutes lettres : quatre langues, et rien si le jour de la semaine ne tombe pas juste', () => {
  const le = new Date('2026-12-28T12:00:00Z'), jour = t => dateEcrite(t, le)?.jour ?? null;
  assert.deepEqual(['Freitag, 15. Januar 2027', 'Sa 16.01.27', 'samedi 16 janvier', 'Sat 16 January', 'zaterdag 16 januari 2027', '2027-02-05', 'Fr. 05.02.', 'March 5, 2027', 'Do 31.12.2026'].map(jour), ['2027-01-15', '2027-01-16', '2027-01-16', '2027-01-16', '2027-01-16', '2027-02-05', '2027-02-05', '2027-03-05', '2026-12-31']);
  assert.deepEqual(['Freitag, 16. Januar 2027', '16 janvier', 'depuis 2015', '31.12.2024', 'Mo 16.01.'].map(jour), [null, null, null, null, null]);
  assert.deepEqual([heuresEcrites(' 23:00 – 06:00'), heuresEcrites(' ab 23 uhr'), heuresEcrites(' doors 11 pm'), heuresEcrites(' floor 2'), heuresEcrites(' 13.03.2027 – 14.03.'), heuresEcrites(' 22.00 – 05.00 uhr'), heuresEcrites(' einlass 23.00 uhr')], [{ debut: '23:00', fin: '06:00' }, { debut: '23:00', fin: null }, { debut: '23:00', fin: null }, { debut: null, fin: null }, { debut: null, fin: null }, { debut: '22:00', fin: '05:00' }, { debut: '23:00', fin: null }]);
  const f = ficheEcrite('<header><h1>Menu</h1></header><main><h1>Klubnacht w/ Test</h1><p>Sa 16.01.2027</p><p>23:00 – 07:00</p></main>', texteHtml, le);
  assert.deepEqual([f.nom, f.debut, f.fin], ['Klubnacht w/ Test', '2027-01-16T23:00', '2027-01-17T07:00']);
});

test('soirée « en attente » : confirmée seulement si le nom est écrit à côté de sa date', () => {
  const loin = '<p>Rien ce soir</p>'.repeat(60), e = { nom: 'Rave Kollektiv Nacht', debut: '2030-01-19T23:00', attente: true };
  assert.ok(confirme(`<h2>19.01.2030</h2><h3>Rave Kollektiv Nacht</h3>${loin}<h2>26.01.2030</h2><h3>Schlagerparty</h3>`, e));
  assert.equal(confirme(`<h2>19.01.2030</h2><h3>Schlagerparty</h3>${loin}<h2>26.01.2030</h2><h3>Rave Kollektiv Nacht</h3>`, e), null, 'le nom est à une autre date');
  assert.ok(confirme(`<h2>19.01.2030</h2><h3>Schlagerparty</h3>${loin}<h2>26.01.2030</h2><h3>Rave Kollektiv Nacht</h3>`, { ...e, attente: false }), 'relevée à la main : le nom et la date sur la page suffisent');
  assert.ok(confirme(`<li><time datetime="2030-01-19">Sa</time><b>Rave Kollektiv</b></li>${loin}`, e));
});

test('doublons : même page lue par deux chemins, même nom au même endroit ; deux boîtes ne se mélangent pas', () => {
  const f = (src, nom, plus) => ({ src, nom, debut: '2030-01-19T23:00', lieu: 'Macadam', ville: 'Nantes', lat: 47.2, lon: -1.6, precision: 'exact', styles: ['techno'], lineup: [], orga: [], source: { nom: src, url: 'https://club.example/agenda/luz-kale' }, vu: '2030-01-01T00:00:00Z', ...plus });
  assert.equal(fusionne([f('manuel', 'Luz, Kale'), f('boites', 'GORGEOUS')]).length, 1, 'même page de soirée');
  const programme = { source: { nom: 'x', url: 'https://club.example/agenda' } };
  assert.equal(fusionne([f('manuel', 'Luz, Kale', programme), f('manuel', 'Zed', { ...programme, debut: '2030-01-19T14:00' }), f('boites', 'GORGEOUS', programme)]).length, 3, 'une page de programme ne prouve rien');
  assert.equal(fusionne([f('manuel', 'I am Techno', programme), f('boites', 'I am Techno', { source: { nom: 'x', url: 'https://autre.example/' } })]).length, 1, 'même nom, même salle');
  const ailleurs = { lieu: 'Tresor', lat: 47.25, lon: -1.5, source: { nom: 'x', url: 'https://tresor.example/' } };
  assert.equal(fusionne([f('manuel', 'Klubnacht'), f('boites', 'Klubnacht', ailleurs)]).length, 2, 'deux « Klubnacht » le même soir');
  assert.equal(fusionne([f('manuel', 'NTO Live'), f('boites', 'NTO after-show', ailleurs)]).length, 2, 'le concert et son after');
  const autre = { source: { nom: 'x', url: 'https://autre.example/' } };
  assert.equal(fusionne([f('boites', 'RAVEINDUSTRY', { lieu: 'Stollen 134' }), f('stagedates', 'RAVE INDUSTRY', { lieu: 'Stollen134', debut: '2030-01-19T23:30', ...autre })]).length, 1, 'mêmes noms à un espace près');
  assert.equal(fusionne([f('harderstylemap', 'NYE Rave FCK'), f('stagedates', 'NYE RAVE / 2 FLOORS / 11 ACTS / Hardtekk', autre)]).length, 1, 'un nom qui ne dit rien, même heure et même salle');
  const jardin = { lieu: 'Jugendpark', precision: 'ville', ...programme };
  assert.equal(fusionne([f('manuel', 'PollerWiesen Opening', jardin), f('boites', 'PollerWiesen Opening Day', { suppose: true, source: { nom: 'x', url: 'https://autre.example/' } })])[0].lieu, 'Jugendpark', 'la salle supposée par le robot ne l’emporte pas');
});

test('programmes des boîtes : titres propres, faux « Z », expositions et salles généralistes', () => {
  const noms = (l) => nettoieNoms(l.map(([nom, titre]) => ({ nom, titre }))).map(f => f.nom);
  assert.deepEqual(noms([['Fr 08/01', 'Forward – Tanzhaus West'], ['Sa 09/01', 'Apex – Tanzhaus West'], ['Fr 15/01', 'Hard Bock Drauf – Tanzhaus West']]), ['Forward', 'Apex', 'Hard Bock Drauf']);
  assert.deepEqual(noms([['Ignez, Amotik - Live from Mia Mao', null], ['PARADOX : Kölsch - Live from Mia Mao', null], ['Orka - Live from Mia Mao', null]]), ['Ignez, Amotik', 'PARADOX : Kölsch', 'Orka']);
  const l = evenements('<script type="application/ld+json">[{"@type":"Event","name":"Klubnacht","startDate":"2030-01-08T23:00:00+00:00","endDate":"2030-01-09T06:00:00+00:00"},{"@type":"Event","name":"Obsession","startDate":"2030-01-16T23:00:00Z"}]</script>', 'https://club.example/');
  assert.deepEqual(droitHoraire(l).map(e => [e.debut, e.fin]), [['2030-01-08T23:00', '2030-01-09T06:00'], ['2030-01-16T23:00', null]]);
  const bon = evenements('<script type="application/ld+json">[{"@type":"Event","name":"A","startDate":"2030-01-08T22:00:00Z"},{"@type":"Event","name":"B","startDate":"2030-01-09T22:00:00Z"},{"@type":"Event","name":"C","startDate":"2030-01-16T23:00:00Z"}]</script>', 'https://club.example/');
  assert.deepEqual(droitHoraire(bon).map(e => e.debut), ['2030-01-08T23:00', '2030-01-09T23:00', '2030-01-17']);
  const expo = Array.from({ length: 8 }, (_, i) => ({ nom: 'Space Discovery', debut: `2030-01-0${i + 1}T10:00` })), nuits = Array.from({ length: 8 }, (_, i) => ({ nom: 'Klubnacht', debut: `2030-01-0${i + 1}T23:59` }));
  assert.deepEqual([...new Set(sansAttractions([...expo, ...nuits]).map(e => e.nom))], ['Klubnacht']);
  const e = (nom, texte = '', debut = '2030-01-05T23:00') => ({ nom, texte, debut, fin: null, lieu: null, lineup: [], url: 'https://club.example/x' }), salle = { nom: 'Nachtwerk', ville: 'Karlsruhe', pays: 'DE', genre: 'soirees', styles: ['techno'] }, club = { ...salle, genre: 'club' };
  assert.equal(programme(e('80er / 90er & Party Power', 'Floor 2: Techno und Trance'), salle), null);
  assert.ok(programme(e('Trance Classics', '90er Techno und Trance'), salle));
  assert.equal(programme(e('Criminal Minds Exhibition'), club), null);
  assert.equal(programme(e('Führung durch das Haus', '', '2030-01-05T10:00'), club), null);
  assert.equal(programme(e('31/12 | NEW YEARS EVE — Nachtwerk'), club).nom, 'NEW YEARS EVE');
  const deux = programme(e('09.01.27 AFTER O’CLOCK : EG'), club); assert.equal(deux.nom, 'AFTER O’CLOCK : EG');
});

test('Programmes en texte : heure étiquetée loin de la date, plage avant la date, nom caché derrière une date', async () => {
  const { ficheEcrite, heuresNommees, nettoieNoms } = await import('./date-ecrite.mjs'), { texteHtml } = await import('./outils.mjs'), ref = new Date('2026-12-28T12:00Z');
  assert.deepEqual(heuresNommees('Einlass: 21:00 Uhr Beginn: 22:00 Uhr Ende: 03:00 Uhr'), { debut: '22:00', fin: '03:00' });
  assert.deepEqual(heuresNommees('Doors: 23:00h, am 13.03. geht es weiter'), { debut: '23:00', fin: null });
  assert.deepEqual(heuresNommees('Start 13.03.2027'), { debut: null, fin: null });
  const loin = ficheEcrite(`<h1>Electrolegacy</h1><p>Sa 09.01.2027</p><p>${'Die Rave-Community feiert ein Comeback. '.repeat(6)}</p><p>Beginn: 22:00 Uhr</p>`, texteHtml, ref);
  assert.equal(loin.debut, '2027-01-09T22:00');
  const avant = ficheEcrite('<h1>club</h1><p>23:00 — 05:00 13 / 17 € réserver samedi 9 janvier Cinthie</p>', texteHtml, ref);
  assert.equal(avant.debut, '2027-01-09T23:00'); assert.equal(avant.fin, '2027-01-10T05:00');
  assert.deepEqual(nettoieNoms([{ nom: 'Sa 09/01', titre: 'Tanzhaus West', texte: 'Sa 09/01 RAWK tba. Ab 23 Uhr 09/01 Sa RAWK tba.' }, { nom: 'Sa 20/02', titre: 'Tanzhaus West', texte: 'Sa 20/02 COLOURS mit Mark Dekoda Ab 22 Uhr' }, { nom: 'Fr 29/01', titre: 'Tanzhaus West', texte: 'Fr 29/01 APEX tba. Ab 23 Uhr' }]).map(f => f.nom), ['RAWK', 'COLOURS mit Mark Dekoda', 'APEX']);
});

test('programmes des boîtes : « vérifié le » donne le jour où la page a été lue, pas celui du passage', async () => {
  const { default: source } = await import('./sources/boites.mjs'), b = { nom: 'Silo', ville: 'Louvain', pays: 'BE', genre: 'club', styles: ['techno'], site: 'https://silo.example/agenda' }, annuaire = [b, { ...b, nom: 'Hangar', site: 'https://hangar.example/' }];
  const e = (nom, plus) => ({ nom, debut: '2030-01-19T23:00', fin: null, lineup: [], texte: 'techno', url: 'https://silo.example/' + nom, ...plus });
  const vus = pages => source.traduis({ annuaire, pages }).map(f => [f.nom, +new Date(f.vu)]);
  assert.deepEqual(vus({ 'https://silo.example/agenda': { moyen: 'JSON-LD', essai: 9000, lu: 3000, souci: 'en panne', evenements: [e('Un')] }, 'https://hangar.example/': { moyen: 'fiches', essai: 9000, lu: 9000, evenements: [e('Deux', { lu: 4000 })] } }), [['Un', 3000], ['Deux', 4000]]);
  assert.deepEqual(vus({ 'https://silo.example/agenda': { moyen: 'JSON-LD', essai: 9000, evenements: [e('Trois')] } }), [['Trois', 9000]], 'cache d’avant ce changement');
});

test('stagedates : adresses, tri, noms raccourcis, seulement les soirées techno des pays de la carte', async () => {
  const { ficheStagedates, parleTechno, traduis } = await import('./sources/stagedates.mjs'), { evenement } = await import('./sources/boites.mjs');
  assert.deepEqual(ficheStagedates('https://stagedates.com/events/strezzkidz-pres-new-year-rave-sky-club-leipzig-20270109-uyqDt'), { mots: 'strezzkidz pres new year rave sky club leipzig', jour: '2027-01-09', code: 'uyqDt' });
  assert.equal(ficheStagedates('https://stagedates.com/about'), null);
  assert.ok(parleTechno('strezzkidz pres new year rave')); assert.ok(parleTechno('hardtekk nacht')); assert.ok(!parleTechno('weinprobe im keller'));
  const e = (x, p = {}) => evenement({ '@type': 'Event', name: 'TEKKOVER Vol.6', startDate: '2027-02-26T21:00:00.000Z', endDate: '2027-02-27T05:00:00.000Z', location: { name: 'ROOF175', address: { streetAddress: 'Rheinallee 175', postalCode: '55120', addressLocality: 'Mainz', addressCountry: 'DE', ...p } }, offers: { price: 23, priceCurrency: 'EUR' }, description: 'Hardtekk bis morgens', ...x }, 'https://stagedates.com/events/x-20270226-AbCdE');
  const s = traduis(e({}), { nom: 'Geballerrave' });
  assert.equal(s.debut, '2027-02-26T22:00'); assert.equal(s.ville, 'Mainz'); assert.deepEqual(s.styles, ['tekno']); assert.deepEqual(s.orga, ['Geballerrave']); assert.equal(s.prix, 'À partir de 23 €');
  assert.equal(traduis(e({}, { addressLocality: 'Lech', addressCountry: 'AT' }), {}), null);           // l'Autriche n'est pas sur la carte
  assert.equal(traduis(e({ name: 'Weinprobe', description: 'Riesling und Käse' }), {}), null);
  assert.equal(traduis(e({ name: 'NYE RAVE / 2 FLOORS / 11 ACTS / Hardtekk / Tekk | 31.12.' }), {}).nom, 'NYE RAVE');
  assert.equal(traduis(e({ name: 'FORWARD #1/2027 | ROOF175 Mainz' }), {}).nom, 'FORWARD #1/2027'); assert.equal(traduis(e({ name: 'TEKK JAHRESTICKET 2027' }), {}), null);
  assert.equal(traduis(e({ name: '▬ DECLINE B-DAY ▬', description: 'Tekk' }), {}).nom, 'DECLINE B-DAY');
  // Une soirée renommée change d'adresse mais garde son code ; une soirée sortie du plan du site est à rouvrir, et sa date de vérification n'avance plus.
  const { absentes, default: source } = await import('./sources/stagedates.mjs'), u = n => `https://stagedates.com/events/${n}`, page = (nom, plus) => ({ essai: 1000, v: 1, evenements: [e({ name: nom })], ...plus });
  const pages = { [u('ancien-nom-20270205-AAAAA')]: page('A'), [u('retiree-20270305-BBBBB')]: page('B'), [u('revenue-20270306-CCCCC')]: page('C', { absente: true }), [u('rien-20270307-DDDDD')]: { essai: 1000, v: 1, rien: true }, plan: 5000 };
  assert.deepEqual(absentes(pages, new Map([['AAAAA', u('nouveau-nom-20270205-AAAAA')], ['CCCCC', u('revenue-20270306-CCCCC')]])), [u('retiree-20270305-BBBBB')]);
  assert.deepEqual(Object.values(pages).map(p => p.absente), [undefined, true, undefined, undefined, undefined]);
  assert.deepEqual(source.traduis(pages).map(f => +new Date(f.vu)), [5000, 1000, 5000]);
});

test('Sites qui ont dit non : le robot n’y va jamais, et une page de contrôle est un refus', async () => {
  const { sansRobot, telecharge, verifieRobots, Refus } = await import('./outils.mjs'), vrai = globalThis.fetch;
  assert.ok(sansRobot('ellennoir.ticket.io')); assert.ok(sansRobot('ra.co')); assert.equal(sansRobot('weticket.io'), null); assert.equal(sansRobot('stagedates.com'), null);
  let appels = 0; globalThis.fetch = async () => { appels++; return new Response('<title>Security check</title>', { status: 200 }); };
  try {
    await assert.rejects(verifieRobots('https://ellennoir.ticket.io/'), Refus); assert.equal(appels, 0, 'aucune demande envoyée');
    await assert.rejects(telecharge('https://controle.example/', { type: 'texte', essais: 1, pause: 0 }), Refus);
    globalThis.fetch = async () => new Response('<title>One moment, please...</title>', { status: 200 });
    await assert.rejects(telecharge('https://attente.example/', { type: 'texte', essais: 1, pause: 0 }), Refus);
    globalThis.fetch = async () => new Response('<title>One Moment in Time : soirée techno</title>', { status: 200 });
    assert.match(await telecharge('https://normale.example/', { type: 'texte', essais: 1, pause: 0 }), /One Moment in Time/);
  } finally { globalThis.fetch = vrai; }
});

test('Boîtes : noms à écarter (« sauf ») et ce que la page doit dire (« seulement »)', async () => {
  const { trie } = await import('./sources/boites.mjs'), b = { genre: 'club', styles: ['techno'] }, e = (nom, texte = '') => ({ nom, texte, debut: '2027-01-14T23:00' });
  assert.ok(trie(e('Mad Katz'), { ...b, sauf: '^sync hive' })); assert.equal(trie(e('Sync@Hive'), { ...b, sauf: '^sync hive' }), null);
  assert.ok(trie(e('OBS’SESSION', 'Organisé par : Le Zoo'), { ...b, seulement: 'organise par le zoo' })); assert.equal(trie(e('OBSCURA', 'Organisé par : PTR'), { ...b, seulement: 'organise par le zoo' }), null);
});

test('Pages par ville : sources citées avec de vrais liens, rien de cassé, plan du site complet', async () => {
  const { pages, aVille, deVille, adresseVille, SITE } = await import('./pages.mjs');
  assert.equal(aVille('Metz'), 'à Metz'); assert.equal(aVille('Le Mans'), 'au Mans'); assert.equal(aVille('La Haye'), 'à La Haye');
  assert.equal(deVille('Épinal'), 'd\'Épinal'); assert.equal(deVille('Le Havre'), 'du Havre'); assert.equal(adresseVille('Fribourg-en-Brisgau'), 'fribourg-en-brisgau'); assert.equal(adresseVille('Épinal'), 'epinal');
  const villes = [{ nom: 'Metz', pays: 'FR', lat: 49.12, lon: 6.176, hab: 120 }, { nom: 'Paris', pays: 'FR', lat: 48.859, lon: 2.347, hab: 2100 }, { nom: 'Versailles', pays: 'FR', lat: 48.804, lon: 2.13, hab: 85 }, { nom: 'Brest', pays: 'FR', lat: 48.39, lon: -4.486, hab: 140 }];
  const dans = j => new Date(Date.now() + j * 864e5).toISOString().slice(0, 10) + 'T23:00', soiree = (i, v, plus = {}) => ({ id: `s${i}`, nom: `Soirée ${i}`, debut: dans(10 + i), ville: v.nom, lat: v.lat, lon: v.lon, styles: ['techno'], sources: [{ nom: 'RaveParty.fr', url: `https://www.raveparty.fr/soiree/${i}`, vu: '2026-12-29T12:00:00Z' }], ...plus });
  const soirees = [...Array(6)].map((_, i) => soiree(i, villes[1])).concat([soiree(20, villes[0], { nom: '<script>alert(1)</script> & Co', pays: 'LU', ville: 'Luxembourg', lieu: 'Ground', lineup: ['A', 'B'], sources: [{ nom: 'Oazis', url: 'https://oazis.app/evenements/hardbounce', vu: '2026-12-29T12:00:00Z' }] }), soiree(30, villes[3])]);
  const p = pages({ soirees, villes, boites: [{ nom: 'Le Club', ville: 'Metz', lat: 49.12, lon: 6.18, genre: 'club', site: 'https://club.example/' }], genere: new Date().toISOString() });
  assert.ok(p.has('soirees/metz/index.html'), 'le coin a toujours sa page'); assert.ok(p.has('soirees/paris/index.html')); assert.ok(!p.has('soirees/versailles/index.html'), 'pas deux fois la même page'); assert.ok(!p.has('soirees/brest/index.html'), 'une seule soirée : pas de page');
  const metz = p.get('soirees/metz/index.html');
  assert.ok(metz.includes('Source\u00a0: <a href="https://oazis.app/evenements/hardbounce">Oazis</a>')); assert.ok(metz.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; Co')); assert.ok(!/<script/.test(metz)); assert.ok(metz.includes('href="https://club.example/"'));
  assert.ok(p.get('soirees/paris/index.html').includes('<a href="https://www.raveparty.fr/soiree/0">RaveParty.fr</a>'));
  for (const [f, t] of p) { assert.ok(!/nofollow|noindex|undefined|NaN/.test(t), f); if (f.endsWith('.html')) assert.ok(t.includes(`<link rel="canonical" href="${SITE}${f.replace('index.html', '')}">`), f); }
  const plan = p.get('sitemap.xml'); for (const f of p.keys()) if (f.startsWith('soirees/')) assert.ok(plan.includes(`<loc>${SITE}${f.replace('index.html', '')}</loc>`), f);
});

test('L’appli est ouverte à Google et mène aux pages par ville', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(!/noindex/.test(html)); assert.ok(html.includes('<link rel="canonical" href="https://tokyoto57.github.io/carte-techno/">')); assert.ok(html.includes('href="soirees/"')); assert.ok(html.includes('href="mentions/"'));
});

test('Oazis : seulement ce que dit l’accord, un passage par jour, 5 secondes au moins entre deux pages', async () => {
  const o = await import('./sources/oazis.mjs'), { default: oazis, REGLE, annoncees, liensPrincipaux, passe, lisAdresse, motsDuStyle, nomEtLineup, nomSalle, numeroMois } = o;
  assert.ok(REGLE.pause >= 5000); assert.ok(REGLE.entrePassages >= 20 * 36e5);
  assert.deepEqual(['Hornstrasse 85; 50825 Cologne; Germany', '48 rue de hollerich 1740 Luxembourg', 'Rembrandtplein 17, 1017 CT Amsterdam', 'Siegburger Straße 110, 50679 Köln, Deutschland, Cologne', 'Cologne, Deutschland', '19 rue du Ban de la Roche, 67000, Strasbourg'].map(t => Object.values(lisAdresse(t))),
    [['Cologne', 'Hornstrasse 85, 50825 Cologne'], ['Luxembourg', '48 rue de hollerich, 1740 Luxembourg'], ['Amsterdam', 'Rembrandtplein 17, 1017 CT Amsterdam'], ['Köln', 'Siegburger Straße 110, 50679 Köln'], [null, null], ['Strasbourg', '19 rue du Ban de la Roche, 67000 Strasbourg']]);
  assert.deepEqual(['TBA - Kloster Heilig Kreuz, 50674 Köln', 'Siegburger Straße 110, 50679 Köln, Germany', 'TBA', 'Helios 37', 'Odonien', null].map(nomSalle), ['Kloster Heilig Kreuz', null, null, 'Helios 37', 'Odonien', null]);
  assert.deepEqual(nomEtLineup('LICHTBLICK IN ODONIEN — LUIGI MADONNA + A.D.H.S. + KOS:MO + SURPRISE ACT'), { nom: 'LICHTBLICK IN ODONIEN', lineup: ['LUIGI MADONNA', 'A.D.H.S.', 'KOS:MO'] });
  assert.deepEqual(nomEtLineup('NYE 9+ h Rave, with ALBI X, Sandilé, DJ ASS TITS, DJ Brom'), { nom: 'NYE 9+ h Rave', lineup: ['ALBI X', 'Sandilé', 'DJ ASS TITS', 'DJ Brom'] });
  assert.deepEqual(['TECHNOHEADZ - First Rave of the Year', 'Klubnacht with EPHIE, Estella Boersma, Krackk'].map(n => nomEtLineup(n).lineup), [[], []]);   // pas une vraie liste : on laisse le nom entier
  assert.equal(motsDuStyle('Nuit club hard techno avec WILDERÍCH au Ground, trance et house'), 'club hard techno | trance | house');
  assert.deepEqual(['janvier-2027', 'aout-2027', 'nouvel-an'].map(numeroMois), ['2027-01', '2027-08', null]);

  // Un petit Oazis de papier : une grande ville, une petite sans données structurées, une rangée sous un autre nom.
  const jour = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), mois = d => ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'][+d.slice(5, 7) - 1] + '-' + d.slice(0, 4);
  const ev = (nom, slug, d, plus = {}) => ({ '@type': 'MusicEvent', name: nom, startDate: d.length > 10 ? `${d}:00+01:00` : d, url: `https://oazis.app/evenements/${slug}`, description: 'Une nuit techno, phrase écrite par le site', image: ['https://oazis.app/x.jpg'],
    location: { '@type': 'Place', name: 'Odonien', address: { streetAddress: 'Hornstrasse 85; 50825 Cologne; Germany', addressCountry: 'DE' }, geo: { latitude: 50.95515, longitude: 6.93987 } }, offers: { url: 'https://ra.co/events/2522722', price: '15', priceCurrency: 'EUR' }, organizer: { name: 'Odonien' }, ...plus });
  const ld = x => `<script type="application/ld+json">${JSON.stringify(x)}</script>`, page = (l, total, reste = '') => `<html>${ld({ '@type': 'ItemList', numberOfItems: total, itemListElement: l.map((item, i) => ({ '@type': 'ListItem', position: i + 1, item })) })}${reste}</html>`;
  const a = ev('LICHTBLICK IN ODONIEN — LUIGI MADONNA + A.D.H.S. + KOS:MO', 'lichtblick', jour(40), { offers: { url: 'https://www.instagram.com/p/DgV/' } }), b = ev('The last rave at Odonien', 'last-rave', `${jour(40)}T23:00`);
  const c = ev('Zeus', 'zeus', `${jour(80)}T22:00`, { description: '', offers: { url: 'https://shop.example/zeus' }, location: { name: 'Bootshaus', address: { streetAddress: 'Auenweg 173; 51063 Cologne; Germany', addressCountry: 'DE' }, geo: { latitude: 50.9467, longitude: 6.9735 } } });
  const loin = ev('Techno in Chicago', 'chicago', `${jour(41)}T23:00`, { location: { name: 'Smartbar', address: { streetAddress: 'Clark St', addressCountry: 'US' } } });
  const nto = ev('NTO', 'nto-metz', `${jour(31)}T20:00`, { location: { name: 'LA BAM', address: { streetAddress: '20 boulevard d’Alsace 57070 Metz', addressCountry: 'FR' }, geo: { latitude: 49.1, longitude: 6.22 } }, performer: [{ name: 'NTO' }] });
  const fuse = ev('Fuse', 'fuse', `${jour(20)}T23:00`, { location: { name: 'Fuse', address: { streetAddress: 'Rue Blaes 208, 1000 Brussels', addressCountry: 'BE' }, geo: { latitude: 50.837, longitude: 4.345 } } });
  const petite = (n, liens) => `<h2>Musique</h2><h1>Techno à Metz</h1><h2 class="x">Les événements — <span>techno à Metz</span></h2><h3>Plus tard</h3>${liens.map(x => `<a href="/evenements/${x}">x</a><a href="/evenements/${x}?de=liste">x</a>`).join('')}<h2>À voir aussi à Metz</h2><a href="/evenements/loto-du-village">x</a><h2>Techno dans d’autres villes</h2><a href="/evenements/loin">x</a>${ld({ '@type': 'FAQPage', mainEntity: [{ '@type': 'Question', acceptedAnswer: { '@type': 'Answer', text: `${n} à venir sur Oazis.` } }] })}`;
  assert.deepEqual(liensPrincipaux(petite(1, ['nto-metz'])), ['https://oazis.app/evenements/nto-metz']); assert.equal(annoncees(petite(1, [])), 1); assert.equal(annoncees(page([a], 53)), 53);
  const site = {
    '/robots.txt': 'User-Agent: *\nAllow: /\nDisallow: /api/\nCrawl-delay: 5', '/sorties/metz/techno': petite(1, ['nto-metz']), '/evenements/nto-metz': page([nto], 1),
    '/sorties/cologne/techno': page([a, b, loin], 4, `<a href="/sorties/cologne/techno/${mois(jour(1))}">x</a><a href="/sorties/cologne/techno/${mois(jour(80))}">y</a>`), [`/sorties/cologne/techno/${mois(jour(80))}`]: page([c], 1),
    '/sorties/brussels/techno': petite(0, []), '/sorties/bruxelles/techno': page([fuse], 1),
    '/evenements/lichtblick': page([a], 1), '/evenements/last-rave': ld({ ...b, performer: [{ name: 'Luigi Madonna' }, { name: 'A.D.H.S.' }] }), '/evenements/zeus': page([c], 1), '/evenements/fuse': page([fuse], 1),
  };
  const vrai = globalThis.fetch, declencheur = process.env.GITHUB_EVENT_NAME, dire = console.log, vues = [], controles = new Set(), vite = { pause: 0, repos: 0, budget: 6e4 };
  globalThis.fetch = async u => {
    const x = new URL(u); if (x.host !== 'oazis.app') return new Response('[]');
    vues.push(x.pathname); if (controles.has(x.pathname)) return new Response('Vercel Security Checkpoint', { status: 403, headers: { 'x-vercel-mitigated': 'challenge' } });
    return x.pathname in site ? new Response(site[x.pathname]) : new Response('', { status: 404 });
  };
  console.log = () => {};
  try {
    const pages = await passe({}, vite), v = pages.villes.l;
    assert.ok(!vues.some(x => /sitemap|chicago|loto|loin/.test(x)), vues.join(' ')); assert.equal(new Set(vues).size, vues.length, 'aucune page demandée deux fois'); assert.equal(vues[1], '/sorties/metz/techno'); assert.equal(vues[2], '/evenements/nto-metz');
    if (mois(jour(1)) !== mois(jour(40))) assert.ok(!vues.includes(`/sorties/cologne/techno/${mois(jour(1))}`), 'un mois déjà couvert par la page de la ville n’est pas rouvert');
    assert.deepEqual([v.cologne.nb, v.cologne.lues, v.metz.nb, v.metz.lues, v.brussels.slug, v.brussels.nb, v.nancy.absente], [4, 4, 1, 1, 'bruxelles', 1, true]);
    assert.ok(!/phrase écrite|x\.jpg|ra\.co|shop\.example|instagram|organizer/.test(JSON.stringify(pages)), 'ni texte, ni image, ni lien de billetterie gardés');
    const l = await oazis.traduis(pages), nuit1 = l.find(f => f.debut.startsWith(jour(40))), zeus = l.find(f => f.nom === 'Zeus');
    assert.deepEqual(l.map(f => f.nom).sort(), ['Fuse', 'NTO', 'The last rave at Odonien', 'Zeus'], 'la même nuit dans la même salle ne compte qu’une fois, Chicago n’est pas sur la carte');
    assert.deepEqual([nuit1.nom, nuit1.debut, nuit1.lieu, nuit1.ville, nuit1.adresse, nuit1.prix, nuit1.lineup, nuit1.styles, nuit1.deduit, nuit1.billetterie, nuit1.ticket, nuit1.precision], ['The last rave at Odonien', `${jour(40)}T23:00`, 'Odonien', 'Cologne', 'Hornstrasse 85, 50825 Cologne', 'À partir de 15 €', ['Luigi Madonna', 'A.D.H.S.'], ['techno'], undefined, null, true, 'exact']);
    assert.deepEqual([zeus.styles, zeus.deduit, zeus.source], [['techno'], 'le classement d’Oazis', { nom: 'Oazis', url: 'https://oazis.app/evenements/zeus' }]);
    assert.deepEqual([oazis.luLe(pages), oazis.souci(pages)], [pages.passage.le, null]);

    // Une seule fois par jour, et jamais à cause d'une mise à jour du code.
    vues.length = 0; assert.equal(await oazis.lis(pages), pages);
    process.env.GITHUB_EVENT_NAME = 'push'; const vieux = { ...pages, passage: { ...pages.passage, le: Date.now() - 22 * 36e5 } }; assert.equal(await oazis.lis(vieux), vieux); assert.equal(vues.length, 0);

    // Le lendemain, une soirée a disparu de la page de sa ville : sa propre page tranche. Les villes sans page ne sont pas redemandées.
    for (const x of Object.values(v)) x.lu -= 864e5; for (const p of Object.values(pages)) if (p.vu) p.vu -= 864e5;
    site['/sorties/cologne/techno'] = page([b], 1); delete site['/evenements/zeus'];
    const demain = await passe(pages, vite); assert.ok(!demain['https://oazis.app/evenements/zeus']); assert.equal(demain['https://oazis.app/evenements/last-rave'].e.lineup.length, 2, 'le line-up déjà lu reste'); assert.ok(!vues.includes('/sorties/nancy/techno')); assert.ok(vues.includes('/evenements/zeus'));

    // Une vérification anti-robot : la page est laissée de côté. À la deuxième, on arrête, et ce qui a été lu reste.
    vues.length = 0; controles.add('/sorties/metz/techno'); const un = await passe({}, vite); assert.deepEqual(un.passage.refusees, ['/sorties/metz/techno']); assert.ok(un.villes.l.cologne.lu); assert.equal(un.villes.l.metz.lu, undefined); assert.equal(vues.filter(x => x === '/sorties/metz/techno').length, 1);
    vues.length = 0; controles.add('/sorties/luxembourg/techno'); un.villes.l.luxembourg = { slug: 'luxembourg' }; const deux = await passe(un, vite); assert.equal(deux.passage.refusees.length, 2); assert.ok(deux.passage.arret); assert.equal(vues.at(-1), '/sorties/luxembourg/techno'); assert.ok(deux['https://oazis.app/evenements/last-rave']);
    assert.deepEqual([oazis.luLe(deux), oazis.souci(deux)], [un.passage.le, 'oazis.app demande une vérification anti-robot'], 'rien de lu : la date du dernier vrai passage reste, et l’appli le dit');

    // Le site ne répond plus : trois essais, puis on arrête.
    vues.length = 0; globalThis.fetch = async u => { if (new URL(u).host === 'oazis.app') vues.push(u); return new URL(u).host === 'oazis.app' ? new Response('', { status: 503 }) : new Response('[]'); };
    assert.ok((await passe({}, vite)).passage.arret); assert.equal(vues.length, 3);
  } finally { globalThis.fetch = vrai; console.log = dire; if (declencheur === undefined) delete process.env.GITHUB_EVENT_NAME; else process.env.GITHUB_EVENT_NAME = declencheur; }
});

test('Oazis et une autre source : une seule soirée, sources citées, et la billetterie passe par sa page', () => {
  const f = (src, plus) => ({ src, nom: 'x', debut: '2027-02-06T23:00', ville: 'Cologne', pays: 'DE', lieu: 'Odonien', lat: 50.95, lon: 6.94, precision: 'exact', styles: ['techno'], autres: [], lineup: [], orga: [], vu: '2027-01-01', source: { nom: src, url: `https://${src}.example/${plus.nom}` }, ...plus });
  const oazis = plus => f('oazis', { ticket: true, source: { nom: 'Oazis', url: 'https://oazis.app/evenements/y' }, ...plus });
  const [un, ...reste] = fusionne([f('manuel', { nom: 'HARDBOUNCE' }), oazis({ nom: 'Nuit au bord des rails', debut: '2027-02-06T22:00' })]);
  assert.equal(reste.length, 0); assert.deepEqual([un.nom, un.sources.map(s => s.nom), un.guichet], ['HARDBOUNCE', ['manuel', 'Oazis'], 'https://oazis.app/evenements/y']);
  assert.equal(fusionne([f('billetteries', { nom: 'HARDBOUNCE', billetterie: 'https://shop.example/1' }), oazis({ nom: 'Autre nom' })])[0].guichet, undefined, 'le lien direct vers la billetterie passe devant');
  // Même soir, même ville, mais pas la même soirée : deux lieux secrets, deux salles, ou deux horaires.
  assert.equal(fusionne([f('manuel', { nom: 'Alpha', lieu: 'Secret Warehouse', precision: 'ville' }), oazis({ nom: 'Beta', lieu: 'TBA - Secret Warehouse', precision: 'ville' })]).length, 2);
  assert.equal(fusionne([f('manuel', { nom: 'Alpha', lieu: 'Kulturzentrum Nord' }), oazis({ nom: 'Beta', lieu: 'Kulturzentrum Süd', lat: 50.9, lon: 6.8 })]).length, 2);
  assert.equal(fusionne([f('manuel', { nom: 'Concert de Gamma', debut: '2027-02-06T19:00' }), oazis({ nom: 'Delta' })]).length, 2);
});

test('RaveParty : le robot attend son fichier, sans rouvrir ses pages', async () => {
  const { verifieRobots, sansRobot } = await import('./outils.mjs'), vrai = globalThis.fetch; let appels = 0; globalThis.fetch = async () => { appels++; return new Response(''); };
  try { await assert.rejects(verifieRobots('https://www.raveparty.fr/pays/france'), e => /fichier que prépare RaveParty/.test(e.attente)); assert.equal(appels, 0); } finally { globalThis.fetch = vrai; }
  assert.ok(sansRobot('raveparty.fr'));
});

test('Le robot passe environ quatre fois par jour, même si GitHub saute des passages', async () => {
  const { cestLheure } = await import('./heure.mjs'), t = Date.parse('2026-12-29T12:00:00Z');
  assert.equal(cestLheure('schedule', '2026-12-29T08:00:00Z', t), false); assert.equal(cestLheure('schedule', '2026-12-29T06:30:00Z', t), true);
  assert.equal(cestLheure('relais', '2026-12-29T08:00:00Z', t), false); assert.equal(cestLheure('relais', '2026-12-29T06:55:00Z', t), true);
  assert.equal(cestLheure('schedule', null, t), true); assert.equal(cestLheure('push', '2026-12-29T11:59:00Z', t), true); assert.equal(cestLheure('workflow_dispatch', '2026-12-29T11:59:00Z', t), true);
});

test('Billetterie : une page de vente se reconnaît à son adresse, une liste ou un accueil non', async () => {
  const { estGuichet } = await import('./outils.mjs');
  for (const u of ['https://shotgun.live/en/events/ballroom-box3-hardbounce-to-hardtechno', 'https://shotgun.live/events/illusion-dijon-2027', 'https://shotgun.live/fr/festivals/dream-nation', 'https://bootshaus-club.ticket.io/KnUCYWCF/', 'https://shop.paylogic.com/eae469afaba045828526fe2a063d2e43',
    'https://www.eventbrite.de/e/aachen-calling-der-letzte-tanz-tickets-2006670907703?aff=x', 'https://shop.weeztix.com/b9958aaa-d020-4b37-81dd-c3d7f01f1662/tickets', 'https://paytix.lu/chrome-2027-or-into-the-future/', 'https://www.petzi.ch/en/events/64967-ebullition/', 'https://tickets.gashouder.nl/event/999999999-charlie-sparks-0f9uf4', 'https://dice.fm/event/2olevm-3672-techno']) assert.ok(estGuichet(u), u);
  for (const u of ['https://shotgun.live/en/cities/strasbourg', 'https://shotgun.live/fr/venues/illusion-rave', 'https://bootshaus.ticket.io', 'https://bootshaus.ticket.io/?lang=fr', 'https://agenda.paylogic.com/e869b4edb8bd4c3c8ea1b70a956e9143', 'https://www.eventbrite.de/d/germany--zweibrucken/techno-rave/', 'https://dice.fm/browse/paris/music/party/techno',
    'https://paytix.lu/', 'https://paytix.lu/my-account/', 'https://ra.co/events/2518454', 'https://www.ticketswap.fr/event/x/123', 'https://tickets.fuse.be/', 'https://tickets.nordstern.com/en', 'https://loveyourartist.com/en/events/freiburg', 'https://musikbunkeraachen.bigcartel.com', 'mailto:x@y.fr', null]) assert.ok(!estGuichet(u), String(u));
});

test('Billetterie : le bouton « Tickets » de la page officielle, s’il n’y en a qu’un', async () => {
  const { lienDeVente } = await import('./outils.mjs'), { sansBandeau } = await import('./sources/boites.mjs'), url = 'https://bootshaus.tv/events/280327-x';
  const page = (...l) => `<nav><a href="https://bootshaus.ticket.io"></a><a class="b" href="/tickets">Ticket-Shop</a></nav>${l.map(u => `<a target="_blank" href="${u}">Tickets</a>`).join('')}<a href='https://www.instagram.com/bootshaus'>Insta</a>`;
  assert.equal(lienDeVente(page('https://bootshaus-club.ticket.io/KnUCYWCF/'), url), 'https://bootshaus-club.ticket.io/KnUCYWCF/');
  assert.equal(lienDeVente(page('https://www.eventbrite.de/e/aachen-tickets-2006670907703?aff=ebdsshcopyurl&amp;utm-campaign=social'), url), 'https://www.eventbrite.de/e/aachen-tickets-2006670907703');
  assert.ok(lienDeVente(page('https://shotgun.live/fr/events/panic-in', 'https://shotgun.live/en/events/panic-in'), url), 'la même en deux langues');
  assert.equal(lienDeVente(page('https://shotgun.live/fr/events/panic-in', 'https://shotgun.live/fr/events/autre-soiree'), url), null, 'deux soirées en vente : on ne devine pas');
  assert.equal(lienDeVente(page(), url), null);
  const e = (debut, vente) => ({ l: [{ nom: debut, debut, vente }] }), f = sansBandeau({ a: e('2027-01-16', 'https://x.ticket.io/AAAAAA/'), b: e('2027-01-23', 'https://x.ticket.io/AAAAAA/'), c: e('2027-01-30', 'https://x.ticket.io/BBBBBB/') });
  assert.deepEqual(Object.values(f).map(x => x.l[0].vente), [undefined, undefined, 'https://x.ticket.io/BBBBBB/'], 'un bandeau sur tout le site n’est pas la place de chaque soirée');
  assert.equal(lienDeVente(page('https://dancefield-bh.ticket.io/6bUwVsqF/?_gl=1*c9b838*_ga*MTUz'), url), 'https://dancefield-bh.ticket.io/6bUwVsqF/');
  const boite = { nom: 'Bootshaus', ville: 'Cologne', pays: 'Allemagne', genre: 'club', styles: ['techno'] }, soiree = { nom: 'Kuko All Day Long', debut: '2027-01-01T14:00', fin: null, lieu: null, texte: '', lineup: [], prix: null, billetterie: null, statut: null, url: 'https://bootshaus.tv/events/010127-kuko-sold-out' };
  assert.equal(programme({ ...soiree, vente: 'https://x.ticket.io/CCCCCC/' }, boite).billetterie, 'https://x.ticket.io/CCCCCC/'); assert.equal(programme(soiree, boite).statut, 'complet');
  assert.equal(programme({ ...soiree, billetterie: 'https://dexittechno.ditix.shop/', vente: 'https://x.ticket.io/CCCCCC/' }, boite).billetterie, 'https://dexittechno.ditix.shop/', 'le lien écrit dans les données de la page passe avant');
});

test('Billetterie : une page officielle qui est déjà celle du vendeur devient le bouton « Billetterie »', () => {
  const f = (src, plus) => ({ src, vu: '2029-12-01T00:00:00Z', nom: 'CHROME', debut: '2030-12-31T23:00', fin: null, lieu: 'Peacock', ville: 'Luxembourg', pays: 'LU', lat: 49.6, lon: 6.1, precision: 'exact', styles: ['techno'], autres: [], lineup: [], orga: [], prix: null, billetterie: null, site: null, statut: null, source: { nom: src, url: `https://${src}.example/x` }, ...plus });
  const [a] = fusionne([f('manuel', { site: 'https://paytix.lu/chrome-2030/', source: { nom: 'paytix.lu', url: 'https://paytix.lu/chrome-2030/' } })]);
  assert.equal(a.billetterie, 'https://paytix.lu/chrome-2030/');
  const [b] = fusionne([f('manuel', { ticket: true, source: { nom: 'Shotgun', url: 'https://shotgun.live/fr/cities/nancy' } })]);
  assert.equal(b.billetterie, undefined); assert.equal(b.guichet, 'https://shotgun.live/fr/cities/nancy');
});

test('Deux passages du robot ne travaillent jamais en même temps, et un passage coincé dans la file ne bloque personne', async () => {
  const { place } = await import('./heure.mjs'), T = 'in_progress', p = (id, status, event = 'push') => ({ id, status, event });
  assert.equal(place(5, [p(5, T), p(4, 'completed')], 'push'), 'libre'); assert.equal(place(5, [], 'push'), 'libre');
  assert.equal(place(5, [p(5, T), p(4, 'queued'), p(6, 'queued')], 'push'), 'libre', 'coincés dans la file');
  assert.equal(place(5, [p(5, T), p(4, T)], 'push'), 'attends'); assert.equal(place(5, [p(4, T), p(5, T), p(6, T)], 'push'), 'remplacé');
  // Trois passages débloqués d'un coup : une mise à jour, une autre, un programmé. Un seul travaille à la fois, et la dernière mise à jour part toujours en ligne.
  const l = [p(63, T), p(64, T), p(65, T, 'schedule')];
  assert.deepEqual([place(63, l, 'push'), place(64, l, 'push'), place(65, l, 'schedule')], ['remplacé', 'attends', 'attends']);
  assert.equal(place(64, l.slice(1), 'push'), 'libre'); assert.equal(place(65, l.slice(2), 'schedule'), 'libre');
  assert.equal(place(63, [p(63, T, 'schedule'), p(64, T, 'workflow_dispatch')], 'schedule'), 'remplacé');
});

test('Oazis : jamais deux passages le même jour, même avec des mises à jour', async () => {
  const { permis } = await import('./sources/oazis.mjs'), t = Date.parse('2026-12-30T18:00:00Z'), il = h => ({ le: t - h * 36e5 });
  assert.equal(permis(undefined, 'push', t), true, 'premier passage');
  assert.equal(permis(il(19), 'schedule', t), false); assert.equal(permis(il(21), 'schedule', t), true); assert.equal(permis(il(21), 'workflow_dispatch', t), true);
  assert.equal(permis(il(21), 'push', t), false); assert.equal(permis(il(25), 'push', t), true);
});

test('Xceed : son API ouverte, seulement les faits, seulement l’électro', async () => {
  const { garde, traduis, style } = await import('./sources/xceed.mjs'), le = Date.parse('2027-01-16T22:00:00Z') / 1000, vu = '2026-12-29T16:00:00.000Z';
  const brute = { legacyId: 254410, name: 'BRAVE x MTW - 2027 OPENING | Sold out', slug: 'brave-x-mtw', startingTime: le, endingTime: le + 8 * 3600, about: 'un texte à ne pas reprendre', coverUrl: 'https://image.example/x.jpg',
    venue: { name: 'MTW', address: 'Nordring 131, 63067 Offenbach am Main', coordinates: { latitude: 50.108, longitude: 8.745 }, city: { name: 'Frankfurt', slug: 'frankfurt', country: { isoCode: 'DE' } } },
    musicGenres: [{ name: 'Hard Techno' }, { name: 'Trance' }], lineup: [{ name: '🔥 AVE' }, { name: 'more tba', isGeneric: true }] };
  const x = garde(brute); assert.ok(!/texte à ne pas|image/.test(JSON.stringify(x)), 'ni texte ni image');
  const f = await traduis(x, vu);
  assert.deepEqual([f.debut, f.fin, f.lieu, f.pays, f.styles, f.lineup, f.statut, f.prix], ['2027-01-16T23:00', '2027-01-17T07:00', 'MTW', 'DE', ['hard-techno', 'trance'], ['AVE'], 'complet', null]);
  assert.equal(f.source.url, 'https://xceed.me/fr/frankfurt/event/brave-x-mtw/254410'); assert.equal(f.billetterie, f.source.url); assert.ok(!/sold out/i.test(f.nom));
  assert.equal(garde({ ...brute, venue: { ...brute.venue, city: { name: 'Madrid', slug: 'madrid', country: { isoCode: 'ES' } } } }), null, 'hors des 6 pays');
  assert.equal(await traduis({ ...x, genres: ['Hip-hop/Rap'], nom: 'Stammtisch' }, vu), null); assert.equal(await traduis({ ...x, nom: 'Techno Quiz Night' }, vu), null); assert.equal(await traduis({ ...x, lieu: null, geo: null }, vu), null, 'on ne sait pas où');
  assert.equal(style({ genres: ['Reggaeton'], lieu: 'X' }, 'Fiesta'), null);
});

test('Clubs de Francfort : Silbergold, Robert Johnson et le collectif WE ARE ONE, lus chez eux', async () => {
  const s = await import('./sources/silbergold.mjs'), rj = await import('./sources/robertjohnson.mjs'), wao = await import('./sources/weareone.mjs'), { lisIcs } = await import('./sources/kulturs.mjs'), jour = new Date('2026-12-29T12:00:00Z');
  const nye = s.traduis('Do — 31.12. — 23:59 AQUARIUM SILVESTER', 'Achtung, Einlass ab 0:30 (am 01.01.) Techno Breaks Electro: Jenne, Gustav & Fred-D2000 (kein Vorverkauf) 12 Euro', jour);
  assert.deepEqual([nye.debut, nye.nom, nye.lineup, nye.prix, nye.styles], ['2027-01-01T00:30', 'AQUARIUM SILVESTER', ['Jenne', 'Gustav', 'Fred-D2000'], '12 €, sur place', ['techno', 'autre']]);
  const phantom = s.traduis('Fr — 08.01. — 23:59 PHANTOM FREQUENCIES', 'Techno Groove: Siinisteerrr, Tazman & POIZN 12 Euro — Studierende 7 Euro', jour);
  assert.deepEqual([phantom.debut, phantom.styles, phantom.prix], ['2027-01-08T23:59', ['techno', 'hard-groove'], '12 € (étudiants 7 €)']);
  assert.equal(s.traduis('Fr — 09.01. — 23:59 ZIMT', 'House: Tereza 12 Euro', jour), null, 'le 9 janvier 2027 est un samedi : la date ne colle pas'); assert.equal(s.traduis('Sa — 09.01. — 23:59 X', 'Hip Hop: DJ Y 12 Euro', jour), null); assert.equal(s.traduis('KONTAKT', 'Heiligkreuzgasse 22', jour), null);

  const n = rj.nuits('<p><strong>18/12</strong><br>SOLIS<br>Robert Johnson: Cosima / Malugi<br>MTW: Quelza</p><p>2027</p><p><strong>15/01</strong><br>Pressure Traxx / Arno / Cassy</p><p>Pas de photos</p><p><strong>19/02</strong><br>sunday service.: Kuyateh / Olga Korol – live</p>', '2026-12-28T10:00:00');
  assert.deepEqual(n.map(x => [x.jour, x.nom, x.lineup]), [['2026-12-18', 'SOLIS', ['Cosima', 'Malugi']], ['2027-01-15', 'Pressure Traxx', ['Arno', 'Cassy']], ['2027-02-19', 'sunday service.', ['Kuyateh', 'Olga Korol']]]);
  assert.equal(rj.traduis(n[1]).debut, '2027-01-15', 'l’heure n’est pas écrite : on ne l’invente pas'); assert.equal(rj.traduis(n[1]).deduit, 'le club');

  const ev = (debut, fin, nom, lieu, page) => `BEGIN:VEVENT\r\nDTSTART;TZID=Europe/Berlin:${debut}\r\n${fin ? `DTEND;TZID=Europe/Berlin:${fin}\r\n` : ''}SUMMARY:${nom}\r\nLOCATION:${lieu}\r\nURL:https://www.weareonekollektiv.de/events/${page}/\r\nEND:VEVENT\r\n`;
  const l = await wao.default.traduis(lisIcs(`BEGIN:VCALENDAR\r\n${ev('20270206T230000', '20270207T080000', 'WE ARE ONE x MTW - TITAN w/ AVE\\, OSTEKKE', 'MTW\\, Nordring 131\\, 63067 Offenbach am Main', '2027/titan')}${ev('20270106T210000', '', 'HARD FEIERABEND.', 'Pracht\\, Niddastraße 54\\, 60329 Frankfurt am Main', '2027/hf')}END:VCALENDAR`));
  assert.deepEqual(l.map(f => [f.nom, f.debut, f.fin, f.lieu, f.lineup, f.deduit]), [['WE ARE ONE x MTW - TITAN', '2027-02-06T23:00', '2027-02-07T08:00', 'MTW', ['AVE', 'OSTEKKE'], 'l’orga'], ['HARD FEIERABEND', '2027-01-06T21:00', null, 'Pracht', [], 'l’orga']]);
});

test('Salle généraliste : ses soirées régulières connues comptent, le reste de son programme non', async () => {
  const { trie } = await import('./sources/boites.mjs'), zoom = { nom: 'Zoom', genre: 'soirees', styles: ['hard techno'], series: { Heat: ['hard techno'], Cocoon: ['techno'] } }, e = nom => ({ nom, texte: '', lineup: [], debut: '2027-01-30' });
  assert.deepEqual(trie(e('WE ARE TOGETHER: HEAT X DJ TÖRKE'), zoom), { styles: ['hard-techno'], autres: [], deduit: 'les autres soirées Heat' });
  for (const nom of ['CASCADA', 'HEATHER NOVA', 'Ü40 PARTY', 'MUSICAL RAVE PARTY 100% Musical. 0% Techno.']) assert.equal(trie(e(nom), zoom), null, nom);
});

test('Doublons : un nom qui ne dit rien, une fiche sans heure, le même lien en deux langues ; et l’identifiant suit', async () => {
  const { sansRobot, cleBillet } = await import('./outils.mjs');
  const f = (src, plus) => ({ src, nom: 'x', debut: '2027-01-08T23:59', ville: 'Francfort', pays: 'DE', lieu: 'Silbergold', lat: 50.115, lon: 8.685, precision: 'exact', styles: ['techno'], autres: [], lineup: [], orga: [], vu: '2027-01-01', source: { nom: src, url: `https://${src}.example/${plus.nom}` }, ...plus });
  assert.equal(fusionne([f('silbergold', { nom: 'PHANTOM FREQUENCIES' }), f('toxicfamily', { nom: 'Tba', debut: '2027-01-08T23:00' })]).length, 1);
  assert.equal(fusionne([f('silbergold', { nom: 'PHANTOM FREQUENCIES' }), f('toxicfamily', { nom: 'Tba', debut: '2027-01-08T19:00' })]).length, 2, 'cinq heures d’écart : peut-être un concert avant');
  assert.equal(fusionne([f('manuel', { nom: 'We Are One Vol. VI', lieu: 'Schlachthof', debut: '2027-05-26' }), f('weareone', { nom: 'SCHLACHTHOF FESTIVAL', lieu: 'Schlachthof', debut: '2027-05-26T22:00' })]).length, 1);
  const [a, b] = ['fr', 'en'].map(l => `https://xceed.me/${l}/hamburg/event/klubnacht-02012027/256752`); assert.equal(cleBillet(a), 'xceed:256752'); assert.equal(cleBillet(a), cleBillet(b)); assert.equal(cleBillet('https://xceed.me/fr/hamburg/venue/pal'), null);
  const deux = fusionne([f('xceed', { nom: 'KLUBNACHT', lieu: 'PAL', source: { nom: 'Xceed', url: a } }), f('manuel', { nom: '[PAL] Klubnacht', lieu: 'PAL', debut: '2027-01-08', source: { nom: 'Xceed', url: b } })]);
  assert.equal(deux.length, 1); assert.equal(deux[0].sources.length, 1, 'la même page ne compte qu’une fois');
  assert.ok(sansRobot('xceed.me')); assert.ok(sansRobot('we-are-together.net'));
  // La même soirée relevée sur une autre page (l'orga, puis le club) garde son identifiant.
  const avant = fusionne([f('manuel', { nom: 'Heat w/ Natte Visstick', source: { nom: 'orga', url: 'https://orga.example/' } })]), apres = gardeIds(fusionne([f('manuel', { nom: 'Heat w/ Natte Visstick', source: { nom: 'club', url: 'https://club.example/heat' } })]), avant);
  assert.equal(apres[0].id, avant[0].id);
});

test('Techno Airlines : leurs conditions, rien de plus', async () => {
  const { dates, liens, lisFestival, traduis, style, apprend, passe, REGLE, default: ta } = await import('./sources/technoairlines.mjs'), { sansRobot, nomSite } = await import('./outils.mjs');
  assert.equal(sansRobot('technoairlines.com'), null, 'accord écrit du 29/12/2026'); assert.equal(nomSite('https://www.technoairlines.com/festival/x'), 'Techno Airlines'); assert.ok(REGLE.pause >= 5000 && REGLE.entrePassages >= 20 * 36e5);
  assert.deepEqual(dates('Saturday 20 March 2027'), { debut: '2027-03-20', fin: null }); assert.deepEqual(dates('22-31 January 2027 10 days'), { debut: '2027-01-22', fin: '2027-01-31' });
  assert.deepEqual(dates('30 April - 1 May 2027 2 days'), { debut: '2027-04-30', fin: '2027-05-01' }); assert.deepEqual(dates('30 December 2026 - 1 January 2027'), { debut: '2026-12-30', fin: '2027-01-01' });
  assert.deepEqual(dates('30 December - 1 January 2027'), { debut: '2026-12-30', fin: '2027-01-01' }); assert.equal(dates('Dates to be announced'), null);

  const fiche = (nom, plus = '') => `<html><body><h1>${nom} <span>(Trier, Germany) 2027</span></h1><p>Un texte de présentation à ne jamais reprendre.</p><a href="https://shop.example/tmf">Get tickets</a><img src="affiche.jpg">
    <dl><div><dt>Dates</dt><dd>Saturday 20 March 2027</dd></div><div><dt>Status</dt><dd>Upcoming in 81 days</dd></div><div><dt>Venue</dt><dd>Messepark Trier, In den Moselauen 1 <a href="https://maps.example">Directions</a></dd></div><div><dt>City</dt><dd><a href="/x">Trier</a></dd></div><div><dt>Tickets</dt><dd><a href="https://shop.example/tmf">shop.example</a></dd></div></dl>
    <h2>Full lineup</h2><ul><li><a href="/artist/dr-peacock">Dr. Peacock</a></li><li><a href="/artist/sickmode">Sickmode</a></li><li>Yoshiko</li><li>Dr. Peacock</li><li>+42 more</li></ul>${plus}<h2>More festivals</h2><ul><li>Autre festival</li></ul></body></html>`;
  const u = 'https://www.technoairlines.com/festival/tmf-trier-germany-2027', f = lisFestival(fiche('TMF Trier Music Festival'), u);
  assert.deepEqual(f, { nom: 'TMF Trier Music Festival', debut: '2027-03-20', lieu: 'Messepark Trier, In den Moselauen 1', ville: 'Trier', lineup: ['Dr. Peacock', 'Sickmode', 'Yoshiko'] }, 'ni texte, ni image, ni billetterie');
  const s = await traduis({ f, pays: 'DE', lu: Date.parse('2026-12-29T18:00:00Z') }, u);
  assert.deepEqual([s.lieu, s.adresse, s.prix, s.billetterie, s.ticket, s.festival, s.source], ['Messepark Trier', 'In den Moselauen 1, Trier', null, null, true, true, { nom: 'Techno Airlines', url: u }]);
  assert.equal(await traduis({ f: { ...f, nom: 'Les Eurockéennes' }, pays: 'FR', lu: 1 }, u), null, 'un grand festival de rock n’a rien à faire ici'); assert.equal(await traduis({ f: { ...f, ville: 'TBA castle location' }, pays: 'FR', lu: 1 }, u), null, 'lieu inconnu');

  // Le style : écrit dans le nom, sinon celui des autres soirées où passent les artistes, et l'appli le dit.
  const connus = apprend([{ styles: ['hardcore'], lineup: ['Dr. Peacock', 'Sickmode'] }, { styles: ['hardcore', 'hardstyle'], lineup: ['Sickmode', 'Yoshiko'] }, { styles: ['techno'], deduit: 'le club', lineup: ['Yoshiko'] }]);
  assert.deepEqual(style({ nom: 'Hadra Trance Festival' }, connus).styles, ['trance']); assert.deepEqual(style(f, connus), { styles: ['hardcore', 'hardstyle'], autres: [], deduit: 'les artistes' }); assert.equal(style({ nom: 'Fort Décibel', lineup: ['Inconnu'] }, connus).styles[0], 'autre');

  // Le bouton billetterie mène chez eux. Si un autre site vend déjà la place, leur fiche ne sert pas : on ne leur prend rien.
  const g = (src, plus) => ({ src, nom: 'TMF Trier Music Festival', debut: '2027-03-20', ville: 'Trèves', pays: 'DE', lieu: 'Messepark Trier', lat: 49.76, lon: 6.64, precision: 'ville', styles: ['hardstyle'], autres: [], lineup: [], orga: [], vu: '2027-01-01', source: { nom: src, url: `https://${src}.example/tmf` }, ...plus });
  const seul = fusionne([{ ...s, src: 'technoairlines' }])[0]; assert.deepEqual([seul.guichet, seul.sources.map(x => x.nom), seul.festival], [u, ['Techno Airlines'], true]);
  const vendu = fusionne([g('manuel', { billetterie: 'https://shop.example/tmf' }), { ...s, ville: 'Trèves', src: 'technoairlines' }]); assert.equal(vendu.length, 1); assert.deepEqual([vendu[0].billetterie, vendu[0].guichet, vendu[0].sources.map(x => x.nom), vendu[0].lineup], ['https://shop.example/tmf', undefined, ['manuel'], undefined]);
  const complete = fusionne([g('manuel', {}), { ...s, ville: 'Trèves', src: 'technoairlines' }]); assert.deepEqual([complete.length, complete[0].guichet, complete[0].sources.length, complete[0].lineup.length], [1, u, 2, 3]);

  // « Paris » pour un festival de Torcy, une petite ville que la liste ne connaît pas, et des parenthèses dans les parenthèses.
  const ile = plus => g('openagenda', { nom: 'Marvellous Island Festival', debut: '2027-05-15T13:00', ville: 'Torcy', pays: 'FR', lieu: 'Île de Loisirs', lat: 48.86, lon: 2.63, precision: 'exact', ...plus }), paris = { ...s, nom: 'Marvellous Island Festival', debut: '2027-05-15', fin: '2027-05-16', ville: 'Paris', lieu: 'Plage de Torcy', lat: 48.857, lon: 2.352, src: 'technoairlines' };
  assert.equal(fusionne([ile({}), paris]).length, 1); assert.equal(fusionne([ile({ nom: 'Brunch Island' }), paris]).length, 2);
  // La salle vend les jours un par un, ou annonce aussi l'aftershow : une seule fiche pour le festival, et l'aftershow reste à part.
  const complexe = { ...s, nom: 'Complex Festival', debut: '2027-07-24', fin: '2027-07-25', ville: 'Maastricht', pays: 'NL', lieu: null, lat: 50.848, lon: 5.689, src: 'technoairlines' }, jour = (n, plus) => g('manuel', { nom: `Complex Festival - Day ${n}`, debut: `2027-07-2${n + 3}T13:00`, ville: 'Maastricht', pays: 'NL', lieu: 'Complex', lat: 50.852, lon: 5.697, precision: 'exact', source: { nom: 'complex', url: `https://complex.example/day${n}` }, ...plus });
  assert.deepEqual(fusionne([jour(1), jour(2), complexe]).map(x => [x.nom, x.sources.length]), [['Complex Festival - Day 1', 2], ['Complex Festival - Day 2', 1]]);
  assert.deepEqual(fusionne([jour(1, { nom: 'Complex Festival – Aftershow' }), complexe]).length, 2);
  const petite = await traduis({ f: { nom: 'Tropical Mountain (Kropp (Geest), Germany) 2027', debut: '2027-05-15', lieu: 'Kropp, Germany', ville: 'Kropp (Geest)' }, pays: 'DE', lu: 1 }, u); assert.deepEqual([petite.nom, petite.ville, petite.lieu, petite.lat], ['Tropical Mountain', 'Kropp', null, null]);

  // Le passage : une page par pays, puis chaque festival une fois ; une vérification anti-robot arrête tout à la deuxième.
  const lien = (nom, pays) => `<a href="https://www.technoairlines.com/festival/${nom}-${pays}-2027">x</a>`, vrai = globalThis.fetch, dire = console.log, vues = [], controle = new Set(), vite = { pause: 0, repos: 0, budget: 6e4, relecture: 7 * 864e5 };
  assert.deepEqual(liens(lien('tmf-trier', 'germany') + lien('dour', 'belgium') + '<a href="/festival/apex-mannheim-germany-2027#lineup">', 'germany').map(x => x.split('/').pop()), ['tmf-trier-germany-2027', 'apex-mannheim-germany-2027']);
  globalThis.fetch = async x => {
    const p = new URL(x).pathname; if (p === '/robots.txt') return new Response('User-agent: *\nDisallow: /*page=*'); vues.push(p);
    if (controle.has(p)) return new Response('', { status: 403, headers: { 'cf-mitigated': 'challenge' } });
    if (p === '/techno-festivals/germany') return new Response(`<p>3 festivals found in Germany.</p>${lien('tmf-trier', 'germany')}${lien('apex-mannheim', 'germany')}`);
    if (p === '/techno-festivals/germany/page/2') return new Response(lien('mayday-dortmund', 'germany'));
    if (p.startsWith('/techno-festivals/')) return new Response('<p>0 festivals found</p>');
    return new Response(fiche(p.split('/')[2]));
  };
  console.log = () => {};
  try {
    const un = await passe({}, vite); assert.deepEqual([un.passage.listes, un.passage.festivals, un.listes.germany.nb, un.passage.ok === un.passage.le], [6, 3, 3, true]); assert.equal(un[u].f.nom, 'tmf-trier-germany-2027');
    vues.length = 0; assert.equal(await ta.lis(un), un); assert.equal(vues.length, 0, 'une fois par jour');
    const deux = await passe({ ...un, passage: { ...un.passage, le: 0 } }, vite); assert.equal(deux.passage.festivals, 0, 'déjà lus : relus dans une semaine'); assert.ok(deux[u].f);
    controle.add('/techno-festivals/france'); controle.add('/techno-festivals/belgium'); vues.length = 0; const trois = await passe(un, vite); assert.ok(trois.passage.arret); assert.deepEqual(vues, ['/techno-festivals/france', '/techno-festivals/belgium']); assert.ok(trois[u].f, 'ce qui a été lu reste');
  } finally { globalThis.fetch = vrai; console.log = dire; }
});

test('Billets : le bon bouton sur la page d’une soirée, dans un programme, ou sur la page « Tickets » du site', async () => {
  const { cherche: vente, litPage, pageDeLaSoiree, applique, completeBillets, fausse } = await import('./billets.mjs'), S = (id, nom, debut, plus = {}) => ({ id, nom, debut, ville: 'X', sources: [], ...plus });
  // Sa page à elle : son bouton, pas celui des « autres soirées », ni le bandeau du menu, ni la boutique du festival.
  const vissa = S('a', 'gladde paling presenteert: VISSA', '2027-01-08T23:00'), U = 'https://www.melkweg.nl/en/agenda/gladde-paling-presenteert-vissa-08-01-2027/';
  assert.equal(vente('<h1>gladde paling presenteert: VISSA</h1><a href="https://www.ticketmaster.nl/event/2045473182">Tickets</a><h2>Related events</h2><a href="https://www.ticketmaster.nl/event/609994918">Tickets</a>', U, vissa).vente, 'https://www.ticketmaster.nl/event/2045473182');
  const chrome = S('c', 'III. Chrome : Jazzy, Negitiv, Micella', '2027-02-19T23:59'), page = b => `<header><a href="https://shotgun.live/events/new-year-2027-itf">Réserver</a></header><h1>III. Chrome : Jazzy, Negitiv, Micella</h1><p>19 février 2027</p>${b}<div><h3>Weekender</h3><p>13 février</p><a href="https://shotgun.live/events/23-59-x-thunder-weekender">Réserver</a></div><div><h3>Nouvel an</h3><p>31 décembre</p><a href="https://shotgun.live/events/new-year-2027-itf">Réserver</a></div>`, C = 'https://www.interference-toulouse.fr/event/iii-chrome-toulouse';
  assert.equal(vente(page('<a href="https://shotgun.live/events/iii-chrome-toulouse">Réserver</a>'), C, chrome).vente, 'https://shotgun.live/events/iii-chrome-toulouse');
  assert.equal(vente(page(''), C, chrome).vente, undefined, 'pas de bouton à elle : on ne lui donne pas celui d’une autre');
  assert.equal(vente('<h1>TRINITY Bochum</h1><p>20.11.2027</p><a href="https://stagedates.com/events/trinity-silvester-rave-bochum-20261231-KOj8B">Tickets</a>', 'https://matrix-bochum.de/event/trinity-bochum-2027-11-20', S('k', 'TRINITY Bochum', '2027-11-20T22:00')).vente, undefined, 'une autre date dans l’adresse');
  assert.equal(vente('<h1>Back 2 the Egg</h1><a href="https://partyflock.nl/party/502810:Back-2-the-Egg">Tickets</a>', 'https://x.example/event/back-2-the-egg', S('l', 'Back 2 the Egg', '2027-01-29T22:00')).vente, undefined, 'un agenda ne vend rien');
  // Un programme : le bouton doit être dans le même cadre que le nom, à la bonne date.
  const l = '<div><div><p>02.01.</p><h3>Klubnacht</h3><p>Jonathan Kaspar</p><a href="https://t.rausgegangen.de/tickets/klubnacht-w-jonathan-kaspar">Tickets &amp; Info</a></div><div><p>08.01.</p><h3>Klubnacht</h3><p>Ephie, Krackk</p><a href="https://rausgegangen.de/events/klubnacht-w-ephie-0/">Tickets</a></div><div><p>09.01.</p><h3>Hausabend</h3><p>Eintritt frei</p></div><div><p>15.01.</p><h3>Zed Total</h3><p>Abendkasse only!</p></div></div>';
  const k1 = S('e1', 'Klubnacht : Jonathan Kaspar', '2027-01-02T23:00'), k2 = S('e2', 'Klubnacht', '2027-01-08T23:00'), k3 = S('e3', 'Hausabend', '2027-01-09T22:00'), k4 = S('e4', 'Zed Total', '2027-01-15T22:00'), parmi = [k1, k2, k3, k4], lis = s => litPage(l, 'https://club.example/', s, { parmi, seule: false });
  assert.equal(lis(k1).vente, 'https://t.rausgegangen.de/tickets/klubnacht-w-jonathan-kaspar'); assert.equal(lis(k2).vente, 'https://rausgegangen.de/events/klubnacht-w-ephie-0/');
  assert.deepEqual([lis(k3).vente, lis(k3).acces, lis(k4).vente, lis(k4).acces], [undefined, 'libre', undefined, 'place']);
  assert.equal(pageDeLaSoiree('<ul><li><a href="/event/nye/#tickets">Resale</a></li><li><a href="/event/basis-dt43-khayto/"><h3>DT43, Khayto</h3></a><p>Sat 02.01</p><a href="/event/basis-dt43-khayto/#tickets">Last tickets</a></li></ul>', 'https://clubbasis.nl/events/', S('d', 'DT43, Khayto', '2027-01-02T23:00')), 'https://clubbasis.nl/event/basis-dt43-khayto/');
  // Le même lien pour plusieurs nuits : la boutique du collectif, ou un bandeau à oublier.
  const a = S('p1', 'WE ARE ONE x K39', '2027-03-06T22:00'), b = S('p2', 'HARD FEIERABEND', '2027-02-03T18:00'), c = S('p3', 'Festival X Aftershow', '2027-05-29T23:00'), d = S('p4', 'Vladimir', '2027-02-26T22:00', { billetterie: 'https://shotgun.live/fr/events/nouvel-an' });
  applique([a, b, c, d], { p1: { lu: 1, vente: 'https://weeztix.shop/urq3zmyg' }, p2: { lu: 1, vente: 'https://weeztix.shop/urq3zmyg' }, p3: { lu: 1, vente: 'https://shotgun.live/events/nouvel-an' } });
  assert.deepEqual([a.billetterie, a.guichet, c.billetterie, c.guichet, c.acces], [undefined, 'https://weeztix.shop/urq3zmyg', undefined, undefined, 'rien']);
  // L'accueil d'un site ou une page Facebook n'est pas une billetterie.
  assert.deepEqual(['https://www.fcknyefestival.com/', 'https://www.facebook.com/share/1E44/', 'https://robertjohnson.ticket.io/', 'https://shop.example.com/', 'https://x.example/tickets'].map(fausse), [true, true, false, false, false]);
  // Le passage entier, avec la page « Tickets » du menu : son lien s'il y est, sinon la boutique.
  const dans = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10), ecrit = j => `${j.slice(8)}.${j.slice(5, 7)}.`;   // des dates qui avancent avec le calendrier
  const pages = { 'https://c.example/events/welcome-2027': '<h1>WELCOME 2027</h1><p>House et techno toute la nuit, deux salles, dès 23 heures.</p><a href="/tickets/">TICKETS</a>', 'https://c.example/events/this-is': '<h1>This Is Zuurii</h1><p>House et techno toute la nuit, deux salles, dès 23 heures.</p><a href="/tickets/">TICKETS</a>', 'https://c.example/tickets/': `<h1>Tickets</h1><div><h3>Welcome 2027</h3><p>${ecrit(dans(4))}</p><a href="https://c.ticket.io/AbCdEf12/">Ticket</a></div><div><h3>Autre</h3><p>${ecrit(dans(6))}</p><a href="https://c.ticket.io/XxCdEf12/">Ticket</a></div>` };
  const soirs = () => [S('q1', 'WELCOME 2027', `${dans(4)}T23:00`, { sources: [{ url: 'https://c.example/events/welcome-2027' }] }), S('q2', 'This Is Zuurii', `${dans(5)}T23:00`, { sources: [{ url: 'https://c.example/events/this-is' }] })], dire = console.log;
  console.log = () => {};
  try {
    const un = soirs(), notes = await completeBillets(un, {}, { lire: async u => pages[u], robots: async () => {} });
    assert.deepEqual([un[0].billetterie, un[1].billetterie, un[1].guichet], ['https://c.ticket.io/AbCdEf12/', undefined, 'https://c.example/tickets/']);
    // Relue plus tard, la page se charge à moitié : le lien connu reste une fois, puis s'en va.
    const vide = { maintenant: Date.now() + 21 * 36e5, lire: async () => '<h1>Chargement en cours, merci de patienter quelques instants</h1>', robots: async () => {} }, deux = soirs(), n2 = await completeBillets(deux, notes, vide);
    assert.equal(deux[0].billetterie, 'https://c.ticket.io/AbCdEf12/'); assert.equal(n2.q1.perdu, true);
    const trois = soirs(); await completeBillets(trois, n2, { ...vide, maintenant: Date.now() + 42 * 36e5 }); assert.deepEqual([trois[0].billetterie, trois[0].acces], [undefined, 'rien']);
  } finally { console.log = dire; }
});

test('Billets : gratuit seulement si ça vaut pour tout le monde, prix écrit à côté du bon mot', async () => {
  const { gratuite, prixEcrit, entreeEcrite } = await import('./billets.mjs');
  for (const [t, r] of [['VIVA LA UNDERGROUND #1 FREE ENTRY', { gratuit: true }], ['Entrée libre. Partager', { gratuit: true }], ['Local Techno – Eintritt frei bis 24 Uhr', { avant: 'minuit' }], ['Free entry before 23:30', { avant: '23 h 30' }], ['Entrée gratuite sur inscription avant minuit, puis entrée payante', { avant: 'minuit' }],
    ['Entrée gratuite pour les abonnés', null], ['Entrée gratuite pour les filles avant minuit', null], ['Win free entry for two', null], ['Kein freier Eintritt', null], ['Vestiaire gratuit', null], ['Free entry for kids under 12', null], ['Free Party Legacy', null]]) assert.deepEqual(gratuite(t), r, t);
  for (const [t, r] of [['Eintritt: 10 €', '10 €'], ['VVK 12 € / AK 15 €', 'À partir de 12 €'], ['Entrée 8€ (vestiaire 2€)', '8 €'], ['ab 18 Jahren, Einlass 22 Uhr', null], ['Vestiaire obligatoire, entrée + 2 €', null], ['Entry CHF 25', '25 CHF']]) assert.equal(prixEcrit(t), r, t);
  assert.deepEqual(entreeEcrite('10 € Abendkasse', '', { nom: 'X', debut: '2027-01-01' }), { acces: 'place', prix: '10 €' });
});

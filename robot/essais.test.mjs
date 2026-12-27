// Vérifie les règles qui comptent : styles, prix, dates, robots.txt, doublons. Lancer : npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classe, stylesDansTexte, familleDe } from '../lib/styles.js';
import { lisRobots, robotsPermet, cleBillet, billetterie, heureParis, instant, nuit, finCalcul, capitales } from './outils.mjs';
import { traduis as raveparty } from './sources/raveparty.mjs';
import { traduis as openagenda } from './sources/openagenda.mjs';
import { traduis as billetteries } from './sources/billetteries.mjs';
import { traduis as harderstylemap } from './sources/harderstylemap.mjs';
import { traduis as instagram, datesDans } from './sources/instagram.mjs';
import { fusionne } from './fusion.mjs';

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

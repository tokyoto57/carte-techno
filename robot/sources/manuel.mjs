// Soirées ajoutées à la main (vues sur Insta, une affiche, un flyer) : data/manuel.json
// Champs obligatoires : nom, debut (« 2027-01-16T23:00 » ou « 2027-01-16 »), lien (page ou post d'origine), vu (date de vérification).
import { readFileSync } from 'node:fs';
import { billetterie, enFrance } from '../outils.mjs';
import { classe } from '../../lib/styles.js';

export default {
  id: 'manuel', nom: 'Ajouts à la main', site: null, acces: 'fichier data/manuel.json', videOk: true,
  lis: async () => JSON.parse(readFileSync(new URL('../../data/manuel.json', import.meta.url))),
  traduis: liste => liste.filter(e => e.nom && e.debut && e.lien).map(e => ({
    nom: e.nom, debut: e.debut, fin: e.fin || null, lieu: e.lieu || null, adresse: e.adresse || null, ville: e.ville || null, dep: e.dep || null,
    lat: enFrance(e.lat, e.lon) ? e.lat : null, lon: enFrance(e.lat, e.lon) ? e.lon : null, precision: e.lieu ? 'exact' : 'ville',
    ...classe(e.styles), lineup: e.lineup || [], orga: e.orga || [], prix: e.prix || null, billetterie: billetterie(e.billetterie),
    insta: /instagram\.com/.test(e.lien) ? billetterie(e.lien) : null, statut: null, vu: e.vu,
    source: { nom: /instagram\.com/.test(e.lien) ? 'Instagram' : new URL(e.lien).host.replace(/^www\./, ''), url: e.lien },
  })),
};

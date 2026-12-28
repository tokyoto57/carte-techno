// Styles : la liste officielle de l'appli, et toutes les façons de les écrire.
// Utilisé par le robot (classement) et par l'appli (filtres, couleurs).
// Pour ajouter une variante d'écriture : l'ajouter dans VARIANTES, en minuscules, sans accent ni tiret.

export const FAMILLES = {
  techno: { nom: 'Techno', couleur: '#ffe600' },
  tekno: { nom: 'Tekno', couleur: '#4dff7c' },
  hard: { nom: 'Hard', couleur: '#ff5aa8' },
  trance: { nom: 'Trance', couleur: '#57d5ff' },
  autre: { nom: 'Autre', couleur: '#f4f4f4' },
};

// [identifiant, nom affiché, famille]
export const STYLES = [
  ['techno', 'Techno', 'techno'],
  ['hard-techno', 'Hard techno', 'techno'],
  ['acid-techno', 'Acid techno', 'techno'],
  ['industrial', 'Industrial', 'techno'],
  ['schranz', 'Schranz', 'techno'],
  ['hard-bounce', 'Hard bounce', 'techno'],
  ['hard-groove', 'Hard groove', 'techno'],
  ['hypertechno', 'Hypertechno', 'techno'],
  ['minimal', 'Minimal', 'techno'],
  ['melodic', 'Melodic techno', 'techno'],
  ['dub-techno', 'Dub techno', 'techno'],
  ['detroit', 'Detroit', 'techno'],
  ['tekno', 'Tekno / Hardtek', 'tekno'],
  ['tribe', 'Tribe', 'tekno'],
  ['acidcore', 'Acidcore', 'tekno'],
  ['mentalcore', 'Mentalcore', 'tekno'],
  ['hardcore', 'Hardcore', 'hard'],
  ['gabber', 'Gabber', 'hard'],
  ['frenchcore', 'Frenchcore', 'hard'],
  ['uptempo', 'Uptempo', 'hard'],
  ['hardstyle', 'Hardstyle', 'hard'],
  ['rawstyle', 'Raw / Rawstyle', 'hard'],
  ['trance', 'Trance', 'trance'],
  ['psytrance', 'Psytrance', 'trance'],
  ['neorave', 'Neorave', 'trance'],
  ['autre', 'Autre', 'autre'],
];

export const INFOS = Object.fromEntries(STYLES.map(([id, nom, famille]) => [id, { nom, famille }]));

// variante écrite → style(s) de la liste
const VARIANTES = {
  'techno': 'techno', 'tekkno': 'techno', 'techno music': 'techno', 'hypnotic techno': 'techno', 'deep techno': 'techno',
  'peak time techno': 'techno', 'raw techno': 'techno', 'dark techno': 'techno', 'techno hypnotique': 'techno',
  'hard techno': 'hard-techno', 'hardtechno': 'hard-techno',
  'acid techno': 'acid-techno', 'acidtechno': 'acid-techno', 'acid': 'acid-techno', 'techno acid': 'acid-techno',
  'industrial': 'industrial', 'industriel': 'industrial', 'industrielle': 'industrial', 'indus': 'industrial',
  'industrial techno': 'industrial techno', 'techno industrielle': 'industrial techno', 'techno indus': 'industrial techno',
  'industrial hardcore': 'industrial hardcore',
  'schranz': 'schranz', 'shranz': 'schranz',
  'hard bounce': 'hard-bounce', 'hardbounce': 'hard-bounce', 'bounce': 'hard-bounce', 'bouncy techno': 'hard-bounce',
  'hard groove': 'hard-groove', 'hardgroove': 'hard-groove', 'groove techno': 'hard-groove',
  'hypertechno': 'hypertechno', 'hyper techno': 'hypertechno',
  'minimal': 'minimal', 'minimale': 'minimal', 'minimal techno': 'minimal', 'techno minimale': 'minimal',
  'minimal house': 'minimal', 'minimal deep tech': 'minimal', 'micro house': 'minimal', 'microhouse': 'minimal',
  'melodic techno': 'melodic', 'techno melodique': 'melodic', 'melodic house techno': 'melodic',
  'melodic house and techno': 'melodic',
  'dub techno': 'dub-techno', 'dubtechno': 'dub-techno',
  'detroit': 'detroit', 'detroit techno': 'detroit', 'techno detroit': 'detroit', 'techno de detroit': 'detroit',

  'tekno': 'tekno', 'hardtek': 'tekno', 'hard tek': 'tekno', 'hardtekk': 'tekno', 'hard tekk': 'tekno',
  'hardtekno': 'tekno', 'hard tekno': 'tekno', 'tek': 'tekno', 'tekk': 'tekno', 'free tekno': 'tekno',
  'tekkig': 'tekno', 'frenchtekk': 'tekno', 'freetekno': 'tekno', 'raggatek': 'tekno', 'ragga tek': 'tekno', 'raggatekno': 'tekno', 'frenchtek': 'tekno',
  'tribe': 'tribe', 'tribe tekno': 'tribe', 'tribecore': 'tribe', 'tribe core': 'tribe', 'tribe tek': 'tribe',
  'tribal tekno': 'tribe', 'tekno tribe': 'tribe',
  'acidcore': 'acidcore', 'acid core': 'acidcore', 'acid tekno': 'acidcore', 'acidtekno': 'acidcore', 'acid tek': 'acidcore',
  'mentalcore': 'mentalcore', 'mental core': 'mentalcore', 'mental tekno': 'mentalcore', 'mental': 'mentalcore',
  'mental tribe': 'mentalcore tribe',

  'hardcore': 'hardcore', 'hard core': 'hardcore', 'mainstream hardcore': 'hardcore', 'millennium hardcore': 'hardcore',
  'millenium hardcore': 'hardcore', 'early hardcore': 'hardcore', 'oldschool hardcore': 'hardcore', 'happy hardcore': 'hardcore',
  'darkcore': 'hardcore', 'doomcore': 'hardcore', 'speedcore': 'hardcore', 'terrorcore': 'hardcore', 'terror': 'hardcore',
  'gabber': 'gabber', 'gabba': 'gabber', 'oldschool gabber': 'gabber', 'early gabber': 'gabber',
  'frenchcore': 'frenchcore', 'french core': 'frenchcore', 'euphoric frenchcore': 'frenchcore',
  'uptempo': 'uptempo', 'up tempo': 'uptempo', 'uptempo hardcore': 'uptempo',
  'hardstyle': 'hardstyle', 'hard style': 'hardstyle', 'early hardstyle': 'hardstyle', 'euphoric hardstyle': 'hardstyle',
  'rawstyle': 'rawstyle', 'raw style': 'rawstyle', 'raw': 'rawstyle', 'raw hardstyle': 'rawstyle',

  'trance': 'trance', 'hard trance': 'trance', 'hardtrance': 'trance', 'progressive trance': 'trance', 'tech trance': 'trance',
  'uplifting trance': 'trance', 'acid trance': 'trance',
  'psytrance': 'psytrance', 'psy trance': 'psytrance', 'psychedelic trance': 'psytrance', 'dark psytrance': 'psytrance',
  'progressive psytrance': 'psytrance', 'darkpsy': 'psytrance', 'psycore': 'psytrance', 'goa': 'psytrance', 'goa trance': 'psytrance', 'goa party': 'psytrance', 'goa floor': 'psytrance', 'goa psy': 'psytrance', 'psy goa': 'psytrance',
  'forest': 'psytrance', 'full on': 'psytrance', 'psy': 'psytrance', 'psyprog': 'psytrance',
  'neorave': 'neorave', 'neo rave': 'neorave', 'nu rave': 'neorave',
};

// Mots trop courants pour être cherchés dans une phrase libre (description, post Insta).
const AMBIGUS = new Set(['acid', 'raw', 'minimal', 'minimale', 'industrial', 'industriel', 'industrielle', 'indus', 'tribe',
  'mental', 'bounce', 'forest', 'full on', 'detroit', 'terror', 'tek', 'goa', 'psy', 'techno music', 'hard core', 'hard style', 'raw style']);

export const cle = s => String(s ?? '').normalize('NFKC').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, ' ').trim();

const ordre = new Map(STYLES.map(([id], i) => [id, i]));
const range = ids => [...new Set(ids)].sort((a, b) => ordre.get(a) - ordre.get(b));

// Classe les étiquettes données par une source. Rien n'est perdu : ce qui n'est pas dans la liste
// part dans « Autre », avec son nom d'origine.
export function classe(etiquettes) {
  const styles = [], autres = [];
  for (const brut of etiquettes || []) {
    const entier = VARIANTES[cle(brut)];
    if (entier) { styles.push(...entier.split(' ')); continue; }
    for (const bout of String(brut).split(/[/,;+|•·]| et | and /i).map(x => x.trim()).filter(Boolean)) {
      const v = VARIANTES[cle(bout)];
      if (v) styles.push(...v.split(' '));
      else autres.push(bout);
    }
  }
  const vus = new Set();
  const autresUniques = autres.filter(a => !vus.has(cle(a)) && vus.add(cle(a)));
  if (autresUniques.length || !styles.length) styles.push('autre');
  return { styles: range(styles), autres: autresUniques };
}

// Styles écrits en toutes lettres dans un texte libre (seulement les mots sans ambiguïté).
const CHERCHABLES = Object.keys(VARIANTES).filter(v => !AMBIGUS.has(v)).sort((a, b) => b.length - a.length);
export function stylesDansTexte(texte) {
  let t = ` ${cle(texte)} `;
  const trouves = [];
  for (const v of CHERCHABLES) {
    if (!t.includes(` ${v} `)) continue;
    trouves.push(...VARIANTES[v].split(' '));
    t = t.split(` ${v} `).join(' | ');   // « hard techno » ne compte pas aussi comme « techno »
  }
  return range(trouves);
}

// Famille qui domine (donne la couleur) ; à égalité, la plus précise l'emporte sur « Techno ».
export function familleDe(styles) {
  const nb = {};
  for (const s of styles || []) nb[INFOS[s].famille] = (nb[INFOS[s].famille] || 0) + 1;
  return ['tekno', 'hard', 'trance', 'techno'].filter(f => nb[f]).sort((a, b) => nb[b] - nb[a])[0] || 'autre';
}

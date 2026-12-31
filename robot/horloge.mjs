// Chargé avant les essais (package.json) : l'horloge part du 31/12/2026 à 15 h. Les dates écrites dans les essais ne périment pas,
// sinon un essai finirait par échouer tout seul, un jour, et le robot ne passerait plus.
const Vraie = Date, ecart = Vraie.parse('2026-12-31T14:00:00Z') - Vraie.now();
globalThis.Date = class extends Vraie {
  constructor(...a) { if (a.length) super(...a); else super(Vraie.now() + ecart); }
  static now() { return Vraie.now() + ecart; }
};

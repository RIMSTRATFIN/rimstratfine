const M = require("../app/src/main/assets/www/moteur.js");
const cas = require("./cas_reference.json");
let ok = 0, ko = 0, refus = 0, maxEcart = 0;
for (const c of cas) {
  const a = c.attendu;
  let r;
  try { r = M.echeancier(c); } catch (e) {
    if (a.erreur) { refus++; continue; }
    ko++; console.log("ERREUR JS inattendue", e.message, JSON.stringify(c).slice(0, 200)); continue;
  }
  if (a.erreur) { ko++; console.log("Python refuse, JS accepte :", a.erreur); continue; }
  const lj = r.lignes.map(l => [l.date, M.texte(l.interets), M.texte(l.capital), M.texte(l.assurance), M.texte(l.echeance), M.texte(l.restantDu)]);
  const same = JSON.stringify(lj) === JSON.stringify(a.lignes);
  let tauxOk = true;
  for (const avec of [false, true]) for (const meth of ["actuarielle", "proportionnelle"]) {
    const ref = a[`${avec ? "avec" : "hors"}_${meth}`];
    if (ref === "ERREUR") continue;
    const t = M.tauxEffectif(r, avec, meth).valeur;
    const e = Math.abs(Number(M.texte(t - M.dec(ref))));
    maxEcart = Math.max(maxEcart, e);
    if (e > 1e-15) tauxOk = false;
  }
  if (same && tauxOk) ok++; else {
    ko++;
    if (ko < 4) { const i = lj.findIndex((l, k) => JSON.stringify(l) !== JSON.stringify(a.lignes[k]));
      console.log("ÉCART", JSON.stringify({ ...c, attendu: undefined }), "ligne", i, lj[i], a.lignes[i], "taux ok:", tauxOk); }
  }
}
console.log(`identiques : ${ok}, refusés des deux côtés : ${refus}, écarts : ${ko}, écart de taux max : ${maxEcart.toExponential(2)}`);
process.exit(ko ? 1 : 0);

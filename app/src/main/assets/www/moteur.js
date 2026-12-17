/* FINANCE PILOT — moteur de calcul mobile (hors ligne).
 *
 * Portage du moteur Python 3.0.0 pour les simulations au taux périodique :
 * annuité constante, capital constant, in fine, différé partiel ou total,
 * assurance sur capital initial ou restant dû, taux effectif (IRR) annualisé
 * de façon actuarielle ou proportionnelle, plafonds d'usure UMOA datés.
 *
 * Aucun nombre flottant dans les calculs : les montants et taux sont des
 * décimaux à virgule fixe (BigInt, 36 décimales), arrondis au franc à la fin,
 * comme le moteur Python. Vérifié contre lui sur des centaines de cas.
 */
(function (racine) {
  "use strict";
  const S = 36n;
  const UN = 10n ** S;
  const VERSION = "3.0.0-mobile";

  // ------------------------------------------------------------ décimaux
  function dec(v) {
    if (typeof v === "bigint") return v * UN;
    if (typeof v === "number") {
      if (!Number.isInteger(v)) throw new TypeError("nombre non entier refusé : passer une chaîne");
      return BigInt(v) * UN;
    }
    let s = String(v).trim().replace(/[\s\u202f\u00a0]/g, "").replace(",", ".");
    const exp = /^(-?\d+(?:\.\d+)?)[eE]([+-]?\d+)$/.exec(s);
    if (exp) { // notation scientifique (ex. 0E-39) : décalage exact de la virgule
      const n = Number(exp[2]), base = dec(exp[1]);
      return n >= 0 ? base * 10n ** BigInt(n) : divArrondi(base, 10n ** BigInt(-n));
    }
    if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error("nombre attendu : " + v);
    const neg = s.startsWith("-");
    if (neg) s = s.slice(1);
    let [e, f = ""] = s.split(".");
    if (f.length > Number(S)) f = f.slice(0, Number(S));
    const r = BigInt(e) * UN + BigInt((f + "0".repeat(Number(S))).slice(0, Number(S)));
    return neg ? -r : r;
  }
  function divArrondi(n, d) { // arrondi au plus proche, demi au pair
    if (d < 0n) { n = -n; d = -d; }
    let q = n / d, r = n % d;
    if (r < 0n) { q -= 1n; r += d; }
    const deux = 2n * r;
    if (deux > d || (deux === d && q % 2n !== 0n)) q += 1n;
    return q;
  }
  const mul = (a, b) => divArrondi(a * b, UN);
  const div = (a, b) => { if (b === 0n) throw new Error("division par zéro"); return divArrondi(a * UN, b); };
  function puissance(a, n) {
    if (n < 0) return div(UN, puissance(a, -n));
    let r = UN, b = a;
    while (n > 0) { if (n & 1) r = mul(r, b); b = mul(b, b); n >>= 1; }
    return r;
  }
  function arrondiUnite(a) { // demi vers le haut (en valeur absolue), comme ROUND_HALF_UP
    const neg = a < 0n, x = neg ? -a : a;
    let q = x / UN; if ((x % UN) * 2n >= UN) q += 1n;
    return (neg ? -q : q) * UN;
  }
  const abs = a => (a < 0n ? -a : a);
  function arrondir(a, n) { // à n décimales, demi vers le haut
    const q = 10n ** (S - BigInt(n)), neg = a < 0n, x = neg ? -a : a;
    let r = x / q; if ((x % q) * 2n >= q) r += 1n;
    return (neg ? -r : r) * q;
  }
  function texte(a, decimales) {
    const neg = a < 0n, x = neg ? -a : a;
    const e = x / UN, f = (x % UN).toString().padStart(Number(S), "0");
    let s = e.toString();
    if (decimales === undefined) { const t = f.replace(/0+$/, ""); if (t) s += "." + t; }
    else if (decimales > 0) s += "." + f.slice(0, decimales);
    return (neg ? "-" : "") + s;
  }
  const versNombre = a => Number(texte(a)); // affichage seulement

  // ------------------------------------------------------------ dates
  function ajouterMois(iso, m) {
    const [y, mo, d] = iso.split("-").map(Number);
    const t = y * 12 + (mo - 1) + m, ny = Math.floor(t / 12), nm = t % 12 + 1;
    const fin = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
    return `${ny}-${String(nm).padStart(2, "0")}-${String(Math.min(d, fin)).padStart(2, "0")}`;
  }

  // ------------------------------------------------------------ échéancier
  function echeancier(p) {
    const montant = dec(p.montant), taux = dec(p.taux), frais = dec(p.frais || "0");
    const tauxAssur = dec(p.tauxAssurance || "0");
    const n = Number(p.duree), freq = Number(p.frequence || 12), pm = 12 / freq;
    const amort = p.amortissement || "annuite_constante";
    const differe = p.differe || "aucun", nd = differe === "aucun" ? 0 : Number(p.dureeDiffere || 0);
    const assiette = p.assiette || "capital_initial";
    if (montant <= 0n) throw new Error("Montant : doit être positif");
    if (taux < 0n || tauxAssur < 0n || frais < 0n) throw new Error("Taux et frais : positifs ou nuls");
    if (!Number.isInteger(n) || n < 1 || n > 480) throw new Error("Durée : entre 1 et 480 échéances");
    if (![1, 2, 4, 12].includes(freq)) throw new Error("Périodicité invalide");
    if (differe !== "aucun" && (!Number.isInteger(nd) || nd < 1 || nd > 60)) throw new Error("Durée du différé : 1 à 60");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.dateDeblocage || "")) throw new Error("Date de déblocage invalide");

    const iPer = div(taux, dec(freq));
    // intérêts = capital × taux ÷ fréquence, dans cet ordre : exact quand le résultat
    // tombe pile sur un demi-franc (150 000 × 16,06 % ÷ 12 = 2 007,5 -> 2 008)
    const interets = c => arrondiUnite(div(mul(c, taux), dec(freq)));
    const prime = crd => tauxAssur === 0n ? 0n
      : arrondiUnite(div(mul(assiette === "capital_initial" ? montant : crd, tauxAssur), dec(freq)));
    const lignes = [];
    let crd = montant;
    const date = k => ajouterMois(p.dateDeblocage, k * pm);

    for (let k = 1; k <= nd; k++) {
      const it = interets(crd), a = prime(crd), debut = crd;
      if (differe === "partiel") {
        lignes.push({ numero: k, date: date(k), phase: "differe", capitalDebut: debut, interets: it, capital: 0n,
          assurance: a, echeanceHorsAssurance: it, echeance: it + a, restantDu: crd });
      } else {
        crd += it;
        lignes.push({ numero: k, date: date(k), phase: "differe", capitalDebut: debut, interets: it, capital: 0n,
          assurance: a, echeanceHorsAssurance: 0n, echeance: a, restantDu: crd });
      }
    }
    const cap0 = crd;
    let annuite = null, capConst = null;
    if (amort === "annuite_constante") {
      annuite = arrondiUnite(iPer === 0n ? div(cap0, dec(n)) : div(mul(cap0, iPer), UN - puissance(UN + iPer, -n)));
    } else if (amort === "capital_constant") {
      capConst = arrondiUnite(div(cap0, dec(n)));
    }
    for (let j = 1; j <= n; j++) {
      const k = nd + j, it = interets(crd), dernier = j === n;
      let cap = dernier ? crd : amort === "annuite_constante" ? annuite - it : amort === "capital_constant" ? capConst : 0n;
      if (cap < 0n) throw new Error("Annuité inférieure aux intérêts : paramètres incohérents");
      if (cap > crd) throw new Error("Capital soldé avant la dernière échéance : durée trop longue pour ces paramètres");
      const a = prime(crd), debut = crd;
      crd -= cap;
      lignes.push({ numero: k, date: date(k), phase: "amortissement", capitalDebut: debut, interets: it, capital: cap,
        assurance: a, echeanceHorsAssurance: cap + it, echeance: cap + it + a, restantDu: crd });
    }
    const somme = f => lignes.reduce((s, l) => s + l[f], 0n);
    const der = lignes[lignes.length - 1];
    const reguliere = annuite !== null ? annuite
      : lignes.find(l => l.phase === "amortissement").echeanceHorsAssurance;
    return {
      version: VERSION, lignes, montant, frais, freq,
      echeanceReguliere: reguliere, assuranceParEcheance: der.assurance,
      totalInterets: somme("interets"), totalAssurance: somme("assurance"),
      coutTotal: somme("interets") + somme("assurance") + frais,
      ecartDerniere: annuite !== null ? der.echeanceHorsAssurance - annuite : 0n,
    };
  }

  // ------------------------------------------------------------ taux effectif
  const TOL = 10n ** (S - 28n); // 1e-28
  function tri(flux) {
    const f = i => { const v = div(UN, UN + i); let s = 0n, p = UN; for (const c of flux) { s += mul(c, p); p = mul(p, v); } return s; };
    const df = i => { const v = div(UN, UN + i); let s = 0n, p = v; for (let k = 0; k < flux.length; k++) { s -= mul(mul(dec(k), flux[k]), p); p = mul(p, v); } return s; };
    let lo = dec("-0.99"), hi = dec("10"), flo = f(lo), fhi = f(hi);
    if ((flo > 0n) === (fhi > 0n)) throw new Error("aucun taux unique");
    let x = dec("0.01");
    for (let it = 0; it < 300; it++) {
      const fx = f(x);
      if (abs(fx) < TOL) return x;
      if ((fx > 0n) === (flo > 0n)) { lo = x; flo = fx; } else hi = x;
      const d = df(x);
      let nx = d !== 0n ? x - div(fx, d) : null;
      if (nx === null || !(lo < nx && nx < hi)) nx = (lo + hi) / 2n;
      if (abs(nx - x) < TOL) return nx;
      x = nx;
    }
    throw new Error("non convergence");
  }
  function tauxEffectif(e, avecAssurance, methode) {
    const grille = new Array(e.lignes.length + 1).fill(0n);
    grille[0] = e.montant - e.frais;
    for (const l of e.lignes) grille[l.numero] -= l.echeanceHorsAssurance + (avecAssurance ? l.assurance : 0n);
    const i = tri(grille);
    const v = methode === "proportionnelle" ? mul(i, dec(e.freq)) : puissance(UN + i, e.freq) - UN;
    return { valeur: v, periodique: i, methode, statut: "indicatif" };
  }

  // ------------------------------------------------------------ plafonds d'usure (non validés)
  const REGLES = [
    { id: "usure_banque", v: 1, statut: "brouillon", seuil: "0.15", du: "2013-01-01", au: "2026-05-31", pour: ["banque"],
      source: "Plafond antérieur (texte d'origine à retrouver)" },
    { id: "usure_banque", v: 2, statut: "en_verification", seuil: "0.14", du: "2026-06-01", au: null, pour: ["banque"],
      source: "Décision n°19 du 29/12/2025/CM/UMOA, art. 2 et 4" },
    { id: "usure_autres", v: 1, statut: "brouillon", seuil: "0.24", du: "2013-01-01", au: "2026-05-31",
      pour: ["etablissement_financier", "sfd"], source: "Plafond antérieur (texte d'origine à retrouver)" },
    { id: "usure_autres", v: 2, statut: "en_verification", seuil: "0.24", du: "2026-06-01", au: null,
      pour: ["etablissement_financier", "sfd"], source: "Décision n°19 du 29/12/2025/CM/UMOA, art. 2 et 4" },
  ];
  function controleUsure(taux, typeEtablissement, dateRef) {
    const r = REGLES.filter(x => x.pour.includes(typeEtablissement) && x.du <= dateRef && (!x.au || dateRef <= x.au))
      .sort((a, b) => b.v - a.v)[0];
    if (!r) return { resultat: "aucune_regle", indication: "aucun plafond en vigueur à cette date" };
    const ok = taux <= dec(r.seuil);
    return { resultat: "non_verifie", seuil: dec(r.seuil), regle: r,
      indication: (ok ? "respecterait" : "dépasserait") + " le plafond si la règle était validée" };
  }

  function simuler(p) {
    const e = echeancier(p);
    const methode = p.methode || "actuarielle";
    const hors = tauxEffectif(e, false, methode), avec = tauxEffectif(e, true, methode);
    const type = p.typeEtablissement || "banque";
    return { echeancier: e, tauxHors: hors, tauxAvec: avec,
      usureHors: controleUsure(hors.valeur, type, p.dateDeblocage),
      usureAvec: controleUsure(avec.valeur, type, p.dateDeblocage) };
  }

  const api = { VERSION, dec, texte, versNombre, echeancier, tauxEffectif, simuler, controleUsure, arrondiUnite, arrondir,
    ajouterMois, REGLES };
  racine.FPMoteur = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

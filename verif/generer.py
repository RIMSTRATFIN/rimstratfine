"""Génère des cas aléatoires et les résultats du moteur Python de référence."""
import json, random, sys
from datetime import date
from decimal import Decimal
sys.path.insert(0, "/home/claude/finance_pilot/src")
from finance_pilot.core.schedule import LoanSpec, build_schedule
from finance_pilot.core.rates import taux_effectif

rnd = random.Random(int(sys.argv[1]) if len(sys.argv) > 1 else 7)
cas = []
while len(cas) < 400:
    freq = rnd.choice([12, 12, 12, 4, 2, 1])
    differe = rnd.choice(["aucun", "aucun", "partiel", "total"])
    c = dict(montant=str(rnd.choice([150000, 500000, 1000000, 2500000, 10000000, 75000000, 333333, 4567891])),
             taux=str(Decimal(rnd.randint(0, 2400)) / 10000), duree=rnd.randint(1, 360 * freq // 12), frequence=freq,
             amortissement=rnd.choice(["annuite_constante", "capital_constant", "in_fine"]), differe=differe,
             dureeDiffere=0 if differe == "aucun" else rnd.randint(1, 12),
             frais=str(rnd.choice([0, 0, 5000, 100000, 250000])),
             tauxAssurance=str(Decimal(rnd.choice([0, 0, 30, 45, 180])) / 10000),
             assiette=rnd.choice(["capital_initial", "capital_restant_du"]),
             dateDeblocage=f"2026-{rnd.randint(1,12):02d}-{rnd.choice([1, 15, 28, 29, 30, 31]):02d}")
    try:
        y, m, d = map(int, c["dateDeblocage"].split("-")); date(y, m, d)
    except ValueError:
        continue
    try:
        s = build_schedule(LoanSpec(montant=c["montant"], taux_nominal=c["taux"], duree=c["duree"], frequence=freq,
                                    amortissement=c["amortissement"], differe=differe, duree_differe=c["dureeDiffere"],
                                    frais=c["frais"], taux_assurance=c["tauxAssurance"],
                                    assiette_assurance=c["assiette"], date_deblocage=date(y, m, d)))
        res = {"lignes": [[e.date.isoformat(), str(e.interets), str(e.capital_amorti), str(e.assurance),
                           str(e.echeance_totale), str(e.capital_restant_du)] for e in s.echeances]}
        for avec in (False, True):
            for meth in ("actuarielle", "proportionnelle"):
                try:
                    res[f"{'avec' if avec else 'hors'}_{meth}"] = str(taux_effectif(s, avec, meth).valeur)
                except Exception as ex:
                    res[f"{'avec' if avec else 'hors'}_{meth}"] = "ERREUR"
        c["attendu"] = res
    except ValueError as ex:
        c["attendu"] = {"erreur": str(ex)}
    cas.append(c)
json.dump(cas, open("cas.json", "w"))
print(len(cas), "cas,", sum("erreur" in c["attendu"] for c in cas), "refusés par le moteur Python")

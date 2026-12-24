# Собирает meals.js для вкладки «Еда» из дампов игры (github.com/ao-data/ao-bin-dumps):
#   items.json — рецепты и зачарования, formatted/items.json — русские названия.
# Запуск: python3 tools/build_meals.py items.json formatted_items.json names.js > meals.js
import json, re, sys

items = json.load(open(sys.argv[1]))["items"]
ru = {x["UniqueName"]: (x.get("LocalizedNames") or {}).get("RU-RU") for x in json.load(open(sys.argv[2]))}
known = set(re.findall(r'^"([^"]+)":', open(sys.argv[3], encoding="utf-8").read(), re.M))
L = lambda x: x if isinstance(x, list) else ([] if x is None else [x])
by = {x["@uniquename"]: x for v in items.values() for x in L(v) if isinstance(x, dict) and "@uniquename" in x}

def value(i):
    """ценность предмета — от неё плата станции; у крафтового — сумма ценностей ингредиентов"""
    x = by[i]
    if "@itemvalue" in x: return float(x["@itemvalue"])
    cr = L(x.get("craftingrequirements"))
    return recipe_value(cr[0]) if cr else 0
def recipe_value(q):
    return sum(value(r["@uniquename"]) * int(r["@count"]) for r in L(q["craftresource"])) / int(q.get("@amountcrafted", 1))

meals, noret, names = [], set(), {}
for x in L(items["consumableitem"]):
    uid = x["@uniquename"]
    if "_MEAL_" not in uid or "SPECIAL_FOOD" in uid: continue
    levels = [(0, q) for q in L(x["craftingrequirements"])[:1]]
    levels += [(int(e["@enchantmentlevel"]), L(e["craftingrequirements"])[0]) for e in L((x.get("enchantments") or {}).get("enchantment"))]
    for e, q in levels:
        iid = f"{uid}@{e}" if e else uid
        res = L(q["craftresource"])
        meals.append([iid, int(q["@craftingfocus"]), int(q.get("@amountcrafted", 1)), [[r["@uniquename"], int(r["@count"])] for r in res], round(recipe_value(q), 1)])
        noret |= {r["@uniquename"] for r in res if r.get("@maxreturnamount") == "0"}
        for i in [uid] + [r["@uniquename"] for r in res]:
            if i in known: continue
            assert ru.get(i), i
            names[i] = ru[i]
j = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
print("/* Рецепты еды из игровых данных — собрано tools/build_meals.py, руками не править.\n   [id, фокус за крафт, порций за крафт, [[ингредиент, кол-во]…], ценность 1 шт. (для платы станции)] */")
print("const MEALS = [\n" + ",\n".join(j(m) for m in sorted(meals, key=lambda m: (m[0][1], m[0]))) + "\n];")
print("// не возвращаются при крафте (maxreturnamount = 0)\nconst MEAL_NORET = " + j(sorted(noret)) + ";")
print("Object.assign(RU_NAMES, " + j(names) + ");")

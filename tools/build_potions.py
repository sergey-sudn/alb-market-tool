# Собирает potions.js — зачарованные зелья .1–.3 для вкладки «Зелья» (обычные .0 лежат в app.js, POTS).
# Запуск: python3 tools/build_potions.py items.json > potions.js   (github.com/ao-data/ao-bin-dumps)
# Экстракт (T1_ALCHEMY_EXTRACT_LEVEL1–3) пишем сразу редкими останками, из которых его делают: 1 / 3 / 9 шт. — готовый почти всегда дороже
import json, sys
items = json.load(open(sys.argv[1]))["items"]
L = lambda x: x if isinstance(x, list) else ([] if x is None else [x])
out = []
for x in L(items["consumableitem"]):
    uid = x["@uniquename"]
    if "_POTION_" not in uid: continue
    for e in L((x.get("enchantments") or {}).get("enchantment")):
        q, lvl = L(e["craftingrequirements"])[0], int(e["@enchantmentlevel"])
        ing, val = [], 0
        for r in L(q["craftresource"]):
            i, n = r["@uniquename"], int(r["@count"])
            if "ALCHEMY_EXTRACT" in i: ing.append(["T1_ALCHEMY_COMMON", n * 3 ** (lvl - 1)])
            else:
                ing.append([i, n])
                if "_ALCHEMY_RARE_" not in i: val += n * 40
        k = int(q.get("@amountcrafted", 1))
        out.append([f"{uid}@{lvl}", int(q["@craftingfocus"]), k, ing, val / k])
j = lambda v: json.dumps(v, separators=(",", ":"))
print("/* Зачарованные зелья из игровых данных — собрано tools/build_potions.py, руками не править.\n   [id, фокус за 1 шт., зелий за крафт, [[ингредиент, кол-во]…], ценность 1 шт. (для платы станка)] */")
print("const POTS_ENCH = [\n" + ",\n".join(j(m) for m in sorted(out, key=lambda m: (m[0][1], m[0]))) + "\n];")

Z = {"Mc": 115, "Lv": 116, "Ts": 117, "Og": 118}
NOBLE = [2, 10, 18, 36, 54, 86, 118]
def group(z):                                  # p-block: count back from the noble gas ending the period
    end = min(n for n in NOBLE if n >= z)
    assert end - z <= 5
    return 18 - (end - z)
for z, grp in {7: 15, 83: 15, 8: 16, 84: 16, 9: 17, 85: 17, 10: 18, 86: 18}.items():
    assert group(z) == grp                     # sanity: N Bi, O Po, F At, Ne Rn
family = {"A": 15, "B": 16, "C": 17, "D": 18}
list2 = {"I": "Ts", "II": "Og", "III": "Lv", "IV": "Mc"}
truth = {f: next(r for r, e in list2.items() if group(Z[e]) == n) for f, n in family.items()}
options = {"A": "IV I II III", "B": "IV III I II", "C": "III I IV II", "D": "II III IV I"}
match = [k for k, v in options.items() if dict(zip("ABCD", v.split())) == truth]
assert len(match) == 1
print(match[0])

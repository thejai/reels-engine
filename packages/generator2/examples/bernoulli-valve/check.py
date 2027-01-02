from sympy import symbols, solve, Eq, sqrt, simplify, Rational
d, rho, v = symbols("d rho v", positive=True)          # d = P1 - P2
sol = solve(Eq(d, Rational(1, 2)*rho*v**2), v)         # Bernoulli, horizontal pipe, v = 0 when closed
assert len(sol) == 1
V = sol[0]
assert simplify(V.subs(d, 4*d)/V) == 2                 # comment question: 4x drop -> 2x speed
options = {"A": sqrt(d), "B": d**2, "C": d**4, "D": d}
match = [k for k, f in options.items() if not simplify(V/f).has(d)]   # proportional = ratio free of d
assert len(match) == 1
print(match[0])

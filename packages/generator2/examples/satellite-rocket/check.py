from sympy import symbols, solve, Eq, Rational as Q, simplify, sqrt
G, M, R, m, u = symbols("G M R m u", positive=True)
v2 = symbols("v2")
v2 = solve(Eq(m*u**2/2 - G*M*m/R, m*v2/2 - G*M*m/(2*R)), v2)[0]   # energy: surface -> 2R
assert simplify(v2 - (u**2 - G*M/R)) == 0
v0sq = G*M/(2*R)                                                  # circular orbit at 2R
ms, mr = Q(9, 10)*m, m/10
kx, ky = ms/mr, m/mr                                              # rocket vx = kx*v0 (backwards), vy = ky*v (up)
assert (kx, ky) == (9, 10)
K = mr/2*(kx**2*v0sq + ky**2*v2)
assert simplify(sqrt(v0sq)/sqrt(G*M/R) - 1/sqrt(2)) == 0          # comment question: 1/sqrt2 times
options = {"A": m/20*(u - sqrt(2*G*M/(3*R)))**2, "B": 5*m*(u**2 - Q(119, 200)*G*M/R),
           "C": 3*m/8*(u + sqrt(5*G*M/(6*R)))**2, "D": m/20*(u**2 + Q(113, 200)*G*M/R)}
match = [k for k, f in options.items() if simplify(K - f) == 0]
assert len(match) == 1
print(match[0])

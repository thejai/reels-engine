from sympy import sin, cos, rad, simplify, symbols, sqrt, Rational
u, g = symbols("u g", positive=True)
H = lambda d: u**2 * sin(rad(d))**2 / (2*g)
X = lambda d: 2*u**2 * sin(rad(d))*cos(rad(d)) / g
T = lambda d: 2*u*sin(rad(d)) / g
assert simplify(X(30) - X(60)) == 0            # hook claim: same range
assert simplify(T(30)/T(60) - 1/sqrt(3)) == 0  # comment question: 1 : sqrt 3
options = {"A": 1, "B": 1/sqrt(3), "C": Rational(1, 3), "D": 3}
match = [k for k, v in options.items() if simplify(H(30)/H(60) - v) == 0]
assert len(match) == 1
print(match[0])

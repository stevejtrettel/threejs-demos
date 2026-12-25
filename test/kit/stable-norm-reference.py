"""Reference values for stable-norm.test.mjs, in 200-digit decimal arithmetic.

Independent of the kit: traces come from products of explicit matrices, every
primitive class is found by a search over integers, and support lines, their
intersections and the areas are computed directly, by subtraction.

Run with: python3 test/kit/stable-norm-reference.py
"""
from decimal import Decimal as D, getcontext
from functools import cache
from math import gcd

getcontext().prec = 200


def multiply(A, B):
    (a, b, c, d), (e, f, g, h) = A, B
    return (a*e + b*g, a*f + b*h, c*e + d*g, c*f + d*h)


def torus(x, y, z):
    """Matrices with traces x, y and tr AB = z. A word for (p,q) is the product
    of the words of its Farey parents."""
    s = (z + (z*z - 4).sqrt()) / 2
    A = (x, D(-1), D(1), D(0))
    B = (D(0), s, -1/s, y)
    inverse = (A[3], -A[1], -A[2], A[0])

    def word(p, q, sign):
        u, U, v, V = (1, 0), (A if sign > 0 else inverse), (0, 1), B
        if q == 0:
            return U
        if p == 0:
            return V
        while True:
            m, M = (u[0] + v[0], u[1] + v[1]), multiply(U, V)
            side = m[0]*q - m[1]*p
            if side == 0:
                return M
            if side > 0:
                u, U = m, M
            else:
                v, V = m, M

    @cache
    def trace(p, q):
        W = word(abs(p), abs(q), 1 if p*q >= 0 else -1)
        return abs(W[0] + W[3])
    return trace


def length(t):
    return 2*((t + (t*t - 4).sqrt())/2).ln()


def areas(trace, cutoff):
    span = range(-2*cutoff, 2*cutoff + 1)
    slopes = [(p, q) for p in span for q in span
              if gcd(p, q) == 1 and p*p - p*q + q*q <= cutoff**2 and (q > 0 or (q == 0 and p > 0))]
    slopes.sort(key=lambda v: -D(v[0])/v[1] if v[1] else D('-Infinity'))
    slopes.append((-1, 0))
    inner = outer = D(0)
    for u, v in zip(slopes, slopes[1:]):
        x, y, z = trace(*u), trace(*v), trace(u[0] + v[0], u[1] + v[1])
        a, b = length(x), length(y)
        r, s = (a/2).exp(), (b/2).exp()
        alpha = 2*((z - y/r)/(r - 1/r)).ln()
        beta = 2*((z - x/s)/(s - 1/s)).ln()
        # Support lines (a, alpha) and (beta, b) in the basis u, v.
        det = a*b - alpha*beta
        tip = ((b - alpha)/det, (a - beta)/det)
        inner += 1/(a*b)
        outer += tip[1]/a + tip[0]/b
    return inner, outer - inner


def simplex(alpha, beta):
    alpha, beta = D(alpha), D(beta)
    gamma = 1 - alpha - beta
    return 1/(beta*gamma).sqrt(), 1/(alpha*gamma).sqrt(), 1/(alpha*beta).sqrt()


if __name__ == '__main__':
    for point in [None, ('0.45', '0.35'), ('0.499', '0.4995')]:
        trace = torus(D(3), D(3), D(3)) if point is None else torus(*simplex(*point))
        for cutoff in [1, 2, 4, 8, 16]:
            inner, excess = areas(trace, cutoff)
            print(point, cutoff, f'{inner:.19f} {excess:.17e}')

"""Reference values for test/kit/lattices.test.mjs, in long decimal arithmetic.

Run `python3 test/kit/lattices-reference.py > test/kit/lattices-reference.json`.
It needs only the standard library. Every value comes from the defining series in
the basis given, summed until nothing is left. Nothing is reduced and no modular
transformation is used, so the kit's reduction is checked by a different route.
"""
import json
from decimal import Decimal as D, getcontext
from multiprocessing import Pool


def pi():
    """Gauss and Legendre's iteration."""
    a, b, t, p = D(1), 1 / D(2).sqrt(), D(1) / 4, D(1)
    for _ in range(12):
        a, b, t, p = (a + b) / 2, (a * b).sqrt(), t - p * ((a - b) / 2) ** 2, 2 * p
    return (a + b) ** 2 / (4 * t)


class C:
    def __init__(self, re, im=0):
        self.re, self.im = D(re), D(im)

    def __add__(self, w):
        w = lift(w)
        return C(self.re + w.re, self.im + w.im)

    def __sub__(self, w):
        w = lift(w)
        return C(self.re - w.re, self.im - w.im)

    def __mul__(self, w):
        w = lift(w)
        return C(self.re * w.re - self.im * w.im, self.re * w.im + self.im * w.re)

    def __truediv__(self, w):
        w = lift(w)
        size = w.re ** 2 + w.im ** 2
        return C((self.re * w.re + self.im * w.im) / size, (self.im * w.re - self.re * w.im) / size)

    def __pow__(self, n):
        result = C(1)
        for _ in range(n):
            result = result * self
        return result

    def size(self):
        return max(abs(self.re), abs(self.im))


def lift(w):
    return w if isinstance(w, C) else C(w)


def exp(z):
    """Taylor's series after halving the argument 40 times."""
    small = z / 2 ** 40
    term = total = C(1)
    n = 1
    while term.size() > D(10) ** -(getcontext().prec + 5):
        term = term * small / n
        total = total + term
        n += 1
    for _ in range(40):
        total = total * total
    return total


def count(im, digits, offset=0):
    """Rows needed for |q|^n below 10^-digits."""
    return int(D(digits) * D('2.4') / (2 * PI * im)) + offset + 5


def weierstrass(w1, w2, z):
    tau, u = w2 / w1, z / w1
    turn = C(0, 2 * PI)
    q, w = exp(turn * tau), exp(turn * u)
    far = int(abs(u.im / tau.im)) + 2
    n = count(tau.im, DIGITS, far)
    e2 = e4 = e6 = C(0)
    power = C(1)
    p, dp = w / (C(1) - w) ** 2, w * (C(1) + w) / (C(1) - w) ** 3
    zeta = C(D(1) / 2) + w / (C(1) - w)
    sigma = exp(turn * u / 2) * (C(1) - C(1) / w) / turn
    for k in range(1, n):
        power = power * q
        row = power / (C(1) - power)
        e2, e4, e6 = e2 + row * k, e4 + row * k ** 3, e6 + row * k ** 5
        up, down = power * w, power / w
        above, below = C(1) - up, C(1) - down
        p = p + up / above ** 2 + down / below ** 2
        dp = dp + up * (C(1) + up) / above ** 3 - down * (C(1) + down) / below ** 3
        zeta = zeta + up / above - down / below
        sigma = sigma * above * below / (C(1) - power) ** 2
    E2, E4, E6 = C(1) - e2 * 24, C(1) + e4 * 240, C(1) - e6 * 504
    eta = E2 * (PI ** 2 / 3)
    g2, g3 = E4 * (4 * PI ** 4 / 3) / w1 ** 4, E6 * (8 * PI ** 6 / 27) / w1 ** 6
    discriminant = g2 ** 3 - g3 ** 2 * 27
    return {
        'g2': g2, 'g3': g3, 'discriminant': discriminant,
        'j': g2 ** 3 * 1728 / discriminant,
        'eta1': eta / w1, 'eta2': (eta * tau - turn) / w1,
        'wp': turn ** 2 * (p + D(1) / 12 - doubled(q, n) * 2) / w1 ** 2,
        'wpPrime': turn ** 3 * dp / w1 ** 3,
        'zeta': (eta * u - turn * zeta) / w1,
        'sigma': sigma * exp(eta * u * u / 2) * w1,
    }


def doubled(q, n):
    total, power = C(0), C(1)
    for _ in range(1, n):
        power = power * q
        total = total + power / (C(1) - power) ** 2
    return total


def theta(tau, a, b, z):
    turn = C(0, PI)
    middle = -z.im / tau.im - a
    reach = int((D(DIGITS) * D('2.4') / (PI * tau.im)).sqrt()) + 3
    total = C(0)
    for n in range(int(middle) - reach, int(middle) + reach + 1):
        k = n + a
        total = total + exp(turn * (tau * k * k + (z + b) * 2 * k))
    return total


def plain(v):
    if isinstance(v, C):
        return [float(v.re), float(v.im)]
    if isinstance(v, D):
        return float(v)
    return v


def record(inputs, outputs):
    return {k: plain(v) for k, v in {**inputs, **outputs}.items()}


# Inputs are written as the doubles that the test will read back.
def c(re, im):
    return C(D(float(re)), D(float(im)))


LATTICES = [
    # Reduced, square, hexagonal up to rounding, rectangular, near the cusp.
    ((1, 0), (0.2, 1.3)), ((1, 0), (0, 1)), ((1, 0), (-0.5, 0.8660254037844386)),
    ((1, 0), (0, 2.5)), ((1, 0), (0.37, 12)), ((1, 0), (0.1, 40)),
    # Not reduced, toward the real axis.
    ((1, 0), (0.41, 0.35)), ((1, 0), (0.333, 0.1)), ((1, 0), (-0.62, 0.05)), ((1, 0), (0.7071, 0.02)),
    # Far to the side, and with a first period that is not 1.
    ((1, 0), (7.3, 1.1)), ((0.3, -1.7), (2.9, 0.4)), ((1e-3, 2e-3), (-3e-3, 1e-3)),
]
# z = s ω₁ + t ω₂. The last two are near a pole and near a half period.
PLACES = [(0.31, 0.17), (-0.45, 0.48), (0.5, 0.25), (2.7, -1.6), (1e-4, 2e-4), (0.500001, 0.0)]
THETAS = [
    ((0, 1), (0.0, 0.0), (0, 0)), ((0.2, 1.3), (0.5, 0.5), (0.31, 0.17)), ((0.41, 0.35), (0.25, 0.7), (0.2, 0.1)),
    ((0.333, 0.1), (0.5, 0.0), (0.4, -0.05)), ((-0.62, 0.05), (0.125, 0.375), (1.2, 0.03)),
    ((7.3, 1.1), (0.5, 0.5), (0.7, 1.9)), ((0.7071, 0.02), (0.0, 0.5), (0.15, 0.01)), ((0.1, 40), (0.5, 0.0), (0.2, 3)),
    ((0.23, 1.4), (1 / 3, 0.0), (0.6, 0.9)), ((0.03, 0.4), (-0.7, 1.9), (-1.1, 0.8)),
]



def functions_of(periods):
    global PI, DIGITS
    w1, w2 = periods
    ratio = c(*w2) / c(*w1)
    # Δ can be smaller than g₂³ by e^{−2π/Im τ}, so carry that many more digits.
    DIGITS = 80 + int(3 / min(ratio.im, D(1))) + int(3 * ratio.im)
    getcontext().prec = DIGITS
    PI = pi()
    first, second = c(*w1), c(*w2)
    rows = []
    for s, t in PLACES:
        exact = first * D(s) + second * D(t)
        z = c(exact.re, exact.im)
        rows.append(record({'periods': [w1, w2], 'at': [s, t], 'z': z}, weierstrass(first, second, z)))
    return rows


def theta_at(place):
    global PI, DIGITS
    tau, (a, b), z = place
    DIGITS = getcontext().prec = 80
    PI = pi()
    value = theta(c(*tau), D(a), D(b), c(*z))
    return record({'tau': tau, 'characteristics': [a, b], 'z': z}, {'value': value})


if __name__ == '__main__':
    with Pool(4) as pool:
        functions = [row for rows in pool.map(functions_of, LATTICES, chunksize=1) for row in rows]
        thetas = pool.map(theta_at, THETAS)
    print('{"functions": [')
    print(',\n'.join(json.dumps(r) for r in functions))
    print('], "thetas": [')
    print(',\n'.join(json.dumps(r) for r in thetas))
    print(']}')

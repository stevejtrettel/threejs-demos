"""Optional numerical cross-check against a system LP64 LAPACK with dgelss_."""

import json
import subprocess
from ctypes import CDLL, byref, c_double, c_int
from ctypes.util import find_library
from math import hypot
from pathlib import Path
from random import Random

library = find_library("Accelerate") or find_library("lapack")
if not library:
    raise SystemExit("Requires Apple Accelerate or a system LAPACK library")
dgelss = CDLL(library).dgelss_
dgelss.restype = None
rtol = 1e-12


def reference(matrix, rhs):
    m, n = len(matrix), len(matrix[0])
    # DGELSS overwrites the column-major input and returns x in the first n rows of b.
    a = (c_double * (m*n))(*(x for col in zip(*matrix) for x in col))
    b = (c_double * max(m, n))(*rhs)
    values = (c_double * min(m, n))()
    work = (c_double * 8192)()
    rank, info = c_int(), c_int()
    dgelss(byref(c_int(m)), byref(c_int(n)), byref(c_int(1)),
           a, byref(c_int(m)), b, byref(c_int(len(b))), values, byref(c_double(rtol)),
           byref(rank), work, byref(c_int(len(work))), byref(info))
    if info.value:
        raise RuntimeError(f"DGELSS returned INFO={info.value}")
    return rank.value, b[:n], values


def systems():
    rng = Random(5718)

    def vector(size):
        return [rng.uniform(-1, 1) for _ in range(size)]

    shapes = [(1, 1), (1, 6), (6, 1), (4, 4), (3, 7), (7, 3), (9, 9), (13, 24), (31, 15)]
    for m, n in shapes:
        d = min(m, n)
        for r in sorted({1, d, max(1, d//2)}):
            for _ in range(3):
                left = [vector(r) for _ in range(m)]
                right = [vector(r) for _ in range(n)]
                matrix = [[sum(i*j for i, j in zip(x, y)) for y in right] for x in left]
                rhs = vector(m)
                for k in [1e-220, 1, 1e220]:
                    yield [[k*x for x in row] for row in matrix], [k*y for y in rhs]


def compare():
    cases = list(systems())
    code = """
        import { matrix } from 'kit/math'
        import { readFileSync } from 'node:fs'
        const { cases, rtol } = JSON.parse(readFileSync(0, 'utf8'))
        console.log(JSON.stringify(cases.map(([a,b]) => {
            const f = matrix(a).svd({rtol})
            return [f.rank, [...f.solve(b)], f.values]
        })))
    """
    result = subprocess.check_output(
        ["node", "--input-type=module", "-e", code], cwd=Path(__file__).resolve().parents[3],
        input=json.dumps(dict(cases=cases, rtol=rtol)), text=True)
    errors, spectra = [], []
    for i, (rank, x, values) in enumerate(json.loads(result)):
        expected, y, sigma = reference(*cases[i])
        if rank != expected:
            raise AssertionError(f"Case {i} has rank {rank}, LAPACK reports {expected}")
        errors.append(hypot(*(p-q for p, q in zip(x, y))) / max(1, hypot(*y)))
        spectra.append(max(abs(p-q) for p, q in zip(values, sigma)) / sigma[0])
    print(f"{len(errors)} systems agree on rank at rtol={rtol}")
    print("Maximum ||x - x_ref|| / max(1, ||x_ref||)", max(errors))
    print("Maximum |sigma_i - sigma_ref_i| / sigma_ref_max", max(spectra))
    if len(errors) != len(cases) or max(errors) > 1e-9 or max(spectra) > 1e-12:
        raise AssertionError("Unexpected discrepancy with LAPACK")


if __name__ == "__main__":
    compare()

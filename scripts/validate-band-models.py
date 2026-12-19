#!/usr/bin/env python3
"""Independent NumPy reference for the browser's eigensolver and model matrices.
Run from any directory: python3 scripts/validate-band-models.py (requires NumPy).
No external data/network and no output files are required.
"""
from pathlib import Path
import json
import subprocess
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
rng = np.random.default_rng(1729)
items = []
for n in [1, 2, 7, 25, 76]:
    z = rng.normal(size=(n, n)) + 1j * rng.normal(size=(n, n))
    h = (z + z.conj().T) / 2
    items.append({'name': f'random-{n}', 'real': h.real.ravel().tolist(), 'imag': h.imag.ravel().tolist(), 'n': n})
script = """
const fs=require('node:fs'),N=require('./js/spectral-numerics.js'),B=require('./js/band-models.js');
const cases=JSON.parse(fs.readFileSync(0,'utf8'));
const random=cases.map(h=>N.hermitianEigenvalues(h.real,h.imag,h.n));
const bm=[];
for(const theta of [1.05,2])for(const cutoff of [2,3]){
 const model=new B.BMModel({theta,cutoff});
 for(const k of [[0,0],[Math.sqrt(3)/2,.5],[0,.5],[.23,.37]])bm.push({theta,cutoff,k,e:model.energies(...k)});
}
const harper=[];
for(const [p,q] of [[0,1],[1,2],[2,5],[4,9]])harper.push({p,q,e:B.eigenvalues(B.harper(p,q,.7,.82,.31))});
process.stdout.write(JSON.stringify({random,bm,harper}));
"""
js = json.loads(subprocess.run(['node', '-e', script], cwd=ROOT, input=json.dumps(items), text=True, capture_output=True, check=True).stdout)
max_error = 0.0

def compare(reference, actual):
    global max_error
    error = float(np.max(np.abs(np.linalg.eigvalsh(reference) - actual)))
    max_error = max(max_error, error)
    assert error < 1e-8, error

for item, actual in zip(items, js['random']):
    h = np.array(item['real']).reshape(item['n'], -1) + 1j * np.array(item['imag']).reshape(item['n'], -1)
    compare(h, actual)

# Build the BM operator independently with 2x2 Pauli blocks and Kronecker products.
sx = np.array([[0, 1], [1, 0]], complex)
sy = np.array([[0, -1j], [1j, 0]], complex)
for case in js['bm']:
    theta = np.deg2rad(case['theta']); radius = case['cutoff']
    kt = 8 * np.pi / (3 * .246) * np.sin(theta / 2)
    labels = [(m, n) for m in range(-radius, radius + 1) for n in range(-radius, radius + 1) if max(abs(m), abs(n), abs(m + n)) <= radius]
    count = len(labels); h = np.zeros((4 * count, 4 * count), complex)
    for layer in range(2):
        phi = (1 - 2 * layer) * theta / 2
        rotation = np.array([[np.cos(phi), np.sin(phi)], [-np.sin(phi), np.cos(phi)]])
        for g, (m, n) in enumerate(labels):
            momentum = np.array(case['k']) + np.array([(m - n) * np.sqrt(3) / 2, 1.5 * (m + n) - layer])
            px, py = rotation @ momentum
            start = 2 * (layer * count + g)
            h[start:start+2, start:start+2] = -600 * kt * (px * sx + py * sy)
    coupling = np.zeros((2 * count, 2 * count), complex)
    for j, offset in enumerate([(0, 0), (1, 0), (0, 1)]):
        connections = np.zeros((count, count))
        for i, a in enumerate(labels):
            for l, b in enumerate(labels):
                if b == (a[0] + offset[0], a[1] + offset[1]): connections[i, l] = 1
        phi = 2 * np.pi * j / 3
        coupling += np.kron(connections, 80 * np.eye(2) + 110 * (np.cos(phi) * sx + np.sin(phi) * sy))
    h[:2*count, 2*count:] = coupling; h[2*count:, :2*count] = coupling.conj().T
    compare(h, case['e'])

for case in js['harper']:
    p, q = case['p'], case['q']; h = np.diag(-1.4 * np.cos(2 * np.pi * p * np.arange(q) / q + .31)).astype(complex)
    for i in range(q):
        value = -np.exp(1j * (.82 if i == q-1 else 0)); j = (i + 1) % q
        h[i, j] += value; h[j, i] += value.conjugate()
    compare(h, case['e'])
print(json.dumps({'cases': len(items) + len(js['bm']) + len(js['harper']), 'maximum_eigenvalue_error': max_error, 'tolerance': 1e-8, 'passed': True}, indent=2))

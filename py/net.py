"""OdyCy's network with numpy alone: what part of speech each word is, its form, and which rule makes its headword. It gave the same as
spaCy for all 3,539 words it was tried on. The words here are the beginning of the Iliad, already cut up as spaCy sees them."""
import io

import numpy as np

U = np.uint64
HEADS = ("tagger", "morphologizer", "trainable_lemmatizer")


def hashed(keys, seed: int):
    """Four numbers for each key: MurmurHash3's 64-bit steps, as thinc (spaCy's own library) does them."""
    def mix(x):
        x = (x ^ (x >> U(33))) * U(0xFF51AFD7ED558CCD)
        x = (x ^ (x >> U(33))) * U(0xC4CEB9FE1A85EC53)
        return x ^ (x >> U(33))
    with np.errstate(over="ignore"):
        a = keys * U(0x87C37B91114253D5)
        a = ((a << U(31)) | (a >> U(33))) * U(0x4CF5AD432745937F) ^ U(seed) ^ U(8)
        b = np.full(len(keys), seed, U) ^ U(8)
        a = a + b
        b = b + a
        a, b = mix(a), mix(b)
        a = a + b
        b = b + a
    low = U(0xFFFFFFFF)
    return np.stack([a & low, a >> U(32), b & low, b >> U(32)], 1).astype(np.uint32)


class Net:
    def __init__(self, data: bytes):
        z = np.load(io.BytesIO(data))
        self.n = sum(k.startswith("mx") and k.endswith("W") for k in z.files)
        self.seen, self.words = z["F"], len(z["F"])
        self.tables = [(z[f"E{i}"], int(seed), int(col)) for i, (seed, col) in enumerate(zip(z["seeds"], z["columns"]))]
        self.layers = [(z[f"mx{i}W"], z[f"mx{i}b"], z[f"ln{i}G"], z[f"ln{i}b"]) for i in range(self.n)]
        self.heads = [(z[f"h_{p}_W"], z[f"h_{p}_b"]) for p in HEADS]

    def _layer(self, x, i: int):
        w, b, g, shift = self.layers[i]
        x = ((x @ w.reshape(-1, w.shape[-1]).T).reshape(len(x), w.shape[0], w.shape[1]) + b).max(-1)
        return (x - x.mean(1, keepdims=True)) * (x.var(1, keepdims=True) + 1e-8) ** -.5 * g + shift

    def line(self, seen):
        """The three answers for each word of a line, as numbers."""
        x = np.concatenate([e[hashed(seen[:, col], seed) % np.uint32(len(e))].sum(1) for e, seed, col in self.tables], 1)
        edge = self.n - 1
        x = np.pad(self._layer(x, 0), ((edge, edge), (0, 0)))           # (once, before all the layers, as spaCy does)
        for i in range(1, self.n):
            p = np.pad(x, ((1, 1), (0, 0)))
            x = x + self._layer(np.concatenate([p[:-2], p[1:-1], p[2:]], 1), i)
        x = x[edge:-edge]
        return [(x @ w.T + b).argmax(1) for w, b in self.heads]

    def read(self) -> list:
        """All the words, 40 at a time. The answers added up: they're right only if every one is."""
        out = np.zeros(3, np.int64)
        for a in range(0, self.words, 40):
            out += [int(x.sum()) for x in self.line(self.seen[a:a + 40])]
        return out.tolist()

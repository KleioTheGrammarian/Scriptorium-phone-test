// The network of OdyCy and LatinCy, which says of each word which form it is in its sentence (scriptorium/importing/by_network.py, where
// it's written in Python as well). It's a few hundred thousand multiplications for each word. All but a few of them are done by times(),
// for which the browser has a quick way: a WebAssembly of a hundred and fifty bytes, that does sixteen at once.
const FIRST = 3;                                       // rules for a headword that it chooses

/** What Python hands over is bytes; here they're numbers. */
const as = (Kind, bytes) => new Kind(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));

/** The quick times(), as it's written in WebAssembly's own numbers: for each row, the sum of w[i] * x[i], and b's one number for it. All of
 * its places are in bytes, and a row has 16 numbers, or 32, or 48…. Null if the browser can't. */
function quick(memory) {
  const get = n => [0x20, n], set = n => [0x21, n], tee = n => [0x22, n], num = n => [0x41, n], add = 0x6a, V = 0xfd, zero = [...num(0), V, 0x11];
  const [w, x, b, out, rows, wide, end, at, s] = [0, 1, 2, 3, 4, 5, 6, 7, 8], move = (n, by) => [...get(n), ...num(by), add, ...set(n)];
  const load = k => [V, 0x00, 2, 16 * k], times = [V, 0xe6, 1], plus = [V, 0xe4, 1], lane = n => [V, 0x1f, n], four = [0, 1, 2, 3];
  const body = [2, 2, 0x7f, 4, 0x7b,                                                        // (its own: two places, and four sums of four)
    0x03, 0x40,                                                                             // for each row
    ...get(x), ...tee(at), ...get(wide), add, ...set(end), ...four.flatMap(k => [...zero, ...set(s + k)]),
    0x03, 0x40, ...four.flatMap(k => [...get(s + k), ...get(w), ...load(k), ...get(at), ...load(k), ...times, ...plus, ...set(s + k)]),      // sixteen numbers of it
    ...get(w), 0x41, 0xc0, 0, add, ...set(w), ...get(at), 0x41, 0xc0, 0, add, ...tee(at), ...get(end), 0x49, 0x0d, 0, 0x0b,                  // (0xc0, 0: 64)
    ...get(out), ...get(s), ...get(s + 1), ...plus, ...get(s + 2), ...plus, ...get(s + 3), ...plus, ...set(s),
    ...four.flatMap(k => [...get(s), ...lane(k), ...k ? [0x92] : []]), ...get(b), 0x2a, 2, 0, 0x92, 0x38, 2, 0,
    ...move(b, 4), ...move(out, 4), ...get(rows), ...num(1), 0x6b, ...tee(rows), 0x0d, 0, 0x0b, 0x0b];
  const size = n => n < 128 ? [n] : [n & 127 | 128, n >> 7], part = (id, ...its) => [id, ...size(its.length), ...its];
  const code = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...part(1, 1, 0x60, 6, ...Array(6).fill(0x7f), 0), ...part(2, 1, 1, 0x6d, 1, 0x6d, 2, 0, 1), ...part(3, 1, 0),
    ...part(7, 1, 1, 0x66, 0, 0), ...part(10, 1, ...size(body.length), ...body)];
  try { return new WebAssembly.Instance(new WebAssembly.Module(new Uint8Array(code)), { m: { m: memory } }).exports.f; } catch { return null; }
}

export class Network {
  #given = {};                                         // the tables as they came
  #at = {};                                            // where each of the large ones is among the numbers, in fours of bytes
  #first = new Float32Array(0);                        // what the first layer makes of each word that's known, one after another
  #known = 0;
  #f;                                                  // all the numbers
  #quick = null;

  /** Take a table: its numbers, of one byte or two, and what each row's are to be multiplied by. */
  load(name, rows, columns, size, data, scale) {
    this.#given[name] = { rows, columns, its: as(size === 1 ? Int8Array : Int16Array, data), by: as(Float32Array, scale) };
  }

  /** That was all: how many layers there are after the first, how many tables of letters, and whether there are vectors. slowly: for the tests. */
  ready(layers, kinds, vectors, slowly = false) {
    const all = this.#given, wide = all.n0.columns, large = Object.keys(all).filter(k => /^[wbnml]/.test(k));
    let n = 0;
    for (const k of [...large, 'x', 'y']) { this.#at[k] = n; n += k in all ? all[k].its.length : Math.max(all.w0.columns, all.w0.rows, all.m.rows, all.l.rows) + 16; n += -n & 15; }
    this.free = n;                                     // (what's after that is for the words that are being read)
    const memory = slowly || typeof WebAssembly === 'undefined' ? { buffer: new ArrayBuffer(4 * n + 2 ** 19) } : new WebAssembly.Memory({ initial: Math.ceil((4 * n + 2 ** 19) / 65536) });
    this.#f = new Float32Array(memory.buffer);
    this.#quick = slowly ? null : quick(memory);
    for (const k of large) { const { rows, columns, its, by } = all[k]; for (let r = 0, i = 0; r < rows; r++) for (let c = 0; c < columns; c++, i++) this.#f[this.#at[k] + i] = its[i] * by[r]; }
    for (const k of large) all[k] = { rows: all[k].rows, columns: all[k].columns };
    Object.assign(this, { layers, kinds, vectors, wide });
  }

  /** Whether it has the quick way. */
  get fast() { return !!this.#quick; }

  /** The words that are known are forgotten, as there are very many of them. */
  forget() { this.#first = new Float32Array(0); this.#known = 0; }

  /** For each row of a table, the sum of it times x, and what's to be added to it: into y. */
  #times(name, b, x) {
    const { rows, columns } = this.#given[name], w = this.#at[name], y = this.#at.y, add = this.#at[b], f = this.#f;
    if (this.#quick && !(columns & 15)) { this.#quick(4 * w, 4 * x, 4 * add, 4 * y, rows, 4 * columns); return; }
    for (let r = 0, i = w; r < rows; r++) { let sum = 0; for (let j = x; j < x + columns; j++) sum += f[i++] * f[j]; f[y + r] = sum + f[add + r]; }
  }

  /** One layer: from x, where it begins among the numbers, into `out` at `to`, on top of what's there. */
  #layer(n, x, out, to) {
    const { wide } = this, pieces = this.#given[`w${n}`].rows / wide, norm = this.#at[`n${n}`], y = this.#at.y, f = this.#f;
    this.#times(`w${n}`, `b${n}`, x);
    let sum = 0, far = 0;
    for (let k = 0, r = y; k < wide; k++) { let best = f[r++]; for (let p = 1; p < pieces; p++, r++) if (f[r] > best) best = f[r]; f[y + k] = best; sum += best; }
    const mean = sum / wide;
    for (let k = 0; k < wide; k++) far += (f[y + k] - mean) ** 2;
    const by = 1 / Math.sqrt(far / wide + 1e-8);
    for (let k = 0; k < wide; k++) out[to + k] += (f[y + k] - mean) * by * f[norm + k] + f[norm + wide + k];
  }

  /** Take words that weren't known: for each, four rows of each table of letters, and its rows of the vectors: those of all of them, with where
   * each word's end. */
  words(rows, more, ends) {
    rows = as(Uint32Array, rows); more = as(Uint32Array, more); ends = as(Uint32Array, ends);
    const { wide, kinds } = this, n = rows.length / (4 * kinds), x = this.#at.x, had = this.#first, f = this.#f;
    if (had.length < (this.#known + n) * wide) { this.#first = new Float32Array(Math.max(2 * had.length, (this.#known + n) * wide)); this.#first.set(had); }
    const add = ({ its, by }, row, to, times) => { for (let c = 0, i = row * wide; c < wide; c++, i++) f[to + c] += its[i] * by[row] * times; };
    for (let k = 0, i = 0, from = 0; k < n; k++) {
      f.fill(0, x, x + this.#given.w0.columns);
      for (let t = 0; t < kinds; t++) for (let r = 0; r < 4; r++) add(this.#given[`e${t}`], rows[i++], x + t * wide, 1);
      if (this.vectors) { for (let j = from; j < ends[k]; j++) add(this.#given.v, more[j], x + kinds * wide, 1 / (ends[k] - from)); from = ends[k]; }
      this.#layer(0, x, this.#first, this.#known++ * wide);
    }
  }

  /** Read the words from one to another of some, each by its number: for each, which form it is, and if it's wanted, the rules for its headword. */
  read(ids, start, end, wants) {
    ids = as(Uint32Array, ids);
    const { wide, layers } = this, n = ids.length + 2 * layers, whole = (n + 2) * wide, f = this.#f;       // (with as many nothings around them as there are layers, and one more)
    if (this.free + 2 * whole > f.length) throw new Error(`${ids.length} words are too many to read at once`);
    let x = this.free, y = x + whole;
    f.fill(0, x, y);
    for (let k = 0; k < ids.length; k++) f.set(this.#first.subarray(ids[k] * wide, (ids[k] + 1) * wide), x + (k + layers + 1) * wide);
    for (let l = 1; l <= layers; l++) {
      f.copyWithin(y, x, x + whole);
      for (let k = 0; k < n; k++) this.#layer(l, x + k * wide, f, y + (k + 1) * wide);
      [x, y] = [y, x];
    }
    const out = new Uint32Array((end - start) * (1 + FIRST));
    for (let k = start, i = 0; k < end; k++, i += 1 + FIRST) {
      const at = x + (k + layers + 1) * wide;
      out[i] = this.#best('m', at, 1)[0];
      if (wants[k - start]) out.set(this.#best('l', at, FIRST), i + 1);
    }
    return new Uint8Array(out.buffer);
  }

  /** The likeliest answers, the first one first. */
  #best(name, x, n) {
    this.#times(name, `b${name}`, x);
    const y = this.#at.y, end = y + this.#given[name].rows, f = this.#f, found = [];
    while (found.length < n) {
      let best = y;
      for (let r = y + 1; r < end; r++) if (f[r] > f[best]) best = r;
      found.push(best - y);
      f[best] = -Infinity;
    }
    return found;
  }
}

// Lays pictures out in rows that fill the width while every one keeps its own shape, so nothing is cropped.
// Used when the pages are built, and again in the browser when the portfolio is filtered.
// shapes: width divided by height for each item. Gives back rows: { at: [which items], big: which one is large, right: large one on the right, w: [widths] }
globalThis.mosaic = shapes => {
  const out = [], n = shapes.length, SIZE = [3, 2, 3, 3]; let i = 0, k = 0;
  while (i < n) {
    const left = n-i; let s = SIZE[k%4]; if (left <= 4) s = left; else if (left-s === 1) s = s === 2 ? 3 : 2;
    const at = Array.from({ length: s }, (_, x) => i+x), a = at.map(x => shapes[x]), flat = s < 3 || a.every(x => x < 1) || k%4 === 3 && left !== 4;
    if (flat) out.push({ at, w: a });
    else {
      // one large item beside a column of smaller ones, both exactly as tall as each other; an upright one is always the large one
      const tall = a.findIndex(x => x < 1), b = tall < 0 ? 0 : tall, rest = a.filter((_, x) => x !== b), D = 1/a[b]+rest.reduce((t, x) => t+1/x, 0), p = 1/a[b]/D, c = (1/a[b]+rest.length-1)/D;
      out.push({ at, big: b, right: k%2 === 1 || k%4 === 2, col: `calc(${(p*100).toFixed(3)}% - ${c.toFixed(4)}*var(--gp))` });
    }
    i += s; k++;
  }
  return out;
};

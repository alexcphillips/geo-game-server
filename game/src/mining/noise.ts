/**
 * Seeded 2D noise for cave generation. Every value is a pure function of
 * (seed, x, y), so a chunk is rebuilt identically every time and lines up
 * with its neighbours without either knowing about the other.
 *
 * `field` is smooth value noise (three octaves) passed through `rank`, so its
 * values spread evenly over [0, 1): "above 0.8" covers about 20% of tiles,
 * which lets data talk in shares instead of noise thresholds.
 */

/** A 32-bit hash of a seed and two whole numbers. */
export function hash(seed: number, x: number, y: number): number {
    let h = (seed ^ 0x9e3779b9) >>> 0;
    h = mix(h + Math.imul(x | 0, 0x85ebca6b));
    h = mix(h + Math.imul(y | 0, 0xc2b2ae35));
    return h;
}

function mix(value: number): number {
    let h = value >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return (h ^ (h >>> 16)) >>> 0;
}

/** A float in [0, 1) for one lattice point. */
const unit = (seed: number, x: number, y: number) => hash(seed, x, y) / 4_294_967_296;

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Value noise at a point in lattice units: [0, 1), smooth between whole coordinates. */
function valueNoise(seed: number, x: number, y: number): number {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = smooth(x - x0);
    const ty = smooth(y - y0);
    const top = unit(seed, x0, y0) + (unit(seed, x0 + 1, y0) - unit(seed, x0, y0)) * tx;
    const bottom = unit(seed, x0, y0 + 1) + (unit(seed, x0 + 1, y0 + 1) - unit(seed, x0, y0 + 1)) * tx;
    return top + (bottom - top) * ty;
}

const OCTAVES = 3;

/** Three octaves of value noise, each half the size and weight of the last. Bunched around 0.5; `rank` spreads it. */
function fractal(seed: number, x: number, y: number): number {
    let total = 0;
    let weight = 1;
    let frequency = 1;
    let weights = 0;
    for (let octave = 0; octave < OCTAVES; octave++) {
        total += valueNoise(hash(seed, octave, 0), x * frequency, y * frequency) * weight;
        weights += weight;
        weight /= 2;
        frequency *= 2;
    }
    return total / weights;
}

// How `fractal` is distributed, sampled once: every seed has the same shape.
const SAMPLES = (() => {
    const values: number[] = [];
    for (let i = 0; i < 16_384; i++) values.push(fractal(0x5eed, (i % 128) * 0.731 + 0.13, Math.floor(i / 128) * 0.617 + 0.29));
    return values.sort((a, b) => a - b);
})();

/** Where `value` falls among the samples, 0–1: roughly uniform for `fractal` output. */
function rank(value: number): number {
    let low = 0;
    let high = SAMPLES.length;
    while (low < high) {
        const middle = (low + high) >>> 1;
        if (SAMPLES[middle]! < value) low = middle + 1;
        else high = middle;
    }
    return low / SAMPLES.length;
}

/** Smooth noise over [0, 1), spread evenly, with features about `scale` tiles across. */
export function field(seed: number, x: number, y: number, scale: number): number {
    return rank(fractal(seed, x / scale, y / scale));
}

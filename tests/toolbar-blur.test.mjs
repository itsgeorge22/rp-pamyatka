import test from 'node:test';
import assert from 'node:assert/strict';
import { createToolbarBlur } from '../src/toolbar-blur.js';

const width = 240;
const height = 150;
const reach = 48;
const blur = createToolbarBlur(width, height, reach, 1);

test('a flat backdrop keeps its RGB values throughout the blur', () => {
    for (const color of [[24, 26, 27], [244, 241, 241], [34, 128, 196]]) {
        const image = new Uint8ClampedArray(width * height * 4);
        for (let i = 0; i < image.length; i += 4) image.set([...color, 255], i);
        blur(image);
        for (let i = 0; i < image.length; i += 4) {
            assert.equal(image[i], color[0]);
            assert.equal(image[i + 1], color[1]);
            assert.equal(image[i + 2], color[2]);
        }
        assert.equal(image[3], 0); // Outside the rounded end of the effect.
    }
});

test('a sharp stroke spreads into adjacent pixels progressively toward the toolbar', () => {
    const image = new Uint8ClampedArray(width * height * 4);
    const center = width / 2;
    for (let y = 0; y < height; y++) image[(y * width + center) * 4] = 255;
    blur(image);

    function spreadAt(y) {
        let mass = 0;
        let moment = 0;
        for (let x = 0; x < width; x++) {
            const offset = (y * width + x) * 4;
            const coverage = image[offset + 3] / 255;
            const original = x === center ? 255 : 0;
            const red = image[offset] * coverage + original * (1 - coverage);
            mass += red;
            moment += red * (x - center) ** 2;
        }
        return Math.sqrt(moment / mass);
    }

    assert.equal(spreadAt(0), 0);
    const outside = spreadAt(reach / 3);
    const midway = spreadAt(reach * 2 / 3);
    const edge = spreadAt(reach);
    assert.ok(outside > 0 && outside < 1);
    assert.ok(midway > outside + 1);
    assert.ok(edge > midway + 1);
});

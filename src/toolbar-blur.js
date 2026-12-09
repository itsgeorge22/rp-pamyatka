// The same kernel runs on each color channel. Its width is determined by the
// distance to the capsule, so a flat area of the guide keeps its exact color.
export function createToolbarBlur(width, height, reach, density) {
    const gain = new Float32Array(width * height);
    const coverage = new Uint8ClampedArray(width * height);
    const capRadius = height / 2 - reach * density;
    const straightHalf = (width - height) / 2;

    for (let y = 0; y < height; y++) {
        const dy = y + 0.5 - height / 2;
        for (let x = 0; x < width; x++) {
            const dx = Math.max(0, Math.abs(x + 0.5 - width / 2) - straightHalf);
            const distance = Math.max(0, Math.hypot(dx, dy) - capRadius);
            const proximity = Math.max(0, 1 - distance / (reach * density));
            const sigma = 6 * proximity * proximity;
            const index = y * width + x;
            // Each of the two bidirectional passes contributes half the variance.
            const variance = (sigma * density) ** 2 / 2;
            gain[index] = variance / (variance + 1 + Math.sqrt(2 * variance + 1));
            // Hand subpixel detail back to the original, full-resolution PDF.
            coverage[index] = 255 * Math.min(1, sigma);
        }
    }

    function sweep(pixels, start, end, step) {
        let red = pixels[start * 4];
        let green = pixels[start * 4 + 1];
        let blue = pixels[start * 4 + 2];
        for (let i = start + step; i !== end; i += step) {
            const offset = i * 4;
            const weight = gain[i];
            red = pixels[offset] + weight * (red - pixels[offset]);
            green = pixels[offset + 1] + weight * (green - pixels[offset + 1]);
            blue = pixels[offset + 2] + weight * (blue - pixels[offset + 2]);
            pixels[offset] = red;
            pixels[offset + 1] = green;
            pixels[offset + 2] = blue;
        }
    }

    return function blur(pixels) {
        for (let pass = 0; pass < 2; pass++) {
            for (let y = 0; y < height; y++) {
                const row = y * width;
                sweep(pixels, row, row + width, 1);
                sweep(pixels, row + width - 1, row - 1, -1);
            }
            for (let x = 0; x < width; x++) {
                sweep(pixels, x, x + width * height, width);
                sweep(pixels, x + width * (height - 1), x - width, -width);
            }
        }
        for (let i = 0; i < coverage.length; i++) pixels[i * 4 + 3] = coverage[i];
    };
}

export function installToolbarBlur(toolbar, viewer, sheet) {
    const overlay = toolbar.querySelector('.toolbar-blur');
    const context = overlay.getContext('2d', { willReadFrequently: true });
    if (!context) return;
    let blur;
    let frame = 0;

    function requestPaint() {
        if (!frame && !overlay.hidden) frame = requestAnimationFrame(paint);
    }

    function paint() {
        frame = 0;
        const moving = toolbar.getAnimations().some(animation => animation.playState === 'running');
        if (toolbar.dataset.visibility === 'hidden' && !moving) return;
        const layers = [...sheet.children];
        if (sheet.hidden || !layers.length || layers.some(layer => !(layer.firstElementChild instanceof HTMLCanvasElement))) {
            context.clearRect(0, 0, overlay.width, overlay.height);
            return;
        }

        // Limit readback to a small patch. Its CSS size stays fixed during the menu animation.
        const density = Math.min(window.devicePixelRatio || 1, 1.5);
        const width = Math.round(overlay.clientWidth * density);
        const height = Math.round(overlay.clientHeight * density);
        if (!width || !height) return;
        if (!blur || overlay.width !== width || overlay.height !== height) {
            overlay.width = width;
            overlay.height = height;
            const reach = (overlay.clientHeight - toolbar.offsetHeight) / 2;
            blur = createToolbarBlur(width, height, reach, density);
        }

        const bounds = overlay.getBoundingClientRect();
        const scaleX = width / bounds.width;
        const scaleY = height / bounds.height;
        context.save();
        context.setTransform(scaleX, 0, 0, scaleY, -bounds.left * scaleX, -bounds.top * scaleY);
        context.fillStyle = getComputedStyle(document.documentElement).backgroundColor;
        context.fillRect(bounds.left, bounds.top, bounds.width, bounds.height);
        for (const layer of layers) {
            const source = layer.firstElementChild;
            const page = source.getBoundingClientRect();
            const rect = layer.getBoundingClientRect();
            const style = getComputedStyle(layer);
            context.globalAlpha = Number(style.opacity);
            // Fill just the margins so a fading page is composited only once.
            context.save();
            context.beginPath();
            context.rect(rect.left, rect.top, rect.width, rect.height);
            context.rect(page.left, page.top, page.width, page.height);
            context.clip('evenodd');
            context.fillStyle = style.backgroundColor;
            context.fillRect(rect.left, rect.top, rect.width, rect.height);
            context.restore();
            const left = Math.max(bounds.left, page.left);
            const top = Math.max(bounds.top, page.top);
            const cropWidth = Math.min(bounds.right, page.right) - left;
            const cropHeight = Math.min(bounds.bottom, page.bottom) - top;
            if (cropWidth > 0 && cropHeight > 0) {
                const sourceScaleX = source.width / page.width;
                const sourceScaleY = source.height / page.height;
                context.drawImage(source,
                    (left - page.left) * sourceScaleX, (top - page.top) * sourceScaleY,
                    cropWidth * sourceScaleX, cropHeight * sourceScaleY,
                    left, top, cropWidth, cropHeight);
            }
        }
        context.restore();
        let image;
        try {
            image = context.getImageData(0, 0, width, height);
        } catch (error) {
            if (error.name !== 'SecurityError') throw error;
            overlay.hidden = true;
            return;
        }
        blur(image.data);
        context.putImageData(image, 0, 0);
        if (moving || sheet.getAnimations({ subtree: true }).length) requestPaint();
    }

    // Repaint only when the pixels below the menu or the menu position change.
    new MutationObserver(requestPaint).observe(toolbar, { attributes: true, attributeFilter: ['data-visibility'] });
    new MutationObserver(requestPaint).observe(sheet, { childList: true, attributes: true, attributeFilter: ['hidden'] });
    const resize = new ResizeObserver(requestPaint);
    resize.observe(toolbar);
    resize.observe(viewer);
    viewer.addEventListener('scroll', requestPaint, { passive: true });
}

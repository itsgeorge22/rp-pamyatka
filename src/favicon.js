// Use fixed-color PNGs when the browser can observe the device theme.
const icon = document.querySelector('#favicon');
const deviceTheme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)');

if (deviceTheme) {
    function updateFavicon() {
        icon.type = 'image/png';
        icon.setAttribute('sizes', '64x64');
        icon.href = deviceTheme.matches ? './assets/favicons/light.png' : './assets/favicons/dark.png';
    }

    // Keep a single tab icon so an exact ICO size cannot override the themed PNG.
    const fallback = document.querySelector('#favicon-fallback');
    fallback.parentNode.removeChild(fallback);
    updateFavicon();
    if (deviceTheme.addEventListener) deviceTheme.addEventListener('change', updateFavicon);
    else if (deviceTheme.addListener) deviceTheme.addListener(updateFavicon);
}

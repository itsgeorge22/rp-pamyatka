// Solid background, body text and border colors from the original guide artwork.
export const guidePalettes = {
  criminal: {
    dark: { background: '#1b1818', text: '#f5f4f4', border: '#483d3d' },
    light: { background: '#f5f4f4', text: '#1b1818', border: '#8e7b7b' },
  },
  procedural: {
    dark: { background: '#141515', text: '#f4f4f6', border: '#3d4448' },
    light: { background: '#f4f4f6', text: '#141515', border: '#7b888e' },
  },
};

const placeholderPalette = {
  dark: { background: '#181818', text: '#eeeeee', border: '#505050' },
  light: { background: '#f5f5f5', text: '#181818', border: '#808080' },
};

export function applyGuidePalette(guide) {
  const palette = guidePalettes[guide] || placeholderPalette;
  for (const [theme, colors] of Object.entries(palette)) {
    for (const [role, color] of Object.entries(colors)) {
      document.documentElement.style.setProperty(`--guide-${theme}-${role}`, color);
    }
  }
}

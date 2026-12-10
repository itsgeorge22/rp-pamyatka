// Solid colors sampled from the original guide artwork.
export const guidePalettes = {
  criminal: {
    dark: { background: '#1b1818', text: '#f4f1f1', border: '#483d3d', heading: '#f17e7e' },
    light: { background: '#f4f1f1', text: '#1b1818', border: '#8e7b7b', heading: '#a51212' },
  },
  procedural: {
    dark: { background: '#181a1b', text: '#f1f3f4', border: '#3d4448', heading: '#7ecbf1' },
    light: { background: '#f1f3f4', text: '#181a1b', border: '#7b888e', heading: '#1274a5' },
  },
};

const placeholderPalette = {
  dark: { background: '#181818', text: '#eeeeee', border: '#505050', heading: '#eeeeee' },
  light: { background: '#f5f5f5', text: '#181818', border: '#808080', heading: '#181818' },
};

export function applyGuidePalette(guide) {
  const palette = guidePalettes[guide] || placeholderPalette;
  for (const [theme, colors] of Object.entries(palette)) {
    for (const [role, color] of Object.entries(colors)) {
      document.documentElement.style.setProperty(`--guide-${theme}-${role}`, color);
    }
  }
}

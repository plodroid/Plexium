// Draws a coffee pouch as inline SVG from a product's palette.

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function bagSVG(p, uid) {
  const { bag, label, ink, band } = p.palette;
  const id = `bag-${uid}`;
  const level = { light: 1, medium: 2, dark: 3 }[p.roast] || 1;
  const country = p.origin.split(', ').pop().toUpperCase();

  // Crimped heat-seal along the top edge.
  let zig = 'M30 16';
  for (let x = 30, i = 0; x <= 170; x += 5, i++) zig += ` L${x} ${i % 2 ? 11 : 15}`;
  zig += ' L170 36 L30 36 Z';
  let crimp = '';
  for (let x = 36; x <= 164; x += 6) crimp += `M${x} 18 V32 `;

  const bars = [0, 1, 2]
    .map((i) => {
      const x = 84 + i * 12;
      return i < level
        ? `<rect x="${x}" y="171" width="8" height="8" fill="${band}"/>`
        : `<rect x="${x + 0.5}" y="171.5" width="7" height="7" fill="none" stroke="${ink}" stroke-opacity=".45"/>`;
    })
    .join('');

  const fit = p.name.length > 10 ? ' textLength="94" lengthAdjust="spacingAndGlyphs"' : '';
  const body = 'M34 34 L166 34 L174 238 Q174 250 162 250 L38 250 Q26 250 26 238 Z';

  return `<svg class="bag" viewBox="0 0 200 262" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(p.name)} bag, ${p.roast} roast">
    <defs>
      <linearGradient id="${id}-shade" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stop-color="#000" stop-opacity=".24"/>
        <stop offset=".16" stop-color="#000" stop-opacity=".05"/>
        <stop offset=".46" stop-color="#fff" stop-opacity=".12"/>
        <stop offset=".84" stop-color="#000" stop-opacity=".06"/>
        <stop offset="1" stop-color="#000" stop-opacity=".28"/>
      </linearGradient>
      <linearGradient id="${id}-fold" x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stop-color="#000" stop-opacity=".16"/>
        <stop offset="1" stop-color="#000" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <path d="${body}" fill="${bag}"/>
    <path d="${zig}" fill="${bag}"/>
    <path d="${crimp}" stroke="#000" stroke-opacity=".1" stroke-width="1"/>
    <rect x="30" y="36" width="140" height="10" fill="url(#${id}-fold)"/>
    <path d="M30 36 H170" stroke="#000" stroke-opacity=".18" stroke-width="1"/>
    <path d="M45 42 L41 246 M155 42 L159 246" stroke="#000" stroke-opacity=".07" stroke-width="2" fill="none"/>
    <circle cx="100" cy="62" r="7" fill="none" stroke="#000" stroke-opacity=".16"/>
    <circle cx="100" cy="62" r="2.4" fill="#000" fill-opacity=".14"/>
    <rect x="48" y="86" width="104" height="132" fill="${label}"/>
    <text x="100" y="103" text-anchor="middle" class="bag__brand" fill="${ink}">FERMENT &amp; CO.</text>
    <path d="M62 110 H138" stroke="${ink}" stroke-opacity=".35" stroke-width=".7"/>
    <text x="100" y="140" text-anchor="middle" class="bag__name" fill="${ink}"${fit}>${esc(p.name)}</text>
    <text x="100" y="157" text-anchor="middle" class="bag__origin" fill="${ink}">${esc(country)}</text>
    ${bars}
    <rect x="48" y="198" width="104" height="20" fill="${band}"/>
    <text x="100" y="211" text-anchor="middle" class="bag__lot" fill="${label}">${esc(p.lot.toUpperCase())} · ${esc(p.roasted.toUpperCase())}</text>
    <path d="${body}" fill="url(#${id}-shade)"/>
    <path d="${zig}" fill="url(#${id}-shade)"/>
  </svg>`;
}

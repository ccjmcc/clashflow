import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const projectRoot = process.cwd();
const iconDirectory = join(projectRoot, "public", "icons");
const storeDirectory = join(projectRoot, "store-assets");

await Promise.all([
  mkdir(iconDirectory, { recursive: true }),
  mkdir(storeDirectory, { recursive: true }),
]);

const logoSvg = (size: number) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
  <defs>
    <linearGradient id="bg" x1="12" y1="10" x2="116" y2="118" gradientUnits="userSpaceOnUse">
      <stop stop-color="#8B7CF6"/>
      <stop offset="0.52" stop-color="#6252E2"/>
      <stop offset="1" stop-color="#3F349F"/>
    </linearGradient>
    <linearGradient id="flow" x1="32" y1="36" x2="101" y2="92" gradientUnits="userSpaceOnUse">
      <stop stop-color="#FFFFFF"/>
      <stop offset="1" stop-color="#A9F4E0"/>
    </linearGradient>
  </defs>
  <rect x="4" y="4" width="120" height="120" rx="30" fill="url(#bg)"/>
  <path d="M91 35C83 28 73 24 62 24C38 24 20 42 20 65C20 88 38 106 62 106C76 106 88 100 96 90"
        fill="none" stroke="url(#flow)" stroke-width="13" stroke-linecap="round"/>
  <path d="M49 54H98L84 40M98 54L84 68" fill="none" stroke="#fff" stroke-width="10"
        stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M78 79H35L47 67M35 79L47 91" fill="none" stroke="#7EE2C7" stroke-width="9"
        stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

for (const size of [16, 32, 48, 128]) {
  await sharp(Buffer.from(logoSvg(size)))
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(join(iconDirectory, `icon-${size}.png`));
}

await sharp(Buffer.from(logoSvg(128)))
  .resize(128, 128)
  .png({ compressionLevel: 9 })
  .toFile(join(storeDirectory, "icon-128.png"));

const promoSvg = (width: number, height: number, compact: boolean) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="panel" x1="0" y1="0" x2="${width}" y2="${height}" gradientUnits="userSpaceOnUse">
      <stop stop-color="#171425"/>
      <stop offset="0.62" stop-color="#28214E"/>
      <stop offset="1" stop-color="#5143BE"/>
    </linearGradient>
    <radialGradient id="halo" cx="0" cy="0" r="1" gradientTransform="translate(${width * 0.84} ${height * 0.12}) rotate(130) scale(${width * 0.47})">
      <stop stop-color="#8B7CF6" stop-opacity=".72"/>
      <stop offset="1" stop-color="#8B7CF6" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#panel)"/>
  <rect width="${width}" height="${height}" fill="url(#halo)"/>
  <circle cx="${width * 0.88}" cy="${height * 0.78}" r="${height * 0.48}" fill="none" stroke="#A99EF5" stroke-opacity=".15" stroke-width="2"/>
  <circle cx="${width * 0.88}" cy="${height * 0.78}" r="${height * 0.31}" fill="none" stroke="#7EE2C7" stroke-opacity=".14" stroke-width="2"/>
  <g transform="translate(${compact ? 34 : 100} ${compact ? 40 : 120}) scale(${compact ? 0.58 : 1.08})">${logoSvg(128).replace(/<svg[^>]*>|<\/svg>/g, "")}</g>
  <text x="${compact ? 125 : 275}" y="${compact ? 104 : 228}" fill="#FFFFFF" font-family="Inter,Arial,sans-serif" font-size="${compact ? 38 : 76}" font-weight="800" letter-spacing="-1.8">ClashFlow</text>
  <text x="${compact ? 128 : 280}" y="${compact ? 137 : 286}" fill="#BDB7D5" font-family="Inter,Arial,sans-serif" font-size="${compact ? 15 : 29}" font-weight="500">Proxy profiles &amp; smart routing for Chrome</text>
  <g transform="translate(${compact ? 128 : 280} ${compact ? 166 : 342})">
    <rect width="${compact ? 97 : 188}" height="${compact ? 30 : 54}" rx="${compact ? 15 : 27}" fill="#7EE2C7" fill-opacity=".12"/>
    <circle cx="${compact ? 15 : 27}" cy="${compact ? 15 : 27}" r="${compact ? 4 : 7}" fill="#7EE2C7"/>
    <text x="${compact ? 27 : 50}" y="${compact ? 20 : 36}" fill="#9DF0DA" font-family="Inter,Arial,sans-serif" font-size="${compact ? 11 : 20}" font-weight="700">LOCAL FIRST</text>
  </g>
</svg>`;

await Promise.all([
  sharp(Buffer.from(promoSvg(440, 280, true)))
    .png({ compressionLevel: 9 })
    .toFile(join(storeDirectory, "promo-small-440x280.png")),
  sharp(Buffer.from(promoSvg(1400, 560, false)))
    .png({ compressionLevel: 9 })
    .toFile(join(storeDirectory, "promo-marquee-1400x560.png")),
]);

await writeFile(
  join(storeDirectory, "BRAND-NOTES.txt"),
  [
    "ClashFlow brand assets",
    "Original icon: bidirectional flow arrows forming an open C.",
    "Colors: #6656E8 violet, #7EE2C7 mint, #171425 ink.",
    "Do not imply affiliation with Clash, Mihomo, or any proxy provider.",
    "",
  ].join("\n"),
);

console.log("Generated extension icons and Chrome Web Store promo images.");

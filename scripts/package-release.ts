import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";

const root = process.cwd();
const version = "0.2.1";
const sourceZip = join(root, ".output", `clashflow-${version}-chrome.zip`);
const releaseRoot = join(root, "release", "chrome-web-store");
const assetRoot = join(releaseRoot, "assets");
const screenshotRoot = join(assetRoot, "screenshots");
const finalZip = join(releaseRoot, `clashflow-${version}-chrome.zip`);

await stat(sourceZip);
await Promise.all([
  mkdir(join(screenshotRoot, "en"), { recursive: true }),
  mkdir(join(screenshotRoot, "zh-CN"), { recursive: true }),
]);

const staticAssets = [
  "icon-128.png",
  "promo-small-440x280.png",
  "promo-marquee-1400x560.png",
] as const;

for (const filename of staticAssets) {
  await copyFile(
    join(root, "store-assets", filename),
    join(assetRoot, filename),
  );
}

const screenshotFiles = [
  "01-dashboard-1280x800.png",
  "02-profiles-1280x800.png",
  "03-profile-editor-1280x800.png",
  "04-import-export-1280x800.png",
  "05-settings-1280x800.png",
] as const;

for (const language of ["en", "zh-CN"] as const) {
  for (const filename of screenshotFiles) {
    await copyFile(
      join(root, "store-assets", "screenshots", language, filename),
      join(screenshotRoot, language, filename),
    );
  }
}

await copyFile(sourceZip, finalZip);

const expectedDimensions = new Map<string, [number, number]>([
  ["icon-128.png", [128, 128]],
  ["promo-small-440x280.png", [440, 280]],
  ["promo-marquee-1400x560.png", [1400, 560]],
  ...(["en", "zh-CN"] as const).flatMap((language) =>
    screenshotFiles.map(
      (filename) =>
        [`screenshots/${language}/${filename}`, [1280, 800]] as [
          string,
          [number, number],
        ],
    ),
  ),
]);

for (const [
  relativePath,
  [expectedWidth, expectedHeight],
] of expectedDimensions) {
  const metadata = await sharp(join(assetRoot, relativePath)).metadata();
  if (metadata.width !== expectedWidth || metadata.height !== expectedHeight) {
    throw new Error(
      `${relativePath} is ${metadata.width}x${metadata.height}; expected ${expectedWidth}x${expectedHeight}.`,
    );
  }
}

const checksummedFiles = [
  `clashflow-${version}-chrome.zip`,
  ...staticAssets.map((filename) => `assets/${filename}`),
  ...(["en", "zh-CN"] as const).flatMap((language) =>
    screenshotFiles.map(
      (filename) => `assets/screenshots/${language}/${filename}`,
    ),
  ),
];

const checksumLines: string[] = [];
for (const relativePath of checksummedFiles) {
  const bytes = await readFile(join(releaseRoot, relativePath));
  const digest = createHash("sha256").update(bytes).digest("hex");
  checksumLines.push(`${digest}  ${relativePath}`);
}
await writeFile(
  join(releaseRoot, "SHA256SUMS.txt"),
  `${checksumLines.join("\n")}\n`,
);

await writeFile(
  join(releaseRoot, "BUILD-METADATA.txt"),
  [
    "Product: ClashFlow – Proxy Client for Chrome",
    `Version: ${version}`,
    "Manifest: V3",
    "Minimum Chrome: 121",
    "Build command: npm ci && npm run release",
    `Packaged at: ${new Date().toISOString()}`,
    "",
  ].join("\n"),
);

console.log(`Release package prepared at ${releaseRoot}`);

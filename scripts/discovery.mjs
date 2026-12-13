import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createCanvas, GlobalFonts, loadImage } from "@napi-rs/canvas";

// The local basemap is Natural Earth's public domain 110m land, projected
// linearly over [-180, 180] longitude and [90, -90] latitude.
async function createRenderer() {
  const [photo, skull, land] = await Promise.all([
    loadImage("public/images/taipei.jpg"),
    loadImage("public/favicon.png"),
    loadImage("src/assets/share-land.png"),
  ]);
  const { records } = JSON.parse(
    await readFile("public/archive/derived/travel-places.json", "utf8"),
  );
  const visits = records.filter((r) => Number.isFinite(r.longitude) && Number.isFinite(r.latitude));
  if (!GlobalFonts.registerFromPath("src/assets/fonts/newsreader-latin.woff2", "Newsreader")) {
    throw new Error("Missing archive typeface");
  }
  const canvas = createCanvas(1200, 630);
  const ctx = canvas.getContext("2d");
  const sans = 'Arial, "Liberation Sans", sans-serif';
  return async ({ name, headline, url, mainEntity }) => {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, 1200, 630);
    // Travel feeds use different season numbering. Never match by number alone.
    const locations = new URL(url).pathname.endsWith("/map/")
      ? visits
      : mainEntity?.partOfSeries
        ? visits.filter(
            (r) =>
              r.show === mainEntity.partOfSeries.name &&
              r.title === headline &&
              String(r.year) === mainEntity.datePublished?.slice(0, 4),
          )
        : [];
    ctx.drawImage(locations.length ? land : photo, 514, 85, 650, 434);
    ctx.fillStyle = "#ae351c";
    for (const { longitude, latitude } of locations) {
      ctx.beginPath();
      ctx.arc(
        514 + ((longitude + 180) * 650) / 360,
        85 + ((90 - latitude) * 434) / 180,
        locations.length > 25 ? 3 : 8,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
    ctx.drawImage(skull, 36, 32, 92, 92);
    ctx.fillStyle = "#141414";
    ctx.font = `bold 26px ${sans}`;
    ctx.fillText("Bourdain", 134, 91);
    const text = headline || name;
    let size = 88;
    let lines;
    do {
      ctx.font = `${size}px Newsreader`;
      lines = [""];
      for (const word of text.split(/\s+/)) {
        const line = `${lines.at(-1)} ${word}`.trim();
        if (lines.at(-1) && ctx.measureText(line).width > 440) lines.push(word);
        else lines[lines.length - 1] = line;
      }
      size -= 2;
    } while (lines.length * size > 284 && size > 22);
    lines.forEach((line, i) =>
      ctx.fillText(line, 44, 332 + (i - (lines.length - 1) / 2) * size, 440),
    );
    ctx.font = `24px ${sans}`;
    ctx.fillStyle = "#4b4945";
    const label = mainEntity?.partOfSeries
      ? `${mainEntity.partOfSeries.name} · S${mainEntity.partOfSeason.seasonNumber} E${mainEntity.episodeNumber}`
      : new URL(url).hostname;
    ctx.fillText(label, 44, 557, 440);
    ctx.font = `17px ${sans}`;
    ctx.fillText(
      locations.length
        ? "Natural Earth · underthecurve, CC BY 4.0"
        : "Taipei, 2012. Christopher Adams · CC BY 2.0",
      514,
      550,
    );
    return canvas.encode("jpeg", 87);
  };
}

// Use the rendered canonical URLs and robots directives, not a second list of routes.
export default function discovery() {
  return {
    name: "archive-discovery",
    hooks: {
      "astro:build:done": async ({ dir, logger }) => {
        const root = fileURLToPath(dir);
        const render = await createRenderer();
        const pages = (await readdir(root, { recursive: true })).filter((f) => f.endsWith(".html"));
        const urls = new Set();
        for (const file of pages) {
          const html = await readFile(join(root, file), "utf8");
          if (/<meta name="robots" content="noindex/.test(html)) continue;
          const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
          const metadata = html.match(
            /<script type="application\/ld\+json">([^<]+)<\/script>/,
          )?.[1];
          if (!canonical || !metadata || urls.has(canonical))
            throw new Error(`Invalid discovery metadata: ${file}`);
          const page = JSON.parse(metadata);
          const cardPath = join("share", dirname(file), "card.jpg");
          const card = new URL(cardPath.split(sep).join("/"), page.isPartOf.url).href;
          if (
            page.url !== canonical ||
            page.image !== card ||
            !html.includes(`property="og:image" content="${card}"`)
          ) {
            throw new Error(`Canonical or sharing URL mismatch: ${file}`);
          }
          urls.add(canonical);
          const path = join(root, cardPath);
          await mkdir(dirname(path), { recursive: true });
          await writeFile(path, await render(page));
        }
        const sitemap = [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
          ...[...urls]
            .sort()
            .map((url) => `  <url><loc>${url.replaceAll("&", "&amp;")}</loc></url>`),
          "</urlset>",
          "",
        ];
        await writeFile(join(root, "sitemap.xml"), sitemap.join("\n"));
        logger.info(`${urls.size} canonical pages and share cards`);
      },
    },
  };
}

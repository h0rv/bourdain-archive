// Ask the original image hosts for catalogue sizes. Reuse the same URL on
// different shelves so the browser can reuse its cache. Leave signed URLs alone.
export function thumbnail(src: string): string {
  if (!src.startsWith("https://")) return src;
  const url = new URL(src);
  switch (url.hostname) {
    case "covers.openlibrary.org":
      // The same Villard jacket, without two redirects through archive.org.
      if (url.pathname === "/b/id/418751-L.jpg")
        return "https://images-na.ssl-images-amazon.com/images/P/0679448802.01.L.jpg";
      break;
    case "media.newyorker.com":
    case "media.vanityfair.com":
    case "media.gq.com":
    case "assets.bonappetit.com":
      return src.replace(/\/w_\d+(?:,h_\d+)?(?:,|%2C)c_limit\//, "/w_480,c_limit/");
    case "res.cloudinary.com":
      return src.replace("/w_1000%2Cc_scale%2Cdpr_1/", "/w_400,c_scale,f_auto,q_auto/");
    case "media.themoviedb.org":
    case "image.tmdb.org":
      return src.replace(url.hostname, "image.tmdb.org").replace("/t/p/original/", "/t/p/w342/");
    case "images-us.bookshop.org":
    case "images.contentstack.io":
      url.searchParams.set("width", "360");
      break;
    case "platform.eater.com":
    case "www.washingtonpost.com":
      url.searchParams.set("w", "480");
      break;
    case "is1-ssl.mzstatic.com":
    case "is2-ssl.mzstatic.com":
      return src
        .replace(/\/\d+x\d+bb\.jpg$/, "/480x480bb.jpg")
        .replace("/1920x1080.jpg", "/480x270.jpg")
        .replace(/\/\d+x\d+(nr)?\.webp$/, "/360x640$1.webp");
    case "artworks.thetvdb.com":
      return src.replace(/(\/posters\/[^/]+)\.jpg$/, "$1_t.jpg");
    case "m.media-amazon.com":
      return src.replace(/\._V1_.*\.jpg$/, "._V1_UX400_.jpg");
    default:
      return src;
  }
  return url.href;
}

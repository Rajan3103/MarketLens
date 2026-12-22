// /robots.txt: search engines may read only the public 3D story (/explore, which includes its share picture
// /explore/opengraph-image) and the site's script and style files it needs to show. Everything else, the private
// dashboard, is closed to them. (/explore is never behind the login: proxy.js leaves it out.)
export default function robots() {
  return {
    rules: {
      userAgent: "*",
      allow: ["/explore", "/_next/static/"],
      disallow: "/",
    },
  };
}

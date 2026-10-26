export const SITE = "https://verifaibd.lovable.app";
export const OG_IMAGE = `${SITE}/og.jpg`;

/** Per-page head: title, description, canonical, and that page's own share image. */
export function pageHead(title: string, description: string, path = "/", image = OG_IMAGE) {
  const url = `${SITE}${path}`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { property: "og:url", content: url },
      { property: "og:image", content: image },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}

export const ogFor = (name: string) => `${SITE}/og/${name}.jpg`;

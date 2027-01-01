import type { MetadataRoute } from "next";
import { getCanonicalSiteUrl, PRIVATE_ROBOTS_DISALLOW } from "@/lib/seo";

export default function robots(): MetadataRoute.Robots {
  const baseUrl = getCanonicalSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/pt/", "/en/"],
        disallow: [...PRIVATE_ROBOTS_DISALLOW],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
    host: baseUrl,
  };
}

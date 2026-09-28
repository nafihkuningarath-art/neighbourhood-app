import type { MetadataRoute } from "next";

// Private app: ask search engines not to list any page
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", disallow: "/" } };
}

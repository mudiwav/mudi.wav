import { NextResponse, type NextRequest } from "next/server";

/**
 * Deutsch ist die Hauptsprache und liegt ohne Präfix unter "/".
 * Intern werden diese Adressen auf /de/… umgeschrieben, Englisch liegt unter /en/….
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // /de/… nicht doppelt anbieten (SEO): auf die Adresse ohne Präfix umleiten
  if (pathname === "/de" || pathname.startsWith("/de/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  const url = request.nextUrl.clone();
  url.pathname = `/de${pathname === "/" ? "" : pathname}`;
  url.search = search;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!_next/|api/|admin(?:/|$)|en(?:/|$)|robots\\.txt|sitemap\\.xml|icon|apple-icon|favicon\\.ico).*)"],
};

import { NextResponse, type NextRequest } from "next/server";
import { decodeChallenge } from "@/lib/challenge";
import { isLang, LANG_COOKIE } from "@/lib/i18n";

// Язык известен до отрисовки, поэтому страница не мигает: ссылка ?lang=kk, затем прошлый выбор,
// затем язык того, кто бросил вызов, затем язык браузера.
export function proxy(req: NextRequest) {
  const asked = req.nextUrl.searchParams.get("lang");
  const saved = req.cookies.get(LANG_COOKIE)?.value;
  if (!isLang(asked) && isLang(saved)) return NextResponse.next();

  const code = req.nextUrl.pathname.match(/^\/c\/([^/]+)/)?.[1];
  const challenge = code ? decodeChallenge(code) : null;
  const browser = /^kk\b/i.test(req.headers.get("accept-language") ?? "") ? "kk" : "ru";
  const lang = isLang(asked) ? asked : challenge ? (challenge.l ?? "ru") : browser;

  req.cookies.set(LANG_COOKIE, lang);
  const res = NextResponse.next({ request: { headers: req.headers } });
  res.cookies.set(LANG_COOKIE, lang, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  return res;
}

export const config = { matcher: ["/", "/plan", "/train", "/bonus", "/c/:path*"] };

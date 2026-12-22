import { cookies } from "next/headers";
import { isLang, LANG_COOKIE, type Lang } from "./i18n";

/** Язык запроса. Cookie к этому моменту уже выставлена в proxy.ts. */
export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get(LANG_COOKIE)?.value;
  return isLang(v) ? v : "ru";
}

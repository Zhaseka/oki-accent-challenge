import { readJson, store } from "./store";

// Бонус из лидерборда: ссылка живёт 10 минут с первого открытия, и таймер настоящий.
// Приз придуман для демо: колесо всегда останавливается на −50%, и на экране об этом написано.
export const OFFER_MS = 10 * 60_000;
export const DISCOUNT = 50;
export const SECTORS = ["−10%", "−50%", "7 дней", "−20%", "+1 урок", "−30%", "Стикеры", "−15%"];
export const WIN = SECTORS.indexOf(`−${DISCOUNT}%`);

export type Offer = { at: number; won: boolean };
const KEY = "oki-offer";

export const left = (o: Offer | null, now = Date.now()) => (o ? Math.max(0, o.at + OFFER_MS - now) : 0);
export const readOffer = () => readJson<Offer>(KEY);
export const saveOffer = (o: Offer) => store.set(KEY, JSON.stringify(o));
/** Скидка действует, пока идёт таймер и колесо уже прокручено. */
export const discountNow = () => {
  const o = readOffer();
  return o?.won && left(o) ? o : null;
};
export const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0")}`;

# Лаунч-видео (Remotion)

Ролик около 45 секунд в двух форматах: 1080×1920 (TikTok, Reels) и 1920×1080 (X). Стиль тот же, что у сайта: небо с холмом, кремовые карточки, оранжевые кнопки, шрифт Inter и живой кот с сайта.

```bash
npm install
npx playwright install chromium
mkdir -p public/sfx
for s in mouse-click whoosh whip record-scratch ding vine-boom snapchat-notification switch; do curl -sL "https://remotion.media/$s.wav" -o public/sfx/$s.wav; done
node scripts/record.mjs       # покадровая запись боевого демо в public/rec, карточки в public/shots
npx remotion studio           # предпросмотр
npx remotion render src/index.ts LaunchVertical out/oki-launch-9x16.mp4 --gl=angle
npx remotion render src/index.ts LaunchWide out/oki-launch-16x9.mp4 --gl=angle
```

Казахская версия собирается из тех же сцен со своей записью сайта (`src/rec-kk.json`) и озвучкой (`public/vo/kk`):

```bash
LANG_UI=kk node scripts/record.mjs
REMOTION_LANG=kk npx remotion render src/index.ts LaunchVertical out/oki-launch-kk-9x16.mp4 --gl=angle
REMOTION_LANG=kk npx remotion render src/index.ts LaunchWide out/oki-launch-kk-16x9.mp4 --gl=angle
```

Кот в сценах между записями — тот же шейдер, что на сайте (`src/CatCanvas.ts`), но движение считается от номера кадра (`src/LiveCat.tsx`). Поэтому рендеру нужен WebGL, флаг `--gl=angle`.

Как снята запись экрана: `scripts/record.mjs` открывает https://oki-accent-challenge.vercel.app в Playwright, ставит часы страницы на паузу, вручную двигает CSS-анимации и делает скриншот в двойном разрешении на каждую 1/30 секунды. Поэтому счётчик балла и таймер в ролике идут ровно, а касания и склейки привязаны к тайм-кодам из `src/rec.json`. Интерфейс и оценка настоящие, голос подставлен скриптом (фейковый `SpeechRecognition` с заранее заданной фразой), поэтому и звуковая волна в ролике не с микрофона. Баллы 50 и 82 звучат в озвучке: если они разойдутся, скрипт остановится с ошибкой. Камеры в headless-браузере нет, поэтому сцену с зеркалом собирает выноска: настоящая схема рта, чек-лист и подсказка с сайта, а на месте видео стоит кот с подписью «Ты».

Озвучка сделана в ElevenLabs (модель eleven_v4, голос Marusya G, кот — Mila Svetlova; в казахской версии Bibi и Azhar), файлы лежат в `public/vo`. Длина сцен подогнана под реплики, музыка приглушается под голос. Музыка сгенерирована в ElevenLabs Music v2.5 (`public/vo/music.mp3`).

Что улучшит ролик дальше: 4–5 секунд записи экрана с телефона, где зеркало работает на живом лице, и селфи на 3 секунды для хука.

# Лаунч-видео (Remotion)

Ролик около 37 секунд в двух форматах: 1080×1920 (TikTok, Reels) и 1920×1080 (X). Стиль тот же, что у сайта: красно-оранжевое поле, бумага, чернила, шрифт Onest.

```bash
npm install
npx playwright install chromium
node scripts/sfx.mjs          # бит в public/sfx
for s in mouse-click whoosh whip record-scratch ding vine-boom snapchat-notification switch; do curl -sL "https://remotion.media/$s.wav" -o public/sfx/$s.wav; done
node scripts/record.mjs       # покадровая запись боевого демо в public/rec, карточки в public/shots
npx remotion studio           # предпросмотр
npx remotion render src/index.ts LaunchVertical out/oki-launch-9x16.mp4
npx remotion render src/index.ts LaunchWide out/oki-launch-16x9.mp4
```

Как снята запись экрана: `scripts/record.mjs` открывает https://oki-accent-challenge.vercel.app в Playwright, подменяет часы страницы и делает скриншот в двойном разрешении на каждую 1/30 секунды. Поэтому счётчик балла и таймер в ролике идут ровно, а касания и склейки привязаны к тайм-кодам из `src/rec.json`. Интерфейс и оценка настоящие, голос подставлен скриптом (фейковый `SpeechRecognition` с заранее заданной фразой). Камеры в headless-браузере нет, поэтому сцену с зеркалом собирает выноска: настоящая схема рта, чек-лист и подсказка с сайта, а на месте видео тёмный прямоугольник «Ты».

Озвучка сделана в ElevenLabs (модель eleven_v4, голос Marusya G), файлы лежат в `public/vo`. Длина сцен подогнана под реплики, музыка приглушается под голос. Фоновый бит пока синтезирован кодом (`scripts/sfx.mjs`): генерация музыки в ElevenLabs на бесплатном тарифе была занята.

Что улучшит ролик дальше: 4–5 секунд записи экрана с телефона, где зеркало работает на живом лице, и селфи на 3 секунды для хука.

# Лаунч-видео (Remotion)

Ролик 34 секунды в двух форматах: 1080×1920 (TikTok, Reels) и 1920×1080 (X). Все экраны в телефоне сняты с боевого демо.

```bash
npm install
npx playwright install chromium
node scripts/sfx.mjs        # синтезирует звуки и бит в public/sfx
node scripts/capture.mjs    # снимает экраны с https://oki-accent-challenge.vercel.app в public/shots
npx remotion studio         # предпросмотр
npx remotion render src/index.ts LaunchVertical out/oki-launch-9x16.mp4
npx remotion render src/index.ts LaunchWide out/oki-launch-16x9.mp4
```

Как сняты кадры: интерфейс и оценка настоящие, а голос подставляется скриптом (фейковый `SpeechRecognition` с заранее заданной фразой), чтобы прогон был воспроизводимым. Камера в headless-браузере недоступна, поэтому из камеры-зеркала в ролике показаны только схема рта, чек-лист и подсказка. Если снять 4–5 секунд записи экрана с телефона, где работает зеркало, их стоит вставить в сцену `mirror` вместо этой выноски.

Звуки и бит синтезированы кодом (`scripts/sfx.mjs`), сторонних сэмплов нет.

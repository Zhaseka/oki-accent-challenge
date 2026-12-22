import { Config } from "@remotion/cli/config";

// Встроенный в Remotion браузер на этой машине падает, поэтому используем Chromium из Playwright.
Config.setBrowserExecutable(
  `${process.env.HOME}/Library/Caches/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-mac-arm64/chrome-headless-shell`,
);

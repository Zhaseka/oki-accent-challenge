// Нарисованная Алия вместо камеры: живого лица в headless-браузере нет, а чужое в ролик не берём.
// Модель сайта распознаёт рисунок по-настоящему, поэтому контур губ, чек-лист и балл за рот считает сам сайт.
// Функция выполняется в странице и отдаёт камерой свой холст. window.__draw(секунды, открытие рта 0…1).
export const fakeCamera = () => {
  const cv = document.createElement("canvas");
  cv.width = 640;
  cv.height = 480;
  const g = cv.getContext("2d");
  const oval = (x, y, rx, ry, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  window.__draw = (t, open) => {
    g.fillStyle = "#f3dcc0";
    g.fillRect(0, 0, 640, 480);
    g.fillStyle = "#fff8ec";
    g.fillRect(108, 20, 118, 190);
    g.fillStyle = "#a9d4f5";
    g.fillRect(118, 30, 98, 170);
    g.fillStyle = "#fff8ec";
    g.fillRect(163, 30, 8, 170);
    oval(520, 300, 26, 60, "#6fae5c");
    oval(492, 325, 22, 48, "#83c06d");
    oval(546, 330, 20, 46, "#5b9a4b");
    g.fillStyle = "#e0793f";
    g.fillRect(488, 355, 66, 60);

    g.save();
    g.translate(320 + Math.sin(t * 1.3) * 4, 250 + Math.sin(t * 1.9) * 3);
    g.rotate(Math.sin(t * 0.9) * 0.018);
    g.translate(-320, -250);
    const hair = "#2b1d19";
    oval(320, 215, 142, 168, hair);
    g.fillStyle = hair;
    g.beginPath();
    g.moveTo(178, 215);
    g.quadraticCurveTo(168, 360, 190, 440);
    g.lineTo(450, 440);
    g.quadraticCurveTo(472, 360, 462, 215);
    g.fill();
    oval(320, 535, 215, 140, "#ff7a2f");
    g.fillStyle = "#d59b78";
    g.beginPath();
    g.moveTo(280, 340);
    g.lineTo(276, 405);
    g.quadraticCurveTo(320, 440, 364, 405);
    g.lineTo(360, 340);
    g.fill();
    const skin = g.createRadialGradient(300, 215, 30, 320, 240, 170);
    skin.addColorStop(0, "#f8d2b6");
    skin.addColorStop(0.7, "#ecbc99");
    skin.addColorStop(1, "#d29a76");
    oval(320, 240 + open * 4, 110, 143 + open * 5, skin);
    g.fillStyle = hair;
    g.beginPath();
    g.moveTo(202, 262);
    g.quadraticCurveTo(196, 92, 330, 80);
    g.quadraticCurveTo(446, 92, 438, 262);
    g.quadraticCurveTo(432, 176, 372, 136);
    g.quadraticCurveTo(300, 178, 226, 182);
    g.quadraticCurveTo(208, 214, 202, 262);
    g.fill();
    oval(262, 276, 22, 13, "rgba(236,116,96,.28)");
    oval(378, 276, 22, 13, "rgba(236,116,96,.28)");
    const blink = t % 2.6 < 0.12 ? 0.12 : 1;
    for (const s of [-1, 1]) {
      const x = 320 + s * 46;
      oval(x, 222, 24, 12 * blink, "#fff");
      if (blink === 1) {
        oval(x, 222, 11, 11, "#54331f");
        oval(x, 222, 5, 5, "#111");
        oval(x + 3.5, 218, 3, 3, "#fff");
      }
      g.lineCap = "round";
      g.strokeStyle = "#241611";
      g.lineWidth = 4.5;
      g.beginPath();
      g.ellipse(x, 224, 26, 15 * blink, 0, Math.PI * 1.05, Math.PI * 1.95);
      g.stroke();
      g.lineWidth = 6.5;
      g.strokeStyle = "#3a261e";
      g.beginPath();
      g.moveTo(x - 25, 196 - open * 3);
      g.quadraticCurveTo(x, 183 - open * 4, x + 25, 196 - open * 3);
      g.stroke();
    }
    g.strokeStyle = "rgba(150,90,60,.5)";
    g.lineWidth = 3.5;
    g.beginPath();
    g.moveTo(313, 236);
    g.quadraticCurveTo(305, 270, 307, 277);
    g.quadraticCurveTo(320, 288, 333, 277);
    g.stroke();
    oval(312, 280, 3.5, 2.6, "#9a5c42");
    oval(328, 280, 3.5, 2.6, "#9a5c42");
    const h = 6 + open * 44;
    const y = 318 + h * 0.35;
    oval(320, y, 39, h * 0.6 + 8, "#cb5b52");
    oval(320, y, 31, h * 0.5, "#4c1512");
    if (open > 0.05) {
      g.save();
      g.beginPath();
      g.ellipse(320, y, 31, h * 0.5, 0, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = "#fff";
      g.fillRect(292, y - h * 0.5, 56, h * 0.26);
      oval(320, y + h * 0.3, 20, h * 0.28, "#e78a86");
      g.restore();
    }
    g.restore();
  };
  window.__draw(0, 0);
  // Звук не отдаём: микрофон в съёмке не участвует.
  Object.defineProperty(navigator, "mediaDevices", {
    value: { getUserMedia: async (c) => (c.video ? cv.captureStream(30) : Promise.reject(new DOMException("нет", "NotAllowedError"))) },
  });
};

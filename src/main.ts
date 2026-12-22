import { Game } from './game';
import { FONT } from './world/kit';

/** Biển hiệu trong game vẽ bằng canvas nên cần phông chữ sẵn sàng trước, tối đa 3 giây. */
async function fonts() {
  const want = [`48px ${FONT.display}`, `700 32px ${FONT.body}`].map((f) => document.fonts.load(f, 'さくらまちラーメン茶房湯傘花屋駅奉納庭東京河口湖桜寺塔'));
  await Promise.race([Promise.allSettled(want), new Promise((r) => setTimeout(r, 3000))]);
}

const text = document.getElementById('boot-text')!;
try {
  await fonts();
  text.textContent = 'Đang trồng hoa anh đào…';
  await new Promise((r) => setTimeout(r, 30)); // để trình duyệt kịp vẽ dòng chữ
  const game = new Game();
  await game.open();
  game.run();
  if (import.meta.env.DEV) Object.assign(window, { game: game.debug });
  document.body.classList.remove('loading');
  const boot = document.getElementById('boot')!;
  boot.classList.add('gone');
  setTimeout(() => boot.remove(), 700);
} catch (e) {
  console.error(e);
  text.textContent = 'Không khởi động được. Game cần trình duyệt có hỗ trợ WebGL 2, hãy thử Chrome, Edge, Firefox hoặc Safari bản mới.';
}

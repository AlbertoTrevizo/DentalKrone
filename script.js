const stage = document.querySelector('.scan-stage');
const hero = document.querySelector('.hero');
const root = document.documentElement;

// Index the letters along the upper half of an ellipse, from left to right.
const words = hero.querySelectorAll('.hero-word > span');
const angles = [178, 158, 142, 125, 109, 96, 78, 57, 38, 19, 2];
let index = 0;
for (const word of words) {
  const letters = Array.from(word.textContent, character => {
    const letter = document.createElement('span');
    const angle = angles[index] * Math.PI / 180;
    const order = Math.abs(index - 5);
    letter.className = 'letter';
    letter.textContent = character;
    letter.style.setProperty('--flight-x', (Math.cos(angle) * 68) + 'vw');
    letter.style.setProperty('--flight-y', (-Math.sin(angle) * 72) + 'vh');
    letter.style.setProperty('--delay', order * 48 + 'ms');
    letter.style.setProperty('--lag', order * .022);
    index++;
    return letter;
  });
  word.replaceChildren(...letters);
}

async function startIntro() {
  const layers = hero.querySelectorAll('.tooth');
  await Promise.allSettled(Array.from(layers, layer => layer.decode()));
  root.dataset.intro = 'ready';
}

function updateScan() {
  const offset = -stage.getBoundingClientRect().top;
  const scan = Math.max(0, Math.min(1, offset / hero.offsetHeight));
  hero.style.setProperty('--scroll-scan', (50 * scan) + '%');
}
window.addEventListener('scroll', updateScan, { passive: true });
window.addEventListener('resize', updateScan);
updateScan();
startIntro();

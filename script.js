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

const guideParts = hero.querySelectorAll('.tooth-guide, .guide-heading, .guide-caption');
const treatmentButtons = hero.querySelectorAll('[data-treatment]');
const sheet = hero.querySelector('.turn-sheet');
const canvas = hero.querySelector('.turn-view canvas');
const context = canvas?.getContext('2d');
const columns = 12;
const rows = 8;
let lastView = -1;
let turnReady = false;

function drawView(view) {
  if (view === lastView) return;
  const {width, height} = canvas;
  context.clearRect(0, 0, width, height);
  context.drawImage(sheet, (view % columns) * width, Math.floor(view / columns) * height,
                    width, height, 0, 0, width, height);
  lastView = view;
}
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
for (const button of treatmentButtons) {
  button.addEventListener('click', () => {
    hero.dataset.selected = button.dataset.treatment;
    treatmentButtons.forEach(item => item.setAttribute('aria-pressed', item === button));
  });
}
document.getElementById('more-treatments').addEventListener('click', () => {
  document.getElementById('all-treatments').showModal();
});

let introComplete = false;

async function startIntro() {
  const layers = hero.querySelectorAll('.tooth, .turn-sheet');
  await Promise.allSettled(Array.from(layers, layer => layer.decode()));
  turnReady = sheet && context && sheet.naturalWidth > 0 && sheet.naturalHeight > 0;
  if (turnReady) {
    canvas.width = sheet.naturalWidth / columns;
    canvas.height = sheet.naturalHeight / rows;
    drawView(0);
  }
  root.dataset.intro = 'ready';
  const animations = hero.querySelector('.tooth-wrap').getAnimations();
  await Promise.allSettled(animations.map(animation => animation.finished));
  introComplete = true;
  updateScan();
}

// One playhead owns all visual states. Changing direction only changes its target.
const scanEnd = 620;
const turnStart = scanEnd;
const burstEnd = turnStart + 330;
const turnEnd = turnStart + 1000;
// Without a turn view the tooth hops, and the mesh becomes enamel at the top of the hop.
const hops = !canvas;
const enamelStart = hops ? turnStart + 360 : turnEnd;
const enamelEnd = hops ? turnStart + 620 : turnEnd + 180;
const guideEnd = turnEnd + 680;
// Round up so the native scroll limit can always reach the scan trigger.
const scanDistance = () => Math.ceil(hero.offsetHeight * .95);
let scrollGatePassed = false;

function setScrollGate(active) {
  root.classList.toggle('awaiting-treatments', active);
  if (active) root.style.setProperty('--scan-distance', scanDistance() + 'px');
}
let target = 0;
let playhead = 0;
let frame = 0;
let lastFrame = 0;

function phase(start, end) {
  return Math.max(0, Math.min(1, (playhead - start) / (end - start)));
}

function renderScene() {
  const burst = phase(turnStart, burstEnd);
  const turn = phase(turnStart, turnEnd);
  const guide = phase(turnEnd, guideEnd);
  const turning = turnReady && turn > 0 && turn < 1 && !reducedMotion.matches;
  hero.style.setProperty('--scroll-scan', (50 * phase(0, scanEnd)) + '%');
  hero.style.setProperty('--burst', burst);
  hero.style.setProperty('--laser-alpha', .85 * (1 - burst));
  hero.style.setProperty('--mesh-alpha', 1 - phase(enamelStart, enamelEnd));
  hero.style.setProperty('--hop', turn);
  hero.style.setProperty('--guide', guide);
  hero.classList.toggle('turning', turning);
  hero.classList.toggle('guide-visible', guide > 0);
  guideParts.forEach(part => { part.inert = guide === 0; });
  if (turning) drawView(Math.round(turn * (columns * rows - 1)));
}

function tick(now) {
  const step = reducedMotion.matches ? guideEnd : Math.min(now - lastFrame, 64);
  lastFrame = now;
  playhead += Math.sign(target - playhead) * Math.min(step, Math.abs(target - playhead));
  renderScene();
  if (playhead === guideEnd && !scrollGatePassed) {
    scrollGatePassed = true;
    setScrollGate(false);
  }
  frame = playhead === target ? 0 : requestAnimationFrame(tick);
}

function updateScan() {
  const offset = -stage.getBoundingClientRect().top;
  const distance = scanDistance();
  // Rearm only on returning to the scan, never while reading the sections below.
  if (offset < distance - 1 && (!location.hash || location.hash === '#inicio')) scrollGatePassed = false;
  setScrollGate(!scrollGatePassed);
  const scan = introComplete ? Math.max(0, Math.min(1, offset / distance)) : 0;
  target = scan === 1 ? guideEnd : scan * scanEnd;
  if (!frame) {
    lastFrame = performance.now();
    frame = requestAnimationFrame(tick);
  }
}

// Honor direct section links and a position restored by browser history.
scrollGatePassed = window.scrollY > scanDistance() ||
  Boolean(location.hash && location.hash !== '#inicio');
window.addEventListener('scroll', updateScan, { passive: true });
window.addEventListener('resize', updateScan);
updateScan();
startIntro();

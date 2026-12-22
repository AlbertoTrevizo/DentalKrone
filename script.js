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

// Proposal 2: the title docks beside the logo, each letter landing on its small twin.
const wordmark = hero.querySelector('.wordmark');
if (wordmark) {
  wordmark.replaceChildren(...Array.from(wordmark.textContent, character => {
    const letter = document.createElement('span');
    letter.textContent = character;
    return letter;
  }));
}

function measureDock() {
  if (!wordmark || !introComplete) return;
  const burst = hero.style.getPropertyValue('--burst');
  hero.style.setProperty('--burst', 0);
  const letters = hero.querySelectorAll('.letter');
  const slots = Array.from(wordmark.children).filter(slot => slot.textContent.trim());
  const heroTop = hero.getBoundingClientRect().top;
  const from = Array.from(letters, letter => letter.getBoundingClientRect());
  const to = slots.map(slot => slot.getBoundingClientRect());
  const scale = parseFloat(getComputedStyle(wordmark).fontSize) / parseFloat(getComputedStyle(letters[0]).fontSize);
  letters.forEach((letter, i) => {
    letter.style.setProperty('--dock-x', to[i].left - from[i].left + 'px');
    // The hero is pinned to the viewport top whenever the letters travel.
    letter.style.setProperty('--dock-y', to[i].top - (from[i].top - heroTop) + 'px');
    letter.style.setProperty('--dock-scale', scale);
    // Leave from the left, so no letter catches up with the one ahead.
    letter.style.setProperty('--lag', i * .011);
  });
  hero.style.setProperty('--burst', burst);
}

const guideParts = hero.querySelectorAll('.tooth-guide, .guide-heading, .guide-caption, .treatments-panel');
const treatmentButtons = hero.querySelectorAll('[data-treatment]');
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

// Proposal 2: a second copy of each list lets its strip loop without a seam.
for (const track of hero.querySelectorAll('.strip-track')) {
  const copy = track.firstElementChild.cloneNode(true);
  copy.setAttribute('aria-hidden', 'true');
  track.append(copy);
}

let introComplete = false;

async function startIntro() {
  const layers = hero.querySelectorAll('.tooth');
  await Promise.allSettled(Array.from(layers, layer => layer.decode()));
  // Start with the 3D tooth when it arrives in time; never hold the page for it.
  await Promise.race([window.toothSettled, new Promise(resolve => setTimeout(resolve, window.toothSettled ? 4000 : 0))]);
  root.dataset.intro = 'ready';
  const animations = hero.querySelector('.tooth-wrap').getAnimations();
  await Promise.allSettled(animations.map(animation => animation.finished));
  introComplete = true;
  await document.fonts.ready;
  measureDock();
  updateScan();
}

// One playhead owns all visual states. Changing direction only changes its target.
const scanEnd = 620;
const turnStart = scanEnd;
const burstEnd = turnStart + (wordmark ? 720 : 330);
const turnEnd = turnStart + 1000;
// Proposal 1 hops instead of turning, and the mesh becomes enamel at the top of the hop.
const hops = document.body.classList.contains('concept-a');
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
  hero.style.setProperty('--scroll-scan', (50 * phase(0, scanEnd)) + '%');
  hero.style.setProperty('--burst', burst);
  hero.style.setProperty('--laser-alpha', .85 * (1 - burst));
  hero.style.setProperty('--mesh-alpha', 1 - phase(enamelStart, enamelEnd));
  hero.style.setProperty('--hop', turn);
  hero.style.setProperty('--guide', guide);
  hero.classList.toggle('docked', burst === 1);
  hero.classList.toggle('guide-visible', guide > 0);
  guideParts.forEach(part => { part.inert = guide === 0; });
  window.toothSceneState = { turn, mesh: 1 - phase(enamelStart, enamelEnd), reduced: reducedMotion.matches };
  window.dispatchEvent(new Event('toothscenechange'));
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
  root.classList.toggle('past-hero', hero.getBoundingClientRect().bottom < 110);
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
window.addEventListener('resize', () => { measureDock(); updateScan(); });
updateScan();
startIntro();

// Street map with the logo as its pin. The address beside it works without the map.
const mapElement = document.querySelector('.map');
if (window.L) {
  const place = [28.4102385, -106.8711837];
  // On touch screens one finger keeps scrolling the page instead of getting caught in the map.
  const map = L.map(mapElement, { scrollWheelZoom: false, dragging: !L.Browser.mobile, zoomControl: false }).setView(place, 17);
  L.control.zoom({ position: 'bottomleft', zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  L.marker(place, {
    title: 'Dental Krone',
    alt: 'Dental Krone',
    icon: L.divIcon({
      className: 'map-pin',
      iconSize: [58, 70],
      iconAnchor: [29, 70],
      html: '<svg viewBox="290 226 390 420" aria-hidden="true"><use href="#krone-mark" fill="#fff"/></svg>',
    }),
  }).addTo(map);
  new ResizeObserver(() => map.invalidateSize()).observe(mapElement);
}

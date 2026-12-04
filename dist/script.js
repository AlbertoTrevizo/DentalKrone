const buttons = document.querySelectorAll('[data-concept]');
buttons.forEach(button => button.addEventListener('click', () => {
  document.body.classList.toggle('concept-b', button.dataset.concept === 'b');
  document.body.classList.toggle('concept-a', button.dataset.concept === 'a');
  buttons.forEach(item => { const active = item === button; item.classList.toggle('active', active); item.setAttribute('aria-pressed', active); });
}));
const hero = document.querySelector('.hero');
function updateScan() {
  const progress = Math.max(0, Math.min(1, window.scrollY / Math.max(hero.offsetHeight, 1)));
  hero.style.setProperty('--scan', `${20 + progress * 60}%`);
}
window.addEventListener('scroll', updateScan, { passive: true });
updateScan();

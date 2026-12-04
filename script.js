const hero = document.querySelector('.hero');

function updateScan() {
  const progress = Math.max(0, Math.min(1, window.scrollY / Math.max(hero.offsetHeight, 1)));
  hero.style.setProperty('--scroll-scan', (50 * progress) + '%');
}
window.addEventListener('scroll', updateScan, { passive: true });
updateScan();

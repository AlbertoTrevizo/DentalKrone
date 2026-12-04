const buttons = document.querySelectorAll('[data-concept]');
buttons.forEach(button => button.addEventListener('click', () => {
  document.body.classList.toggle('concept-b', button.dataset.concept === 'b');
  document.body.classList.toggle('concept-a', button.dataset.concept === 'a');
  buttons.forEach(item => { const active = item === button; item.classList.toggle('active', active); item.setAttribute('aria-pressed', active); });
}));

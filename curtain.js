const stage = document.querySelector('#stage');
const rope = document.querySelector('#ropeTrigger');
const pullButton = document.querySelector('#pullButton');
const resetButton = document.querySelector('#resetButton');
const magicPanel = document.querySelector('#magicPanel');
const magicTitle = document.querySelector('#magicTitle');
const magicCopy = document.querySelector('#magicCopy');
const startMagicPrompt = document.querySelector('#startMagicPrompt');
const headphoneConfirm = document.querySelector('#headphoneConfirm');
const dustField = document.querySelector('#dustField');

let dragging = false;
let startY = 0;
let openTimer;

function showMagicPanel() {
  stage.classList.add('curtains-gone');
  magicPanel.classList.add('visible');
}

function openCurtains() {
  stage.classList.add('open');
  rope.setAttribute('aria-label', 'Curtains are open. Pull to close them');
  window.clearTimeout(openTimer);
  openTimer = window.setTimeout(showMagicPanel, 2900);
}

function closeCurtains() {
  window.clearTimeout(openTimer);
  stage.classList.remove('open', 'curtains-gone', 'magic-started');
  magicPanel.classList.remove('visible');
  magicTitle.textContent = 'Should I start the magic?';
  magicCopy.textContent = 'The curtains are gone. What comes next is better with a little darkness.';
  startMagicPrompt.hidden = false;
  headphoneConfirm.hidden = true;
  dustField.replaceChildren();
  rope.setAttribute('aria-label', 'Pull the rope to open the curtains');
}

function makeDust() {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 180; i += 1) {
    const particle = document.createElement('span');
    const angle = Math.random() * Math.PI * 2;
    const distance = 120 + Math.random() * Math.max(innerWidth, innerHeight) * .75;
    particle.className = 'dust';
    particle.style.setProperty('--x', `${Math.cos(angle) * distance}px`);
    particle.style.setProperty('--y', `${Math.sin(angle) * distance}px`);
    particle.style.setProperty('--size', `${1 + Math.random() * 4}px`);
    particle.style.setProperty('--delay', `${Math.random() * .55}s`);
    fragment.appendChild(particle);
  }
  dustField.replaceChildren(fragment);
}

pullButton.addEventListener('click', openCurtains);
resetButton.addEventListener('click', closeCurtains);
rope.addEventListener('click', () => {
  if (!dragging) stage.classList.contains('open') ? closeCurtains() : openCurtains();
});

startMagicPrompt.addEventListener('click', () => {
  magicTitle.textContent = 'Are headphones plugged in?';
  magicCopy.textContent = 'It is important to use headphones before the magic begins.';
  startMagicPrompt.hidden = true;
  headphoneConfirm.hidden = false;
});

headphoneConfirm.addEventListener('click', () => {
  stage.classList.add('magic-started');
  makeDust();
});

rope.addEventListener('pointerdown', (event) => {
  dragging = false;
  startY = event.clientY;
  rope.setPointerCapture(event.pointerId);
});

rope.addEventListener('pointermove', (event) => {
  if (!rope.hasPointerCapture(event.pointerId)) return;
  if (Math.abs(event.clientY - startY) > 6) dragging = true;
  if (!dragging) return;
  rope.style.transform = `translateY(${Math.min(70, Math.max(-35, event.clientY - startY))}px)`;
});

rope.addEventListener('pointerup', (event) => {
  if (rope.hasPointerCapture(event.pointerId)) rope.releasePointerCapture(event.pointerId);
  if (dragging && event.clientY < startY - 18) openCurtains();
  rope.style.transform = '';
  window.setTimeout(() => { dragging = false; }, 0);
});

rope.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault();
    stage.classList.contains('open') ? closeCurtains() : openCurtains();
  }
});

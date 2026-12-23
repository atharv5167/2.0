const stage = document.querySelector('#stage');
const rope = document.querySelector('#ropeTrigger');
const pullButton = document.querySelector('#pullButton');
const magicPanel = document.querySelector('#magicPanel');
const magicTitle = document.querySelector('#magicTitle');
const magicCopy = document.querySelector('#magicCopy');
const startMagicPrompt = document.querySelector('#startMagicPrompt');
const headphoneConfirm = document.querySelector('#headphoneConfirm');
const dustField = document.querySelector('#dustField');
const magicAudio = document.querySelector('#magicAudio');
const stringAudio = document.querySelector('#stringAudio');
const nahiButton = document.querySelector('#nahiButton');

let dragging = false;
let startY = 0;
let openTimer;
let musicStopTimer;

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
  window.clearTimeout(musicStopTimer);
  stage.classList.remove('open', 'curtains-gone', 'magic-started', 'vanished');
  window.stopInvisibleString?.();
  window.stopArtOfChoosingYou?.();
  window.stopMakeAWish?.();
  magicPanel.classList.remove('visible');
  magicTitle.textContent = 'Should I start the magic?';
  magicCopy.textContent = '';
  magicCopy.hidden = true;
  startMagicPrompt.hidden = false;
  headphoneConfirm.hidden = true;
  dustField.replaceChildren();
  nahiButton.classList.remove('visible');
  magicAudio.pause();
  magicAudio.currentTime = 0;
  stopStringAudio();
  rope.setAttribute('aria-label', 'Pull the rope to open the curtains');
}

function stopMagicAudio() {
  window.clearTimeout(musicStopTimer);
  magicAudio.pause();
  magicAudio.currentTime = 0;
}

function stopStringAudio() {
  if (!stringAudio) return;
  stringAudio.pause();
  stringAudio.currentTime = 0;
}

function startStringAudio() {
  if (!stringAudio) return;
  stringAudio.muted = false;
  stringAudio.volume = 1;
  stringAudio.currentTime = 0;
  stringAudio.play().catch(() => {});
}

function startMagicAudio() {
  magicAudio.volume = 1;
  magicAudio.currentTime = 0;
  magicAudio.play().catch(() => {});
  musicStopTimer = window.setTimeout(stopMagicAudio, 49000);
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
rope.addEventListener('click', () => {
  if (!dragging) stage.classList.contains('open') ? closeCurtains() : openCurtains();
});

startMagicPrompt.addEventListener('click', () => {
  magicTitle.textContent = 'Are the headphones plugged in and volume full?';
  startMagicPrompt.hidden = true;
  headphoneConfirm.hidden = false;
});

headphoneConfirm.addEventListener('click', () => {
  stage.classList.add('magic-started');
  startMagicAudio();
  makeDust();
  window.setTimeout(() => window.startAsciiArt?.(), 650);
});

window.addEventListener('ascii-art-complete', () => {
  if (stage.classList.contains('magic-started')) {
    nahiButton.classList.add('visible');
  }
});

function vanishAll() {
  stopMagicAudio();
  if (stringAudio) {
    stringAudio.muted = true;
    stringAudio.play().then(() => {
      stringAudio.pause();
      stringAudio.currentTime = 0;
      stringAudio.muted = false;
    }).catch(() => {
      stringAudio.muted = false;
    });
  }
  nahiButton.classList.remove('visible');
  stage.classList.add('vanished');
  window.vanishAsciiArt?.();
}

nahiButton.addEventListener('click', vanishAll);

window.addEventListener('ascii-vanish-complete', () => {
  if (stage.classList.contains('vanished')) {
    window.setTimeout(() => {
      if (stage.classList.contains('vanished')) {
        startStringAudio();
        window.startInvisibleString?.();
      }
    }, 350);
  }
});

window.addEventListener('invisible-string-beat-clicked', () => {
  if (stage.classList.contains('vanished')) {
    window.startArtOfChoosingYou?.();
  }
});

window.addEventListener('choosing-you-complete', () => {
  if (stage.classList.contains('vanished')) {
    window.startMakeAWish?.();
  }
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

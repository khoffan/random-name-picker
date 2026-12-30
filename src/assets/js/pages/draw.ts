import confetti from 'canvas-confetti';
import Slot from '@js/Slot';
import SoundEffects from '@js/SoundEffects';
import {
  api, ApiError, EventDetails, getElement, getEventId, setEventTitle, showError, Winner
} from '@js/utils';

const MAX_REEL_ITEMS = 40;
const CONFETTI_COLORS = ['#facc15', '#ffffff', '#4ade80', '#f87171', '#67e8f9'];
const MUTE_KEY = 'mute';
const RETRY_DELAY = 10000;

export default async () => {
  const path = `/events/${getEventId()}`;
  const pendingKey = `pending-winners-${getEventId()}`;
  const luckyDraw = getElement('lucky-draw');
  const drawButton = getElement<HTMLButtonElement>('draw-button');
  const drawStatus = getElement('draw-status');
  const saveStatus = getElement('save-status');
  const prizeSelect = getElement<HTMLSelectElement>('prize-select');
  const soundButton = getElement('sound-button');
  const fullscreenButton = getElement('fullscreen-button');
  const winnersItems = getElement('winners-items');

  const soundEffects = new SoundEffects(window.localStorage.getItem(MUTE_KEY) === 'true');
  let confettiAnimationId: number;
  let prizes: EventDetails['prizes'] = [];
  let winners: Winner[] = [];
  /** Winners that are not on the server yet, kept in this browser in case the connection drops */
  let pendingWinners: Winner[] = JSON.parse(window.localStorage.getItem(pendingKey) ?? '[]');
  let isSaving = false;
  let retryTimer: number;

  /** Confeetti animation instance */
  const customConfetti = confetti.create(getElement<HTMLCanvasElement>('confetti-canvas'), {
    resize: true,
    disableForReducedMotion: true,
    useWorker: true
  });

  /** Triggers cconfeetti animation until animation is canceled */
  const confettiAnimation = () => {
    customConfetti({
      particleCount: 1,
      gravity: 0.8,
      spread: 90,
      origin: { y: 0.6 },
      colors: [CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]],
      scalar: Math.max(0.5, Math.min(1, window.innerWidth / 1100))
    });

    confettiAnimationId = window.requestAnimationFrame(confettiAnimation);
  };

  /** Function to stop the winning animation */
  const stopWinningAnimation = () => {
    window.cancelAnimationFrame(confettiAnimationId);
    luckyDraw.classList.remove('is-won');
  };

  /** Sends the winners to the server one by one, and tries again later when it fails */
  const saveWinners = async () => {
    if (isSaving) {
      return;
    }
    isSaving = true;
    window.clearTimeout(retryTimer);
    try {
      while (pendingWinners.length) {
        // eslint-disable-next-line no-await-in-loop
        await api('POST', `${path}/winners`, pendingWinners[0]);
        pendingWinners = pendingWinners.slice(1);
        window.localStorage.setItem(pendingKey, JSON.stringify(pendingWinners));
      }
      window.localStorage.removeItem(pendingKey);
      saveStatus.textContent = '';
    } catch (error) {
      saveStatus.textContent = error instanceof ApiError && error.status === 401
        ? `ยังไม่ได้บันทึกผล ${pendingWinners.length} คน กรุณาเข้าสู่ระบบใหม่ในอีกแท็บ แล้วระบบจะบันทึกต่อเอง`
        : `ยังบันทึกผลขึ้นเซิร์ฟเวอร์ไม่ได้ ${pendingWinners.length} คน ผลเก็บอยู่ในเครื่องนี้และจะลองใหม่เอง`;
      retryTimer = window.setTimeout(saveWinners, RETRY_DELAY);
    }
    isSaving = false;
  };

  const countWinners = (prize: string) => winners.filter((winner) => winner.prize === prize).length;

  const renderPrizes = () => {
    prizes.forEach(({ name, quantity }, index) => {
      prizeSelect.options[index].textContent = `${name} (สุ่มแล้ว ${countWinners(name)} จาก ${quantity} คน)`;
    });
  };

  /** Shows the winners next to the slot, latest first */
  const renderWinners = () => {
    getElement('winners').hidden = !winners.length;
    getElement('winners-title').textContent = `ผู้โชคดีที่สุ่มแล้ว ${winners.length} คน`;
    winnersItems.textContent = '';
    winners.forEach(({ name, prize }, index) => {
      const item = document.createElement('li');
      const order = document.createElement('span');
      const label = document.createElement('div');
      const prizeLabel = document.createElement('small');
      order.textContent = String(index + 1);
      prizeLabel.textContent = prize;
      label.append(name, prizeLabel);
      item.append(order, label);
      winnersItems.prepend(item);
    });
    winnersItems.scrollTop = 0;
  };

  /**  Function to be trigger before spinning */
  const onSpinStart = () => {
    stopWinningAnimation();
    drawButton.disabled = true;
    prizeSelect.disabled = true;
    drawStatus.textContent = 'กำลังสุ่มรายชื่อ';
    drawButton.textContent = 'กำลังสุ่ม';
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      soundEffects.spin((MAX_REEL_ITEMS - 1) / 10);
    }
  };

  /**  Functions to be trigger after spinning */
  const onSpinEnd = async (name: string) => {
    const winner = { name, prize: prizeSelect.value, time: Date.now() };
    winners.push(winner);
    pendingWinners.push(winner);
    try {
      window.localStorage.setItem(pendingKey, JSON.stringify(pendingWinners));
    } catch (error) {
      console.error('Unable to keep the winner in this browser.', error);
    }
    saveWinners();
    renderWinners();
    renderPrizes();
    confettiAnimation();
    luckyDraw.classList.add('is-won');
    drawStatus.textContent = 'ขอแสดงความยินดี';
    // eslint-disable-next-line no-use-before-define
    const isFinished = !slot.names.length;
    drawButton.textContent = isFinished ? 'สุ่มครบทุกคนแล้ว' : 'สุ่มคนต่อไป';
    await soundEffects.win();
    drawButton.disabled = isFinished;
    prizeSelect.disabled = false;
  };

  /** Slot instance */
  const slot = new Slot({
    reelContainerSelector: '#reel',
    maxReelItems: MAX_REEL_ITEMS,
    onSpinStart,
    onSpinEnd
  });

  // Click handler for "Draw" button
  drawButton.addEventListener('click', () => {
    const prize = prizes.find(({ name }) => name === prizeSelect.value);
    // eslint-disable-next-line no-alert
    if (prize && countWinners(prize.name) >= prize.quantity && !window.confirm(`${prize.name} สุ่มครบ ${prize.quantity} คนแล้ว ต้องการสุ่มเพิ่มหรือไม่`)) {
      return;
    }
    slot.spin();
  });

  // Draw with the Enter key
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') {
      return;
    }

    // Holding the key down should not draw again
    if (event.repeat) {
      event.preventDefault();
      return;
    }

    // Focused controls handle the key themselves
    if (!(event.target as HTMLElement).closest('a, button, select')) {
      event.preventDefault();
      drawButton.click();
    }
  });

  // So that the next Enter draws
  prizeSelect.addEventListener('change', () => drawButton.focus());

  const renderSound = () => soundButton.setAttribute('aria-pressed', String(!soundEffects.mute));
  renderSound();

  soundButton.addEventListener('click', () => {
    soundEffects.mute = !soundEffects.mute;
    window.localStorage.setItem(MUTE_KEY, String(soundEffects.mute));
    renderSound();
    drawButton.focus();
  });

  // Hide fullscreen button when it is not supported
  fullscreenButton.hidden = !document.fullscreenEnabled;

  fullscreenButton.addEventListener('click', () => {
    // So that the next Enter draws instead of leaving fullscreen
    drawButton.focus();

    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      document.documentElement.requestFullscreen();
    }
  });

  window.addEventListener('online', saveWinners);

  getElement<HTMLAnchorElement>('report-link').href = `/report/${getEventId()}`;

  try {
    await saveWinners();
    const event = await api<EventDetails>('GET', path);
    const names = event.names.filter(({ removed }) => !removed).map(({ name }) => name);
    const unsavedWinners = pendingWinners.filter(({ name, time }) => (
      !event.winners.some((winner) => winner.time === time && winner.name === name)
    ));
    if (event.removeWinner) {
      unsavedWinners
        .filter(({ name }) => names.includes(name))
        .forEach(({ name }) => names.splice(names.indexOf(name), 1));
    }

    winners = [...event.winners, ...unsavedWinners];
    prizes = event.prizes;
    slot.shouldRemoveWinnerFromNameList = event.removeWinner;
    slot.names = names;

    setEventTitle(event.name);
    getElement('event-name').textContent = event.name;
    prizeSelect.append(...prizes.map(({ name }) => new Option(name, name)));
    prizeSelect.hidden = !prizes.length;
    prizeSelect.value = (prizes.find(({ name, quantity }) => countWinners(name) < quantity) ?? prizes[0])?.name ?? '';
    renderPrizes();
    renderWinners();
    drawButton.disabled = !names.length;
    drawStatus.textContent = names.length
      ? `รายชื่อทั้งหมด ${names.length} คน`
      : 'ไม่มีรายชื่อให้สุ่ม เพิ่มรายชื่อได้ที่เมนูสร้างและจัดการงาน';
  } catch (error) {
    drawStatus.textContent = 'โหลดรายชื่อไม่ได้ กรุณารีเฟรชหน้านี้';
    showError(error as Error);
  }
};

import confetti from 'canvas-confetti';
import Slot from '@js/Slot';
import SoundEffects from '@js/SoundEffects';

// Initialize slot machine
(() => {
  const drawButton = document.getElementById('draw-button') as HTMLButtonElement | null;
  const resetButton = document.getElementById('reset-button') as HTMLButtonElement | null;
  const fullscreenButton = document.getElementById('fullscreen-button') as HTMLButtonElement | null;
  const settingsButton = document.getElementById('settings-button') as HTMLButtonElement | null;
  const settingsWrapper = document.getElementById('settings') as HTMLDivElement | null;
  const settingsContent = document.getElementById('settings-panel') as HTMLDivElement | null;
  const settingsSaveButton = document.getElementById('settings-save') as HTMLButtonElement | null;
  const settingsCloseButton = document.getElementById('settings-close') as HTMLButtonElement | null;
  const luckyDraw = document.getElementById('lucky-draw') as HTMLElement | null;
  const drawStatus = document.getElementById('draw-status') as HTMLParagraphElement | null;
  const confettiCanvas = document.getElementById('confetti-canvas') as HTMLCanvasElement | null;
  const nameListTextArea = document.getElementById('name-list') as HTMLTextAreaElement | null;
  const removeNameFromListCheckbox = document.getElementById('remove-from-list') as HTMLInputElement | null;
  const enableSoundCheckbox = document.getElementById('enable-sound') as HTMLInputElement | null;

  // Graceful exit if necessary elements are not found
  if (!(
    drawButton
    && resetButton
    && fullscreenButton
    && settingsButton
    && settingsWrapper
    && settingsContent
    && settingsSaveButton
    && settingsCloseButton
    && luckyDraw
    && drawStatus
    && confettiCanvas
    && nameListTextArea
    && removeNameFromListCheckbox
    && enableSoundCheckbox
  )) {
    console.error('One or more Element ID is invalid. This is possibly a bug.');
    return;
  }

  if (!(confettiCanvas instanceof HTMLCanvasElement)) {
    console.error('Confetti canvas is not an instance of Canvas. This is possibly a bug.');
    return;
  }

  const soundEffects = new SoundEffects();
  const MAX_REEL_ITEMS = 40;
  const STORAGE_KEY = 'random-name-picker';
  const CONFETTI_COLORS = ['#facc15', '#ffffff', '#4ade80', '#f87171', '#67e8f9'];
  let confettiAnimationId;

  /** Confeetti animation instance */
  const customConfetti = confetti.create(confettiCanvas, {
    resize: true,
    disableForReducedMotion: true,
    useWorker: true
  });

  /** Triggers cconfeetti animation until animation is canceled */
  const confettiAnimation = () => {
    const windowWidth = window.innerWidth || document.documentElement.clientWidth || document.getElementsByTagName('body')[0].clientWidth;
    const confettiScale = Math.max(0.5, Math.min(1, windowWidth / 1100));

    customConfetti({
      particleCount: 1,
      gravity: 0.8,
      spread: 90,
      origin: { y: 0.6 },
      colors: [CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]],
      scalar: confettiScale
    });

    confettiAnimationId = window.requestAnimationFrame(confettiAnimation);
  };

  /** Function to stop the winning animation */
  const stopWinningAnimation = () => {
    if (confettiAnimationId) {
      window.cancelAnimationFrame(confettiAnimationId);
    }
    luckyDraw.classList.remove('is-won');
  };

  /** Saves the draw to this browser, so that it survives closing or refreshing the page */
  const saveState = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        /* eslint-disable no-use-before-define */
        names: slot.names,
        allNames: slot.allNames,
        removeWinner: slot.shouldRemoveWinnerFromNameList,
        /* eslint-enable no-use-before-define */
        mute: soundEffects.mute
      }));
    } catch (error) {
      console.error('Unable to save the draw.', error);
    }
  };

  /**  Function to be trigger before spinning */
  const onSpinStart = () => {
    stopWinningAnimation();
    drawButton.disabled = true;
    resetButton.disabled = true;
    settingsButton.disabled = true;
    drawStatus.textContent = 'กำลังสุ่มรายชื่อ';
    drawButton.textContent = 'กำลังสุ่ม';
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      soundEffects.spin((MAX_REEL_ITEMS - 1) / 10);
    }
  };

  /**  Functions to be trigger after spinning */
  const onSpinEnd = async () => {
    saveState();
    confettiAnimation();
    luckyDraw.classList.add('is-won');
    drawStatus.textContent = 'ขอแสดงความยินดี';
    drawButton.textContent = 'สุ่มคนต่อไป';
    await soundEffects.win();
    drawButton.disabled = false;
    resetButton.disabled = false;
    // eslint-disable-next-line no-use-before-define
    resetButton.hidden = !slot.hasRemovedNames;
    settingsButton.disabled = false;
  };

  /** Function to be trigger after the name list is updated */
  const onNameListChanged = () => {
    stopWinningAnimation();
    // eslint-disable-next-line no-use-before-define
    drawStatus.textContent = `รายชื่อทั้งหมด ${slot.names.length} คน`;
    drawButton.textContent = 'เริ่มสุ่ม';
    resetButton.hidden = true;
  };

  /** Slot instance */
  const slot = new Slot({
    reelContainerSelector: '#reel',
    maxReelItems: MAX_REEL_ITEMS,
    onSpinStart,
    onSpinEnd,
    onNameListChanged
  });

  /** Restores the draw saved in this browser */
  const restoreState = () => {
    try {
      const state = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null');
      if (!state) {
        return;
      }
      slot.restoreNames(state.names, state.allNames);
      slot.shouldRemoveWinnerFromNameList = state.removeWinner;
      soundEffects.mute = state.mute;
      resetButton.hidden = !slot.hasRemovedNames;
    } catch (error) {
      console.error('Unable to restore the draw.', error);
    }
  };

  restoreState();

  /** To open the setting page */
  const onSettingsOpen = () => {
    nameListTextArea.value = slot.names.length ? slot.names.join('\n') : '';
    removeNameFromListCheckbox.checked = slot.shouldRemoveWinnerFromNameList;
    enableSoundCheckbox.checked = !soundEffects.mute;
    settingsWrapper.style.display = 'block';
  };

  /** To close the setting page */
  const onSettingsClose = () => {
    settingsContent.scrollTop = 0;
    settingsWrapper.style.display = 'none';
  };

  // Click handler for "Draw" button
  drawButton.addEventListener('click', () => {
    if (!slot.names.length) {
      onSettingsOpen();
      return;
    }

    slot.spin();
  });

  // Click handler for "Reset" button
  resetButton.addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (window.confirm('นำชื่อผู้โชคดีที่ถูกตัดออกกลับมาทั้งหมดหรือไม่')) {
      slot.resetNames();
      saveState();
      drawButton.focus();
    }
  });

  // Hide fullscreen button when it is not supported
  // eslint-disable-next-line @typescript-eslint/ban-ts-comment
  // @ts-ignore - for older browsers support
  if (!(document.documentElement.requestFullscreen && document.exitFullscreen)) {
    fullscreenButton.remove();
  }

  // Click handler for "Fullscreen" button
  fullscreenButton.addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      return;
    }

    if (document.exitFullscreen) {
      document.exitFullscreen();
    }
  });

  // Click handler for "Settings" button
  settingsButton.addEventListener('click', onSettingsOpen);

  // Click handler for "Save" button for setting page
  settingsSaveButton.addEventListener('click', () => {
    const names = nameListTextArea.value.split(/\n/).filter((name) => Boolean(name.trim()));
    // Keep removed winners resettable when only other settings are changed
    if (names.join('\n') !== slot.names.join('\n')) {
      slot.names = names;
    }
    slot.shouldRemoveWinnerFromNameList = removeNameFromListCheckbox.checked;
    soundEffects.mute = !enableSoundCheckbox.checked;
    saveState();
    onSettingsClose();
  });

  // Click handler for "Discard and close" button for setting page
  settingsCloseButton.addEventListener('click', onSettingsClose);
})();

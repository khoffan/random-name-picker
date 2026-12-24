import confetti from 'canvas-confetti';
import Slot from '@js/Slot';
import SoundEffects from '@js/SoundEffects';

interface Winner {
  name: string;
  /** Time of the draw in milliseconds */
  time: number;
}

// Initialize slot machine
(() => {
  const drawButton = document.getElementById('draw-button') as HTMLButtonElement | null;
  const resetButton = document.getElementById('reset-button') as HTMLButtonElement | null;
  const fullscreenButton = document.getElementById('fullscreen-button') as HTMLButtonElement | null;
  const settingsButton = document.getElementById('settings-button') as HTMLButtonElement | null;
  const settingsWrapper = document.getElementById('settings') as HTMLDivElement | null;
  const settingsContent = document.getElementById('settings-panel') as HTMLDivElement | null;
  const settingsCloseButton = document.getElementById('settings-close') as HTMLButtonElement | null;
  const luckyDraw = document.getElementById('lucky-draw') as HTMLElement | null;
  const drawStatus = document.getElementById('draw-status') as HTMLParagraphElement | null;
  const confettiCanvas = document.getElementById('confetti-canvas') as HTMLCanvasElement | null;
  const nameForm = document.getElementById('name-form') as HTMLFormElement | null;
  const nameInput = document.getElementById('name-input') as HTMLInputElement | null;
  const namesTitle = document.getElementById('names-title') as HTMLHeadingElement | null;
  const namesItems = document.getElementById('names-items') as HTMLOListElement | null;
  const removeNameFromListCheckbox = document.getElementById('remove-from-list') as HTMLInputElement | null;
  const enableSoundCheckbox = document.getElementById('enable-sound') as HTMLInputElement | null;

  const namesClearButton = document.getElementById('names-clear') as HTMLButtonElement | null;
  const winnersSection = document.getElementById('winners') as HTMLElement | null;
  const winnersTitle = document.getElementById('winners-title') as HTMLHeadingElement | null;
  const winnersItems = document.getElementById('winners-items') as HTMLOListElement | null;
  const reportButton = document.getElementById('report-button') as HTMLButtonElement | null;
  const reportWrapper = document.getElementById('report') as HTMLDivElement | null;
  const reportSummary = document.getElementById('report-summary') as HTMLParagraphElement | null;
  const reportTable = document.getElementById('report-table') as HTMLTableElement | null;
  const reportRows = document.getElementById('report-rows') as HTMLTableSectionElement | null;
  const reportEmpty = document.getElementById('report-empty') as HTMLParagraphElement | null;
  const reportPrintButton = document.getElementById('report-print') as HTMLButtonElement | null;
  const reportCloseButton = document.getElementById('report-close') as HTMLButtonElement | null;
  const reportClearButton = document.getElementById('report-clear') as HTMLButtonElement | null;

  // Graceful exit if necessary elements are not found
  if (!(
    drawButton
    && resetButton
    && fullscreenButton
    && settingsButton
    && settingsWrapper
    && settingsContent
    && settingsCloseButton
    && luckyDraw
    && drawStatus
    && confettiCanvas
    && nameForm
    && nameInput
    && namesTitle
    && namesItems
    && removeNameFromListCheckbox
    && enableSoundCheckbox
    && namesClearButton
    && winnersSection
    && winnersTitle
    && winnersItems
    && reportButton
    && reportWrapper
    && reportSummary
    && reportTable
    && reportRows
    && reportEmpty
    && reportPrintButton
    && reportCloseButton
    && reportClearButton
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
  let winners: Winner[] = [];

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
        mute: soundEffects.mute,
        winners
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
    reportButton.disabled = true;
    drawStatus.textContent = 'กำลังสุ่มรายชื่อ';
    drawButton.textContent = 'กำลังสุ่ม';
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      soundEffects.spin((MAX_REEL_ITEMS - 1) / 10);
    }
  };

  /** Shows the winners next to the slot, latest first */
  const renderWinners = () => {
    winnersSection.hidden = !winners.length;
    winnersTitle.textContent = `ผู้โชคดีที่สุ่มแล้ว ${winners.length} คน`;
    winnersItems.textContent = '';
    winners.forEach(({ name }, index) => {
      const item = document.createElement('li');
      const order = document.createElement('span');
      order.textContent = String(index + 1);
      item.append(order, name);
      winnersItems.prepend(item);
    });
    winnersItems.scrollTop = 0;
  };

  /**  Functions to be trigger after spinning */
  const onSpinEnd = async (winner: string) => {
    winners.push({ name: winner, time: Date.now() });
    renderWinners();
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
    reportButton.disabled = false;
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
      winners = state.winners ?? [];
      renderWinners();
      resetButton.hidden = !slot.hasRemovedNames;
    } catch (error) {
      console.error('Unable to restore the draw.', error);
    }
  };

  restoreState();

  /** Shows the names in the draw in the setting page */
  const renderNames = () => {
    namesTitle.textContent = `รายชื่อที่มีอยู่ ${slot.names.length} คน`;
    namesClearButton.hidden = !slot.allNames.length;
    namesItems.textContent = '';
    slot.names.forEach((name) => {
      const item = document.createElement('li');
      const label = document.createElement('span');
      const deleteButton = document.createElement('button');
      label.textContent = name;
      deleteButton.type = 'button';
      deleteButton.className = 'text-button';
      deleteButton.textContent = 'ลบ';
      deleteButton.setAttribute('aria-label', `ลบ ${name}`);
      item.append(label, deleteButton);
      namesItems.appendChild(item);
    });
  };

  /** Winners that are out of the draw */
  const getRemovedWinners = () => {
    const removedWinners = [...slot.allNames];
    slot.names.forEach((name) => removedWinners.splice(removedWinners.indexOf(name), 1));
    return removedWinners;
  };

  /** Changes the names in the draw, winners that are out of the draw stay resettable */
  const updateNames = (names: string[]) => {
    slot.restoreNames(names, [...getRemovedWinners(), ...names]);
    resetButton.hidden = !slot.hasRemovedNames;
    saveState();
    renderNames();
  };

  /** Adds names to the draw, one name per line */
  const addNames = (value: string) => {
    // Columns copied from a spreadsheet are separated by tabs
    const newNames = value.split('\n').map((name) => name.replace(/\s+/g, ' ').trim()).filter(Boolean);

    // A repeated name gets more chances to win, or lets a winner win again
    const seenNames = new Set(slot.allNames);
    const duplicates = newNames.filter((name) => seenNames.has(name) || !seenNames.add(name));
    // eslint-disable-next-line no-alert
    if (duplicates.length && !window.confirm(`มีชื่อซ้ำ ${duplicates.length} ชื่อ เช่น "${duplicates[0]}" ต้องการเพิ่มชื่อซ้ำด้วยหรือไม่`)) {
      return;
    }

    if (newNames.length) {
      updateNames([...slot.names, ...newNames]);
      namesItems.scrollTop = namesItems.scrollHeight;
    }
    nameInput.value = '';
  };

  /** To open the setting page */
  const onSettingsOpen = () => {
    renderNames();
    removeNameFromListCheckbox.checked = slot.shouldRemoveWinnerFromNameList;
    enableSoundCheckbox.checked = !soundEffects.mute;
    settingsWrapper.style.display = 'block';
    nameInput.focus();
  };

  /** To close the setting page */
  const onSettingsClose = () => {
    settingsContent.scrollTop = 0;
    settingsWrapper.style.display = 'none';
    drawButton.focus();
  };

  /** Shows the winners in the report page */
  const renderReport = () => {
    reportRows.textContent = '';
    winners.forEach(({ name, time }, index) => {
      const row = reportRows.insertRow();
      row.insertCell().textContent = String(index + 1);
      row.insertCell().textContent = name;
      row.insertCell().textContent = new Date(time).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'medium' });
    });
    reportSummary.textContent = `ผู้โชคดี ${winners.length} คน รายชื่อที่เหลือ ${slot.names.length} คน`;
    reportTable.hidden = !winners.length;
    reportEmpty.hidden = winners.length > 0;
    reportPrintButton.hidden = !winners.length;
    reportClearButton.hidden = !winners.length;
  };

  // Click handler for "Draw" button
  drawButton.addEventListener('click', () => {
    if (!slot.names.length) {
      onSettingsOpen();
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

    const isPageOpen = [settingsWrapper, reportWrapper].some(({ style }) => style.display === 'block');
    // Focused buttons and inputs handle the key themselves
    if (!isPageOpen && !(event.target as HTMLElement).closest('button, input')) {
      event.preventDefault();
      drawButton.click();
    }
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
    // So that the next Enter draws instead of leaving fullscreen
    drawButton.focus();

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

  // Handlers for adding names
  nameForm.addEventListener('submit', (event) => {
    event.preventDefault();
    addNames(nameInput.value);
    nameInput.focus();
  });

  nameInput.addEventListener('paste', (event) => {
    const text = event.clipboardData?.getData('text') ?? '';
    // A text input would join the lines into a single name
    if (text.trim().includes('\n')) {
      event.preventDefault();
      addNames(text);
    }
  });

  // Click handler for "Delete" buttons of the names
  namesItems.addEventListener('click', (event) => {
    const deleteButtons = Array.from(namesItems.querySelectorAll('button'));
    const index = deleteButtons.indexOf(event.target as HTMLButtonElement);
    if (index >= 0) {
      updateNames(slot.names.filter((_, i) => i !== index));
      (namesItems.querySelectorAll('button')[index] ?? nameInput).focus();
    }
  });

  // Change handlers for the switches
  removeNameFromListCheckbox.addEventListener('change', () => {
    slot.shouldRemoveWinnerFromNameList = removeNameFromListCheckbox.checked;
    saveState();
  });

  enableSoundCheckbox.addEventListener('change', () => {
    soundEffects.mute = !enableSoundCheckbox.checked;
    saveState();
  });

  // Click handler for "Delete all names" button
  namesClearButton.addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (window.confirm('ลบรายชื่อทั้งหมดหรือไม่ (รายงานผู้โชคดียังอยู่)')) {
      slot.names = [];
      saveState();
      renderNames();
      nameInput.focus();
    }
  });

  // Click handlers for report page
  reportButton.addEventListener('click', () => {
    renderReport();
    reportWrapper.style.display = 'block';
    reportCloseButton.focus();
  });

  reportCloseButton.addEventListener('click', () => {
    reportWrapper.style.display = 'none';
    drawButton.focus();
  });

  reportPrintButton.addEventListener('click', () => window.print());

  reportClearButton.addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (window.confirm('ล้างรายงานผู้โชคดีทั้งหมดหรือไม่ เมื่อล้างแล้วจะกู้คืนไม่ได้')) {
      winners = [];
      renderWinners();
      saveState();
      renderReport();
    }
  });

  // Click handler for "Close" button for setting page
  settingsCloseButton.addEventListener('click', onSettingsClose);
})();

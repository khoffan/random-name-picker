import {
  api, EventDetails, getElement, getEventId, setEventTitle, showError
} from '@js/utils';

export default () => {
  const path = `/events/${getEventId()}`;
  const eventNameInput = getElement<HTMLInputElement>('event-name');
  const prizeNameInput = getElement<HTMLInputElement>('prize-name');
  const prizeQuantityInput = getElement<HTMLInputElement>('prize-quantity');
  const prizeItems = getElement('prizes-items');
  const nameInput = getElement<HTMLInputElement>('name-input');
  const nameItems = getElement('names-items');
  const removeWinnerCheckbox = getElement<HTMLInputElement>('remove-winner');
  let names: EventDetails['names'] = [];

  getElement<HTMLAnchorElement>('draw-link').href = `/draw/${getEventId()}`;

  /** Creates a list item with a button that deletes it */
  const createItem = (text: string, note: string, deletePath: string) => {
    const item = document.createElement('li');
    const label = document.createElement('span');
    const deleteButton = document.createElement('button');
    label.textContent = text;
    deleteButton.type = 'button';
    deleteButton.className = 'text-button';
    deleteButton.textContent = 'ลบ';
    deleteButton.setAttribute('aria-label', `ลบ ${text}`);
    // eslint-disable-next-line no-use-before-define
    deleteButton.addEventListener('click', () => update('DELETE', deletePath));
    item.append(label, note, deleteButton);
    return item;
  };

  const load = async () => {
    const event = await api<EventDetails>('GET', path);
    names = event.names;
    setEventTitle(event.name);
    const removedCount = names.filter(({ removed }) => removed).length;

    if (document.activeElement !== eventNameInput) {
      eventNameInput.value = event.name;
    }
    prizeItems.replaceChildren(...event.prizes.map(({ id, name, quantity }) => createItem(name, `${quantity} คน`, `${path}/prizes/${id}`)));
    getElement('names-title').textContent = `รายชื่อ ${names.length} คน`;
    getElement('names-clear').hidden = !names.length;
    nameItems.replaceChildren(...names.map(({ id, name, removed }) => createItem(name, removed ? 'ได้รางวัลแล้ว' : '', `${path}/names/${id}`)));
    removeWinnerCheckbox.checked = event.removeWinner;
    getElement('results').hidden = !(event.winners.length || removedCount);
    getElement('results-summary').textContent = `สุ่มแล้ว ${event.winners.length} คน ไม่อยู่ในการสุ่มรอบต่อไป ${removedCount} คน`;
    getElement('restore-button').hidden = !removedCount;
  };

  /** Changes the event, then shows what is saved. Returns whether it is changed */
  const update = async (method: string, resourcePath: string, body?: object) => {
    let isChanged = false;
    try {
      await api(method, resourcePath, body);
      isChanged = true;
    } catch (error) {
      showError(error as Error);
    }
    await load().catch(showError);
    return isChanged;
  };

  /** Adds names to the draw, one name per line */
  const addNames = async (value: string) => {
    // Columns copied from a spreadsheet are separated by tabs
    const newNames = value.split('\n').map((name) => name.replace(/\s+/g, ' ').trim()).filter(Boolean);

    // A repeated name gets more chances to win, or lets a winner win again
    const seenNames = new Set(names.map(({ name }) => name));
    const duplicates = newNames.filter((name) => seenNames.has(name) || !seenNames.add(name));
    // eslint-disable-next-line no-alert
    if (duplicates.length && !window.confirm(`มีชื่อซ้ำ ${duplicates.length} ชื่อ เช่น "${duplicates[0]}" ต้องการเพิ่มชื่อซ้ำด้วยหรือไม่`)) {
      return;
    }

    if (newNames.length) {
      // Cleared first, so that the next name can be typed while this one is saved
      nameInput.value = '';
      if (await update('POST', `${path}/names`, { names: newNames })) {
        nameItems.scrollTop = nameItems.scrollHeight;
      } else if (!nameInput.value) {
        nameInput.value = value;
      }
    }
  };

  load().catch(showError);

  eventNameInput.addEventListener('change', () => update('PATCH', path, { name: eventNameInput.value }));

  removeWinnerCheckbox.addEventListener('change', () => update('PATCH', path, { removeWinner: removeWinnerCheckbox.checked }));

  getElement('prize-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (await update('POST', `${path}/prizes`, { name: prizeNameInput.value, quantity: prizeQuantityInput.valueAsNumber })) {
      prizeNameInput.value = '';
      prizeQuantityInput.value = '1';
    }
    prizeNameInput.focus();
  });

  getElement('name-form').addEventListener('submit', (event) => {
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

  getElement('names-clear').addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (window.confirm('ลบรายชื่อทั้งหมดหรือไม่ (รายงานผู้โชคดียังอยู่)')) {
      update('DELETE', `${path}/names`);
    }
  });

  getElement('restore-button').addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (window.confirm('นำผู้โชคดีกลับเข้ารายชื่อ เพื่อให้มีสิทธิ์สุ่มอีกครั้งหรือไม่ (รายงานผู้โชคดียังอยู่)')) {
      update('POST', `${path}/restore`);
    }
  });

  getElement('results-clear').addEventListener('click', () => {
    // eslint-disable-next-line no-alert
    if (window.confirm('ล้างรายงานผู้โชคดีทั้งหมด และนำทุกคนกลับเข้ารายชื่อหรือไม่ เมื่อล้างแล้วจะกู้คืนไม่ได้')) {
      update('DELETE', `${path}/winners`);
    }
  });
};

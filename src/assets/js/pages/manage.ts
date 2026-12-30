import {
  api, EventSummary, getElement, showError
} from '@js/utils';

/** Where the draw was saved before there was a server */
const OLD_STORAGE_KEY = 'random-name-picker';

export default () => {
  const eventItems = getElement('events-items');
  const eventNameInput = getElement<HTMLInputElement>('event-name');
  const importNotice = getElement('import');

  const openEvent = ({ id }: { id: number }) => window.location.assign(`/manage/${id}`);

  const loadEvents = async () => {
    const events = await api<EventSummary[]>('GET', '/events');
    getElement('events-empty').hidden = events.length > 0;
    eventItems.textContent = '';
    events.forEach(({
      id, name, remaining, winners, createdAt
    }) => {
      const item = document.createElement('li');
      const title = document.createElement('h3');
      const summary = document.createElement('p');
      const editLink = document.createElement('a');
      const deleteButton = document.createElement('button');
      title.textContent = name;
      summary.textContent = `สร้างเมื่อ ${new Date(createdAt).toLocaleDateString('th-TH', { dateStyle: 'medium' })} เหลือในรายชื่อ ${remaining} คน สุ่มแล้ว ${winners} คน`;
      editLink.href = `/manage/${id}`;
      editLink.className = 'solid-button solid-button--outline';
      editLink.textContent = 'ตั้งค่างาน';
      editLink.setAttribute('aria-label', `ตั้งค่างาน ${name}`);
      deleteButton.type = 'button';
      deleteButton.className = 'text-button';
      deleteButton.textContent = 'ลบงาน';
      deleteButton.setAttribute('aria-label', `ลบงาน ${name}`);
      deleteButton.addEventListener('click', () => {
        // eslint-disable-next-line no-alert
        if (window.confirm(`ลบงาน "${name}" พร้อมรายชื่อและผลการสุ่มทั้งหมดหรือไม่ เมื่อลบแล้วจะกู้คืนไม่ได้`)) {
          api('DELETE', `/events/${id}`).then(loadEvents).catch(showError);
        }
      });
      item.append(title, summary, editLink, deleteButton);
      eventItems.appendChild(item);
    });
  };

  loadEvents().catch(showError);

  getElement('event-form').addEventListener('submit', (event) => {
    event.preventDefault();
    api<{ id: number }>('POST', '/events', { name: eventNameInput.value }).then(openEvent).catch(showError);
  });

  // Offer to import the draw that an earlier version saved in this browser
  try {
    const state = JSON.parse(window.localStorage.getItem(OLD_STORAGE_KEY) ?? 'null');
    const names: string[] = state?.names ?? [];
    const removedNames: string[] = [...(state?.allNames ?? [])];
    names.forEach((name) => {
      const index = removedNames.indexOf(name);
      if (index >= 0) {
        removedNames.splice(index, 1);
      }
    });
    const winners = state?.winners ?? [];
    importNotice.hidden = !(names.length + removedNames.length + winners.length);
    getElement('import-text').textContent = `พบข้อมูลเดิมในเครื่องนี้ รายชื่อ ${names.length + removedNames.length} คน ผู้โชคดี ${winners.length} คน`;

    getElement<HTMLButtonElement>('import-button').addEventListener('click', async ({ currentTarget }) => {
      const button = currentTarget as HTMLButtonElement;
      button.disabled = true;
      try {
        const event = await api<{ id: number }>('POST', '/events', {
          name: 'ข้อมูลเดิม', removeWinner: state.removeWinner, names, removedNames, winners
        });
        window.localStorage.removeItem(OLD_STORAGE_KEY);
        openEvent(event);
      } catch (error) {
        button.disabled = false;
        showError(error as Error);
      }
    });
  } catch (error) {
    console.error('Unable to read the draw saved in this browser.', error);
  }
};

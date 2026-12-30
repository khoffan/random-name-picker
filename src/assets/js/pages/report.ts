import {
  api, EventDetails, getElement, getEventId, setEventTitle, showError
} from '@js/utils';

export default async () => {
  const table = getElement<HTMLTableElement>('report-table');
  const rows = getElement<HTMLTableSectionElement>('report-rows');
  const printButton = getElement('report-print');

  getElement<HTMLAnchorElement>('draw-link').href = `/draw/${getEventId()}`;
  printButton.addEventListener('click', () => window.print());

  try {
    const { name: eventName, names, winners } = await api<EventDetails>('GET', `/events/${getEventId()}`);
    winners.forEach(({ name, prize, time }, index) => {
      const row = rows.insertRow();
      row.insertCell().textContent = String(index + 1);
      row.insertCell().textContent = name;
      row.insertCell().textContent = prize || '-';
      row.insertCell().textContent = new Date(time).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'medium' });
    });
    setEventTitle(eventName);
    getElement('report-event').textContent = eventName;
    getElement('report-summary').textContent = `ผู้โชคดี ${winners.length} คน รายชื่อที่เหลือ ${names.filter(({ removed }) => !removed).length} คน`;
    table.hidden = !winners.length;
    printButton.hidden = !winners.length;
    getElement('report-empty').hidden = winners.length > 0;
  } catch (error) {
    showError(error as Error);
  }
};

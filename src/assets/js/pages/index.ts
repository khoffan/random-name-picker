import {
  api, EventSummary, getElement, showError
} from '@js/utils';

export default async () => {
  const eventItems = getElement('events-items');

  try {
    const events = await api<EventSummary[]>('GET', '/events');
    getElement('events-empty').hidden = events.length > 0;
    events.forEach(({
      id, name, remaining, winners
    }) => {
      const item = document.createElement('li');
      const title = document.createElement('h2');
      const summary = document.createElement('p');
      const drawLink = document.createElement('a');
      const reportLink = document.createElement('a');
      title.textContent = name;
      summary.textContent = `เหลือในรายชื่อ ${remaining} คน สุ่มแล้ว ${winners} คน`;
      drawLink.href = `/draw/${id}`;
      drawLink.className = 'solid-button';
      drawLink.textContent = 'เปิดหน้าสุ่ม';
      drawLink.setAttribute('aria-label', `เปิดหน้าสุ่ม ${name}`);
      reportLink.href = `/report/${id}`;
      reportLink.className = 'solid-button solid-button--outline';
      reportLink.textContent = 'รายงาน';
      reportLink.setAttribute('aria-label', `รายงาน ${name}`);
      item.append(title, summary, drawLink, reportLink);
      eventItems.appendChild(item);
    });
  } catch (error) {
    showError(error as Error);
  }
};

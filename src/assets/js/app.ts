import { api, showError } from '@js/utils';
import draw from '@js/pages/draw';
import event from '@js/pages/event';
import index from '@js/pages/index';
import login from '@js/pages/login';
import manage from '@js/pages/manage';
import report from '@js/pages/report';

const pages: { [page: string]: () => void } = {
  draw, event, index, login, manage, report
};

// The back button may show a page as it was before the event was edited
window.addEventListener('pageshow', ({ persisted }) => {
  if (persisted) {
    window.location.reload();
  }
});

document.getElementById('logout-button')?.addEventListener('click', () => {
  api('POST', '/logout').then(() => window.location.assign('/login')).catch(showError);
});

pages[document.body.dataset.page ?? '']();

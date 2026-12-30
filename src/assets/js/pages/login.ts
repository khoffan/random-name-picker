import { api, getElement } from '@js/utils';

export default () => {
  const passwordInput = getElement<HTMLInputElement>('password');
  const errorMessage = getElement('login-error');

  getElement('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    errorMessage.textContent = '';
    try {
      await api('POST', '/login', { password: passwordInput.value });
      // Only paths of this site, the parameter can be set by any link
      const next = new URLSearchParams(window.location.search).get('next') ?? '';
      window.location.assign(/^\/[a-z]+(\/\d+)?$/.test(next) ? next : '/');
    } catch (error) {
      errorMessage.textContent = (error as Error).message;
      passwordInput.select();
    }
  });
};

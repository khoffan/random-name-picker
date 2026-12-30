export interface Winner {
  name: string;
  /** Name of the prize, empty when the event has no prizes */
  prize: string;
  /** Time of the draw in milliseconds */
  time: number;
}

export interface EventSummary {
  id: number;
  name: string;
  createdAt: number;
  /** Number of names that are still in the draw */
  remaining: number;
  /** Number of winners */
  winners: number;
}

export interface EventDetails {
  id: number;
  name: string;
  /** Whether winners leave the draw */
  removeWinner: boolean;
  names: { id: number; name: string; removed: 0 | 1 }[];
  prizes: { id: number; name: string; quantity: number }[];
  winners: Winner[];
}

export class ApiError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

/** Calls the API, throws an ApiError with a message that can be shown to the user */
export const api = async <T = unknown>(method: string, path: string, body?: object): Promise<T> => {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(15000)
    });
  } catch {
    throw new ApiError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ต');
  }

  const result = await response.json().catch(() => null);
  if (!response.ok || !result) {
    throw new ApiError(result?.message ?? 'เซิร์ฟเวอร์ขัดข้อง', response.status);
  }
  return result;
};

/** Shows an error of the API, or the login page when the session has expired */
export const showError = (error: Error) => {
  if (error instanceof ApiError && error.status === 401) {
    window.location.assign(`/login?next=${window.location.pathname}`);
    return;
  }
  // eslint-disable-next-line no-alert
  window.alert(error.message);
};

/** ID of the event in the URL of the page, such as /draw/1 */
export const getEventId = () => Number(/\d+/.exec(window.location.pathname)?.[0]);

const pageTitle = document.title;

/** Puts the name of the event first in the browser tab, where it is not cut off */
export const setEventTitle = (eventName: string) => {
  document.title = `${eventName} | ${pageTitle}`;
};

export const getElement = <T extends HTMLElement = HTMLElement>(id: string): T => {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Element #${id} is not found. This is possibly a bug.`);
  }
  return element as T;
};

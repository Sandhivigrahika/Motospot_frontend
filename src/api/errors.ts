// Turns an axios error from the shared api client into something a screen can show.
//   network      → no response (offline, or the server is still waking up)
//   unauthorized → 401; the global interceptor already shows the session-expired prompt
//   server       → any other error response; `message` is the backend's `detail` when present
export type ApiErrorInfo = {
  kind: 'network' | 'unauthorized' | 'server';
  message: string;
};

export function describeApiError(error: any): ApiErrorInfo {
  const response = error?.response;
  if (!response) {
    return {
      kind: 'network',
      message: 'Could not reach the server. It may be waking up — try again in a moment.',
    };
  }
  if (response.status === 401) {
    return { kind: 'unauthorized', message: 'Your session has expired.' };
  }
  const detail = response.data?.detail;
  return {
    kind: 'server',
    message: typeof detail === 'string' ? detail : `Something went wrong (status ${response.status})`,
  };
}

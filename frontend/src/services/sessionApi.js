export const sessionRequestOptions = {
  baseURL: "/",
  headers: { "X-Culin-Session": "1" },
};

async function sendSessionRequest(action, authorization) {
  return fetch(`/api/auth/${action}`, {
    method: "POST",
    headers: { ...sessionRequestOptions.headers, ...(authorization ? { Authorization: authorization } : {}) },
    credentials: "same-origin",
    signal: AbortSignal.timeout(10_000),
  });
}

export function sessionRequest(action, authorization) {
  const send = async () => {
    const response = await sendSessionRequest(action, authorization);
    if (action === "refresh" && response.status === 409) {
      await new Promise(resolve => setTimeout(resolve, 300));
      return sendSessionRequest(action, authorization);
    }
    return response;
  };
  return navigator.locks ? navigator.locks.request("culinshare-session", send) : send();
}

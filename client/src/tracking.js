export function sessionId() {
  try {
    let id = localStorage.getItem("sid");
    if (!id) {
      id =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("sid", id);
    }
    return id;
  } catch {
    return "anonymous";
  }
}

// Fire-and-forget: tracking must never slow down or break the UI.
export function track(type, productId, extra = {}) {
  try {
    const token = localStorage.getItem("token");
    fetch("/api/events", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ type, productId, sessionId: sessionId(), ...extra }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // ignore tracking failures
  }
}
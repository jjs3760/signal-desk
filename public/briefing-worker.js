self.addEventListener("push", event => {
  const release = event.data?.text() || "";
  event.waitUntil(self.registration.showNotification("Signal Desk", {
    body: "새 시장 브리핑이 공개됐어요. 눌러서 확인하세요.",
    tag: "briefing-" + release,
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(clients.openWindow(self.registration.scope));
});

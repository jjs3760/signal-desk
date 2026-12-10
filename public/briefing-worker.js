self.addEventListener("push", event => {
  const release = event.data?.text() || "";
  event.waitUntil(self.registration.showNotification("Signal Desk", {
    body: release === "test" ? "테스트 알림이 도착했어요." : "새 시장 브리핑이 공개됐어요. 눌러서 확인하세요.",
    tag: "briefing-" + release,
  }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(clients.openWindow(self.registration.scope));
});

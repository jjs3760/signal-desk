import React, { useEffect, useState } from "react";

export default function PushSettings() {
  const [config, setConfig] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (!("serviceWorker" in navigator && "PushManager" in window)) return;
    async function prepare() {
      const base = import.meta.env.BASE_URL;
      await navigator.serviceWorker.register(base + "briefing-worker.js");
      const registration = await navigator.serviceWorker.ready;
      const response = await fetch(base + "push-key.json");
      const key = await response.json();
      setSubscription(await registration.pushManager.getSubscription());
      setConfig({ registration, key });
    }
    prepare().catch(() => setMessage("알림 설정을 불러오지 못했어요. 앱을 다시 열어 주세요."));
  }, []);

  async function subscribe() {
    try {
      const value = await config.registration.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: config.key,
      });
      setSubscription(value);
      setMessage("");
    } catch {
      setMessage("아이폰 설정에서 Signal Desk 알림 권한을 확인해 주세요.");
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(subscription));
      setMessage("복사했어요. GitHub 비밀값에 붙여 넣으세요.");
    } catch {
      setMessage("복사 권한을 확인한 뒤 다시 시도해 주세요.");
    }
  }
  return <details className="push-settings">
    <summary>브리핑 알림</summary>
    {subscription ? <>
      <p>처음 한 번, 구독 정보를 복사한 뒤 GitHub 비밀값 이름을 <code>WEB_PUSH_SUBSCRIPTION</code>으로 입력하고 저장하세요.</p>
      <button onClick={copy}>구독 정보 복사</button>{" "}
      <a href="https://github.com/jjs3760/signal-desk/settings/secrets/actions/new" target="_blank" rel="noreferrer">GitHub 비밀값 등록</a>
    </> : config ? <button onClick={subscribe}>브리핑 알림 허용</button> :
      <p>아이폰 Safari에서 공유 → 홈 화면에 추가를 누른 뒤, 홈 화면의 Signal Desk를 열어 주세요.</p>}
    {message && <p role="status">{message}</p>}
  </details>;
}

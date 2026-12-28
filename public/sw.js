// 이 앱은 서비스워커를 쓰지 않는다. 같은 주소(localhost:3000 등)를 쓰던 다른 프로젝트의
// 서비스워커가 옛 파일을 내주어 화면이 멈추는 일이 있어, 저장된 것을 지우고 스스로 등록을 푼다.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url).catch(() => {});
})()));

import webpush from "web-push";
import { readFile } from "node:fs/promises";

let subscription;
try {
  subscription = JSON.parse(process.env.WEB_PUSH_SUBSCRIPTION);
} catch {
  throw new Error("The registered push subscription must contain valid JSON.");
}
const publicKey = JSON.parse(await readFile(new URL("../public/push-key.json", import.meta.url)));
webpush.setVapidDetails("https://github.com/jjs3760/signal-desk", publicKey, process.env.WEB_PUSH_PRIVATE_KEY);
try {
  await webpush.sendNotification(subscription, process.env.RELEASE_ID, { TTL: 3600 });
} catch (error) {
  console.error("Push delivery failed", error.statusCode || error.code);
  process.exitCode = 1;
}

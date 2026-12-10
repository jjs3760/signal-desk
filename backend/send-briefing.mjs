import webpush from "web-push";
import { readFile } from "node:fs/promises";

const subscription = JSON.parse(process.env.WEB_PUSH_SUBSCRIPTION);
const publicKey = JSON.parse(await readFile(new URL("../public/push-key.json", import.meta.url)));
webpush.setVapidDetails("https://github.com/jjs3760/signal-desk", publicKey, process.env.WEB_PUSH_PRIVATE_KEY);
try {
  await webpush.sendNotification(subscription, process.env.RELEASE_ID, { TTL: 3600 });
} catch (error) {
  console.error("Push delivery failed", error.statusCode || error.code);
  process.exitCode = 1;
}

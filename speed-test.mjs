import http from "node:http";
import https from "node:https";

const REQUEST_COUNT = 10;

/**
 * Полностью читает один HTTP(S)-ответ и измеряет длительность запроса.
 * @param {URL} url Адрес ресурса для GET-запроса.
 * @returns {Promise<{bytes: number, elapsedMs: number}>} Объём тела в байтах и длительность в миллисекундах.
 */
async function download(url) {
  const client = url.protocol === "https:" ? https : http;
  const startedAt = performance.now();
  let timeoutError;
  const response = await new Promise((resolve, reject) => {
    const request = client.get(
      url,
      { headers: { "User-Agent": "speed-test" } },
      resolve,
    );
    request.once("error", reject);
    request.setTimeout(30_000, () => {
      timeoutError = new Error("Сетевой таймаут — 30 секунд без данных.");
      request.destroy(timeoutError);
    });
  });

  if (response.statusCode < 200 || response.statusCode >= 300) {
    response.destroy();
    throw new Error(`Сервер вернул HTTP ${response.statusCode}.`);
  }

  let bytes = 0;
  try {
    for await (const chunk of response) {
      bytes += chunk.length;
    }
  } catch (error) {
    throw timeoutError ?? error;
  }

  return { bytes, elapsedMs: performance.now() - startedAt };
}

/**
 * Читает адрес из командной строки, выполняет замер и печатает итоговые показатели.
 */
async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1) {
    throw new Error('Команда запуска — node speed-test.mjs "<URL>".');
  }

  const url = new URL(args[0]);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Укажите URL с протоколом HTTP или HTTPS.");
  }

  let totalBytes = 0;
  let totalMs = 0;
  for (let request = 0; request < REQUEST_COUNT; request += 1) {
    const { bytes, elapsedMs } = await download(url);
    totalBytes += bytes;
    totalMs += elapsedMs;
  }

  const averageMs = totalMs / REQUEST_COUNT;
  const totalSeconds = totalMs / 1_000;
  const megabitsPerSecond = (totalBytes * 8) / totalSeconds / 1_000_000;
  const formattedSpeed =
    megabitsPerSecond > 0 && megabitsPerSecond < 0.01
      ? megabitsPerSecond.toLocaleString("en-US", {
          minimumSignificantDigits: 2,
          maximumSignificantDigits: 2,
        })
      : megabitsPerSecond.toFixed(2);

  console.log(`Среднее время запроса — ${averageMs.toFixed(2)} мс`);
  console.log(`Общий объём — ${totalBytes} байт`);
  console.log(`Скорость скачивания — ${formattedSpeed} Мбит/с`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});

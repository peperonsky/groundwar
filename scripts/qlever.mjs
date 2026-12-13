// How the data builds wait when QLever (https://qlever.dev) turns a query
// away, shared by all four scripts.
//
// QLever gives each client a budget of query time per hour (600 seconds in
// any 3,600 as of December 2026). Past it, it answers 429 with a message
// saying how long to wait ("... Please retry in 71s"). On GitHub's runners
// the "client" is an address shared with other people's jobs, so their
// queries can use the budget up before ours start: the build of 7 December
// 2026 gave up after four minutes of 429s on every script. So a refused
// query now waits as long as QLever asks (or backs off on its own when it
// doesn't say), and keeps trying for up to MAX_WAIT_MS before the build
// gives up and keeps last week's data.

export const MAX_WAIT_MS = 60 * 60 * 1000;

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// How long to wait before the given attempt (1, 2, ...) at a query that
// was refused with this response: whichever is longest of what QLever's
// message asks for (plus a few seconds' margin), its Retry-After header,
// and our own backoff (15 s more each time, at most 5 minutes).
export function retryWait(attempt, text = "", retryAfter = null) {
  const asked = /retry in (\d+(?:\.\d+)?)\s*s/i.exec(text)?.[1];
  const header = Number(retryAfter);
  return Math.max(
    asked ? (Number(asked) + 5) * 1000 : 0,
    header > 0 ? header * 1000 : 0,
    Math.min(15000 * attempt, 5 * 60 * 1000)
  );
}

// Tracks one query's retries: wait(...) sleeps before the next attempt,
// or throws once the total would pass MAX_WAIT_MS.
export function retrier(name) {
  let waited = 0;
  let attempt = 0;
  return async function wait(problem, text, retryAfter) {
    attempt++;
    const ms = retryWait(attempt, text, retryAfter);
    if (waited + ms > MAX_WAIT_MS) throw new Error(`${name} kept failing after ${Math.round(waited / 60000)} minutes: ${problem}`);
    waited += ms;
    console.warn(`  ${name}: ${problem}, retrying in ${Math.round(ms / 1000)}s`);
    await sleep(ms);
  };
}

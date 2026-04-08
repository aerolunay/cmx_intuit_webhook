async function retry(fn, options = {}) {

  const {
    retries = 3,
    delay = 1000,
    factor = 2
  } = options;

  let attempt = 0;

  while (attempt <= retries) {
    try {
      return await fn();
    } catch (err) {

      const status = err.response?.status;

      const retryable =
        status === 429 ||
        status === 500 ||
        status === 502 ||
        status === 503 ||
        status === 504;

      if (!retryable || attempt === retries) {
        throw err;
      }

      const wait = delay * Math.pow(factor, attempt);

      console.warn(
        `⚠️ Retry ${attempt + 1}/${retries} after ${wait}ms`,
        err.message
      );

      await new Promise(res => setTimeout(res, wait));

      attempt++;
    }
  }
}

module.exports = { retry };
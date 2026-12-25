// Preloaded in the original's Node: GitHub's API is at $WHOLE_GITHUB.
const real = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = String(input?.url ?? input);
  return real(url.startsWith("https://api.github.com/") ? url.replace("https://api.github.com", process.env.WHOLE_GITHUB) : input, init);
};

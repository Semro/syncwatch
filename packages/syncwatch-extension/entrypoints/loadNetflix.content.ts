export default defineContentScript({
  matches: ['https://www.netflix.com/*'],
  async main() {
    await injectScript('/netflix.js');
  },
});

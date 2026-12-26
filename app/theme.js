// The colours and the size of the text, before anything is drawn, so that nothing flashes. more.js changes them.
/* exported look */
if (!isSecureContext && location.protocol === 'http:') location.replace(location.href.replace('http:', 'https:'));      // (it needs it)

const look = {
  had(name, otherwise) { try { return localStorage.getItem(name) ?? otherwise; } catch { return otherwise; } },
  /** Put them on the page: the theme is "dark", "light" or "phone" (as the phone has it), and the size a percentage. */
  on() {
    const theme = look.had('theme', 'dark'), light = theme === 'light' || theme === 'phone' && matchMedia('(prefers-color-scheme: light)').matches;
    document.documentElement.dataset.theme = light ? 'light' : 'dark';
    document.documentElement.style.fontSize = `${look.had('size', '100')}%`;
    document.querySelector('meta[name=theme-color]').content = light ? '#EDEAE2' : '#16171B';
  },
};
look.on();
matchMedia('(prefers-color-scheme: light)').addEventListener('change', look.on);

// On a phone the app starts at once. On a wide screen it is shown inside a phone-sized frame,
// because Bloom is designed for a phone.
const wide = window.top === window.self && window.innerWidth >= 700;

if (wide) {
  const phone = document.createElement('iframe');
  phone.className = 'phone';
  phone.title = 'Bloom';
  phone.src = window.location.href;
  // The app inside the frame finishes a sign-in; the address bar keeps only the view.
  history.replaceState(null, '', window.location.pathname + window.location.hash);
  const shell = document.createElement('div');
  shell.className = 'phone-shell';
  shell.append(phone);
  document.body.className = 'desk';
  document.body.replaceChildren(shell);
} else {
  import('./app.js');
}

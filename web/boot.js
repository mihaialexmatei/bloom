// On a phone the app starts at once. On a wide screen it is shown inside a phone-sized frame,
// because Bloom is designed for a phone.
const wide = window.top === window.self && window.innerWidth >= 700;

if (wide) {
  const phone = document.createElement('iframe');
  phone.className = 'phone';
  phone.title = 'Bloom';
  phone.src = window.location.href;
  document.body.className = 'desk';
  document.body.replaceChildren(phone);
} else {
  import('./app.js');
}

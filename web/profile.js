// "About you" in Settings: diet, goal, weight and a short note, saved to the account.
// The chat uses diet, goal and note; the weight never goes into a chat.
import { get, probe, put } from './api.js';

function values(form) {
  const weight = form.elements.weight_kg.value;
  const age = form.elements.age?.value;
  return {
    diet: form.elements.diet.value || null,
    goal: form.elements.goal.value || null,
    age: age ? Number(age) : null,
    weight_kg: weight ? Number(weight) : null,
    note: form.elements.note.value.trim() || null,
  };
}

function fill(form, profile) {
  form.elements.diet.value = profile.diet ?? '';
  form.elements.goal.value = profile.goal ?? '';
  if (form.elements.age) form.elements.age.value = profile.age ?? '';
  form.elements.weight_kg.value = profile.weight_kg ?? '';
  form.elements.note.value = profile.note ?? '';
}

export async function initProfile() {
  const form = document.getElementById('profile-form');
  const status = document.getElementById('profile-status');
  if (!(await probe())) return;
  try { fill(form, await get('/profile')); } catch { return; }
  form.hidden = false;

  form.addEventListener('change', async () => {
    if (!form.reportValidity()) return;
    try {
      fill(form, await put('/profile', values(form)));
      status.textContent = 'Saved.';
    } catch {
      status.textContent = 'Not saved. Try again in a moment.';
    }
  });
  form.addEventListener('submit', (event) => event.preventDefault());
}

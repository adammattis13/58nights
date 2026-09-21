(() => {
  'use strict';
  const form = document.getElementById('contactForm');
  if (!form) return;
  const status = document.getElementById('formStatus');
  const query = new URLSearchParams(window.location.search);
  const project = query.get('project');
  const knownProjects = ['Orion’s Kin', 'The Everyday Executive', 'Business Agility Now', 'The Adam Mattis Show', 'Agile Amp’ed'];
  if (knownProjects.includes(project)) {
    form.elements.message.value = `I’d like to learn more about ${project}.\n\n`;
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    const original = button.innerHTML;
    button.disabled = true;
    button.textContent = 'Sending…';
    form.setAttribute('aria-busy', 'true');
    status.className = 'form-status';
    status.textContent = '';
    const data = Object.fromEntries(new FormData(form));
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data), signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error('Unable to send');
      status.className = 'form-status success';
      status.textContent = 'Message sent. We’ll be in touch soon.';
      form.reset();
    } catch (error) {
      status.className = 'form-status error';
      status.textContent = error.name === 'AbortError'
        ? 'The request timed out. Your message is still here. Please try again or email hello@58nights.com.'
        : 'We couldn’t send your message. Please try again or email hello@58nights.com.';
    } finally {
      clearTimeout(timeout);
      button.disabled = false;
      button.innerHTML = original;
      form.removeAttribute('aria-busy');
    }
  });
})();

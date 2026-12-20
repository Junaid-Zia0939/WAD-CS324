(function () {
  const root = document.body.dataset.root || '';
  const history = [];
  let role = 'guest';

  function isVisible(element) {
    const style = window.getComputedStyle(element);
    return style.display !== 'none' && style.visibility !== 'hidden' && element.getClientRects().length > 0;
  }

  function buildPageContext() {
    const headings = [...document.querySelectorAll('h1, h2')]
      .filter(isVisible).map((element) => element.innerText.trim()).filter(Boolean).slice(0, 30);
    const buttons = [...document.querySelectorAll('button, a')]
      .filter(isVisible)
      .map((element) => (element.innerText || element.getAttribute('aria-label') || '').trim())
      .filter(Boolean).slice(0, 50);
    return { headings, buttons };
  }

  function addMessage(kind, text) {
    const item = document.createElement('div');
    item.className = `guide-message guide-message-${kind}`;
    if (kind === 'assistant') renderAssistantText(item, text);
    else item.textContent = text;
    messages.append(item);
    messages.scrollTop = messages.scrollHeight;
    return item;
  }

  function appendInlineText(parent, text) {
    const markup = /(\*\*[^*]+\*\*|`[^`]+`)/g;
    let cursor = 0;
    for (const match of text.matchAll(markup)) {
      if (match.index > cursor) parent.append(document.createTextNode(text.slice(cursor, match.index)));
      const token = match[0];
      const element = token.startsWith('**') ? document.createElement('strong') : document.createElement('code');
      element.textContent = token.startsWith('**') ? token.slice(2, -2) : token.slice(1, -1);
      parent.append(element);
      cursor = match.index + token.length;
    }
    if (cursor < text.length) parent.append(document.createTextNode(text.slice(cursor)));
  }

  function renderAssistantText(container, text) {
    let paragraph = [];
    let list = null;
    function flushParagraph() {
      if (!paragraph.length) return;
      const p = document.createElement('p');
      appendInlineText(p, paragraph.join(' '));
      container.append(p);
      paragraph = [];
    }
    function closeList() { list = null; }

    for (const line of String(text).split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed) { flushParagraph(); closeList(); continue; }
      const heading = trimmed.match(/^#{1,3}\s+(.+)$/);
      if (heading) {
        flushParagraph(); closeList();
        const title = document.createElement('strong');
        title.className = 'guide-response-heading';
        appendInlineText(title, heading[1]);
        container.append(title);
        continue;
      }
      const bullet = trimmed.match(/^[-*]\s+(.+)$/);
      const numbered = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (bullet || numbered) {
        flushParagraph();
        const type = bullet ? 'ul' : 'ol';
        if (!list || list.tagName.toLowerCase() !== type) {
          closeList();
          list = document.createElement(type);
          container.append(list);
        }
        const item = document.createElement('li');
        appendInlineText(item, (bullet || numbered)[1]);
        list.append(item);
        continue;
      }
      closeList();
      paragraph.push(trimmed);
    }
    flushParagraph();
  }

  const launcher = document.createElement('button');
  launcher.type = 'button';
  launcher.className = 'guide-launcher';
  launcher.textContent = 'Ask AI about our website';
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-controls', 'site-guide-panel');

  const panel = document.createElement('section');
  panel.className = 'guide-panel';
  panel.id = 'site-guide-panel';
  panel.hidden = true;
  panel.setAttribute('aria-label', 'Ask AI about our website');
  panel.innerHTML = '<div class="guide-header"><div><strong>Ask AI about our website</strong><span>How can I help?</span></div><button type="button" class="guide-close" aria-label="Close chat">×</button></div><div class="guide-messages" role="log" aria-live="polite"></div><form class="guide-form"><label class="guide-sr-only" for="guide-message-input">Ask AI about our website</label><textarea id="guide-message-input" rows="3" maxlength="2000" placeholder="Ask AI about our website…" required></textarea><button type="submit">Send</button></form>';
  document.body.append(launcher, panel);

  const messages = panel.querySelector('.guide-messages');
  const form = panel.querySelector('.guide-form');
  const input = panel.querySelector('textarea');
  const sendButton = form.querySelector('button');
  const closeButton = panel.querySelector('.guide-close');

  addMessage('assistant', 'I can help you navigate InternshipSeekers. Ask me about what you can do on this page.');

  launcher.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    launcher.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) input.focus();
  });
  closeButton.addEventListener('click', () => {
    panel.hidden = true;
    launcher.setAttribute('aria-expanded', 'false');
    launcher.focus();
  });

  fetch(root + 'api/auth/me', { credentials: 'same-origin' })
    .then((response) => response.ok ? response.json() : null)
    .then((account) => { if (account && ['student', 'employer', 'admin'].includes(account.role)) role = account.role; })
    .catch(() => {});

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const userMessage = input.value.trim();
    if (!userMessage || sendButton.disabled) return;
    addMessage('user', userMessage);
    input.value = '';
    input.disabled = true;
    sendButton.disabled = true;
    const thinking = addMessage('thinking', 'Thinking…');
    const userHistory = [...history, { role: 'user', content: userMessage }].slice(-8);
    try {
      const response = await fetch(root + 'api/ai/guide', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userMessage,
          currentPage: window.location.pathname,
          pageTitle: document.title,
          userRole: role,
          pageContext: buildPageContext(),
          history: history.slice(-7)
        })
      });
      const result = await response.json();
      thinking.remove();
      if (!response.ok) throw new Error(result.error || 'The guide could not respond.');
      addMessage('assistant', result.answer || 'I could not form an answer. Please try again.');
      history.push({ role: 'user', content: userMessage }, { role: 'assistant', content: result.answer || '' });
      history.splice(0, Math.max(0, history.length - 8));
    } catch (error) {
      thinking.remove();
      addMessage('assistant', error.message || 'The guide could not respond. Please try again.');
    } finally {
      input.disabled = false;
      sendButton.disabled = false;
      input.focus();
    }
  });
})();

document.addEventListener('DOMContentLoaded', () => {
  const chatContainer = document.getElementById('chat-container');
  const chatListEl    = document.getElementById('chat-list');
  const titleEl       = document.getElementById('current-chat-title');
  const form          = document.getElementById('chat-form');
  const input         = document.getElementById('user-input');
  const newChatBtn    = document.getElementById('new-chat-btn');
  const toggleSidebar = document.getElementById('toggle-sidebar');
  const menuToggle    = document.getElementById('menu-toggle');
  const sidebar       = document.getElementById('sidebar');
  const modelSelect   = document.getElementById('model-select');

  let chats = [];
  let activeChatId = null;
  let abortController = null;
  let isGenerating = false;
  let currentAiMsg = null;

  // ── Theme switch ────────────────────────────────────────────────
  document.querySelectorAll('.theme-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.documentElement.dataset.theme = btn.dataset.theme;
      document.querySelectorAll('.theme-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');

      const hljsLink = document.getElementById('hljs-theme');
      if (btn.dataset.theme === 'light') {
        hljsLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github.min.css';
      } else if (btn.dataset.theme === 'eye') {
        hljsLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/monokai-sublime.min.css';
      } else {
        hljsLink.href = 'https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github-dark-dimmed.min.css';
      }
    });
  });

  // ── Helpers ─────────────────────────────────────────────────────
  function uuid() { return 'chat-' + Math.random().toString(36).slice(2, 11); }

  function scrollIfNearBottom() {
    const threshold = 120;
    if (chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight < threshold) {
      chatContainer.scrollTop = chatContainer.scrollHeight;
    }
  }

  function autoResize() {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 180) + 'px';
  }

  function renderContent(text) {
    return marked.parse(text, { gfm: true, breaks: true });
  }

  // ── Add copy buttons to code blocks ─────────────────────────────
  function addCopyButtons(messageDiv) {
    const codeBlocks = messageDiv.querySelectorAll('pre code');
    codeBlocks.forEach(codeEl => {
      if (codeEl.closest('.code-block-wrapper')) return;

      const pre = codeEl.parentElement;
      const wrapper = document.createElement('div');
      wrapper.className = 'code-block-wrapper';

      pre.parentNode.insertBefore(wrapper, pre);
      wrapper.appendChild(pre);

      const copyBtn = document.createElement('button');
      copyBtn.className = 'copy-code-button';
      copyBtn.textContent = 'Copy';

      copyBtn.addEventListener('click', async () => {
        const codeText = codeEl.textContent;
        try {
          await navigator.clipboard.writeText(codeText);
          copyBtn.textContent = 'Copied!';
          copyBtn.classList.add('copied');
          setTimeout(() => {
            copyBtn.textContent = 'Copy';
            copyBtn.classList.remove('copied');
          }, 2200);
        } catch (err) {
          console.error('Clipboard copy failed', err);
          copyBtn.textContent = 'Failed';
          setTimeout(() => copyBtn.textContent = 'Copy', 2200);
        }
      });

      wrapper.appendChild(copyBtn);
    });
  }

  function appendMessage(role, initialText = '', save = true) {
    const div = document.createElement('div');
    div.className = `message ${role}`;

    const roleSpan = document.createElement('span');
    roleSpan.className = 'role';
    roleSpan.textContent = role === 'user' ? 'You' : 'AI';

    const contentDiv = document.createElement('div');
    contentDiv.className = 'content';

    const streamDiv = document.createElement('span');
    streamDiv.className = 'streaming-content';
    streamDiv.textContent = initialText;

    contentDiv.appendChild(streamDiv);

    let cursor = null;
    if (role === 'ai') {
      cursor = document.createElement('span');
      cursor.className = 'streaming-cursor';
      contentDiv.appendChild(cursor);
    }

    div.append(roleSpan, contentDiv);
    chatContainer.appendChild(div);

    if (save && activeChatId) {
      chats.find(c => c.id === activeChatId)?.messages.push({ role, content: initialText });
    }

    scrollIfNearBottom();
    return { messageDiv: div, streamDiv, cursor };
  }

  function createChat(title = 'New Chat') {
    const id = uuid();
    const chat = { id, title, messages: [], model: modelSelect.value || 'codellama:7b' };
    chats.push(chat);
    renderChatList();
    switchToChat(id);
  }

  function switchToChat(id) {
    activeChatId = id;
    const chat = chats.find(c => c.id === id);
    if (!chat) return;

    titleEl.textContent = chat.title;
    modelSelect.value = chat.model;

    document.querySelectorAll('.chat-item').forEach(el => el.classList.toggle('active', el.dataset.id === id));

    chatContainer.innerHTML = '';
    chat.messages.forEach(m => appendMessage(m.role, m.content, false));
    scrollIfNearBottom();
  }

  function renderChatList() {
    chatListEl.innerHTML = '';
    chats.forEach(chat => {
      const item = document.createElement('div');
      item.className = 'chat-item';
      item.dataset.id = chat.id;
      item.innerHTML = `
        <span>${chat.title}</span>
        <div class="actions">
          <button class="action-btn rename">✏</button>
          <button class="action-btn duplicate">⎘</button>
          <button class="action-btn delete">🗑</button>
        </div>
      `;

      item.querySelector('.rename').addEventListener('click', e => {
        e.stopPropagation();
        const name = prompt('New name:', chat.title);
        if (name?.trim()) {
          chat.title = name.trim();
          renderChatList();
          if (activeChatId === chat.id) titleEl.textContent = chat.title;
        }
      });

      item.querySelector('.duplicate').addEventListener('click', e => {
        e.stopPropagation();
        const copy = { ...chat, id: uuid(), title: chat.title + ' (copy)' };
        chats.push(copy);
        renderChatList();
        switchToChat(copy.id);
      });

      item.querySelector('.delete').addEventListener('click', e => {
        e.stopPropagation();
        if (confirm('Delete this chat?')) {
          chats = chats.filter(c => c.id !== chat.id);
          if (activeChatId === chat.id) {
            if (chats.length) switchToChat(chats[0].id);
            else createChat();
          }
          renderChatList();
        }
      });

      item.addEventListener('click', () => switchToChat(chat.id));
      if (chat.id === activeChatId) item.classList.add('active');
      chatListEl.appendChild(item);
    });
  }

  async function loadModels() {
    try {
      const res = await fetch('/api/models');
      if (!res.ok) throw new Error();
      const models = await res.json();
      modelSelect.innerHTML = models.map(m => `<option value="${m}">${m}</option>`).join('');
      modelSelect.value = 'codellama:7b';
    } catch {
      modelSelect.innerHTML = '<option>codellama:7b (offline)</option>';
    }
  }

  // ── Submit handler ──────────────────────────────────────────────
  form.addEventListener('submit', async e => {
    e.preventDefault();

    const text = input.value.trim();
    if (!text || !activeChatId) return;

    if (isGenerating && abortController) {
      abortController.abort();
      if (currentAiMsg?.streamDiv) currentAiMsg.streamDiv.textContent += ' [stopped]';
      isGenerating = false;
      return;
    }

    appendMessage('user', text);

    input.value = '';
    autoResize();

    isGenerating = true;

    currentAiMsg = appendMessage('ai', '');
    const { streamDiv, cursor } = currentAiMsg;

    const stopBtn = document.createElement('button');
    stopBtn.textContent = 'Stop';
    stopBtn.className = 'stop-btn';
    stopBtn.onclick = () => abortController?.abort();
    currentAiMsg.messageDiv.appendChild(stopBtn);

    abortController = new AbortController();

    let fullText = '';

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          model: chats.find(c => c.id === activeChatId)?.model || 'codellama:7b'
        }),
        signal: abortController.signal
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (!line.trim()) continue;
          if (line.startsWith('data: ')) {
            const data = line.slice(6).trim();
            if (data === '[DONE]') continue;

            try {
              const parsed = JSON.parse(data);
              if (parsed.content) {
                fullText += parsed.content;
                streamDiv.textContent = fullText;
                scrollIfNearBottom();
              }
            } catch {}
          }
        }
      }

      // ── Final render after stream ends ─────────────────────────────
      streamDiv.innerHTML = renderContent(fullText);

      // Highlight code
      hljs.highlightAll();

      // Add copy buttons
      addCopyButtons(currentAiMsg.messageDiv);

      // Remove cursor
      if (cursor) cursor.remove();

      // Optional folding
      if (fullText.length > 900 || /```/.test(fullText)) {
        const foldDiv = document.createElement('div');
        foldDiv.className = 'foldable collapsed';
        const header = document.createElement('div');
        header.className = 'fold-header';
        header.textContent = fullText.includes('```') ? 'Code / Output – click to expand' : 'Long response – click to expand';
        const body = document.createElement('div');
        body.className = 'fold-body';
        body.innerHTML = streamDiv.innerHTML;
        foldDiv.append(header, body);
        streamDiv.replaceWith(foldDiv);
        header.onclick = () => foldDiv.classList.toggle('collapsed');
      }

      // Save final text
      const chat = chats.find(c => c.id === activeChatId);
      if (chat) {
        const last = chat.messages[chat.messages.length - 1];
        if (last?.role === 'ai') last.content = fullText;
      }

    } catch (err) {
      if (err.name === 'AbortError') {
        streamDiv.textContent += ' [stopped]';
      } else {
        streamDiv.textContent = `Error: ${err.message}`;
      }
      if (cursor) cursor.remove();
    } finally {
      isGenerating = false;
      abortController = null;
      stopBtn.remove();
      currentAiMsg = null;
      scrollIfNearBottom();
    }
  });

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    }
  });

  input.addEventListener('input', autoResize);

  // ── Init ────────────────────────────────────────────────────────
  if (chats.length === 0) {
    createChat('Welcome');
    appendMessage('ai', 'Hey My Lord! Ready to code something cool in Frankfurt today? 😄');
  }

  loadModels();
});
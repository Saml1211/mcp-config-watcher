// Connect to Socket.IO server
const socket = io();
let isRunning = false;

// DOM elements
const statusIndicator = document.getElementById('status-indicator');
const statusText = document.getElementById('status-text');
const settingsPath = document.getElementById('settings-path');
const markdownPath = document.getElementById('markdown-path');
const lastUpdate = document.getElementById('last-update');
const startButton = document.getElementById('start-button');
const configForm = document.getElementById('config-form');
const stopButton = document.getElementById('stop-button');
const updateButton = document.getElementById('update-button');
const connectionStatus = document.getElementById('connection-status');
const logsContainer = document.getElementById('logs');
const clearLogsButton = document.getElementById('clear-logs');

// Connection status
socket.on('connect', () => {
  connectionStatus.textContent = 'Connected';
  connectionStatus.style.color = 'var(--success-color)';
});

socket.on('disconnect', () => {
  connectionStatus.textContent = 'Disconnected';
  connectionStatus.style.color = 'var(--danger-color)';
});

// Initial data
socket.on('init', (data) => {
  updateStatus(data.status);

  // Add logs
  logsContainer.innerHTML = '';
  data.logs.forEach(log => addLogEntry(log));
  scrollLogsToBottom();
});

// Status updates
socket.on('status', (status) => {
  updateStatus(status);
});

// Log events
socket.on('log', (log) => {
  addLogEntry(log);
  scrollLogsToBottom();
});

socket.on('logs-cleared', () => {
  logsContainer.innerHTML = '';
});

// Update event
socket.on('updated', (data) => {
  lastUpdate.textContent = new Date(data.timestamp).toLocaleString();
});

// Config update event
socket.on('config-updated', (data) => {
  settingsPath.textContent = data.settingsPath;
  markdownPath.textContent = data.markdownPath;
  document.getElementById('config-feedback').style.display = 'none';
});

// Error event
socket.on('error', (error) => {
  showError(error.message);
});

// Button actions
startButton.addEventListener('click', () => {
  socket.emit('start');
});

stopButton.addEventListener('click', () => {
  socket.emit('stop');
});

updateButton.addEventListener('click', () => {
  socket.emit('update');
});

clearLogsButton.addEventListener('click', () => {
  fetch('/api/clear-logs', { method: 'POST' })
    .then(response => response.json())
    .then(data => {
      if (data.success) {
        logsContainer.innerHTML = '';
      }
    });
});

// Config form handling
configForm.addEventListener('submit', (e) => {
  e.preventDefault();

  // Validate form inputs
  const settingsPathInput = document.getElementById('settings-path-input');
  const markdownPathInput = document.getElementById('markdown-path-input');

  if (!settingsPathInput.value.endsWith('.json')) {
    showFeedback('Settings path must be a JSON file', false);
    return;
  }

  if (!markdownPathInput.value.endsWith('.md')) {
    showFeedback('Markdown path must be a Markdown file', false);
    return;
  }

  const config = {
    settingsPath: document.getElementById('settings-path-input').value,
    markdownPath: document.getElementById('markdown-path-input').value
  };

  fetch('/api/config/update', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(config)
  })
  .then(response => response.json())
  .then(data => {
    showFeedback(data.message, data.success);

    if (data.success) {
      // Update displayed paths
      settingsPath.textContent = config.settingsPath;
      markdownPath.textContent = config.markdownPath;
    }
  });

  function showFeedback(message, isSuccess) {
    const feedback = document.getElementById('config-feedback');
    feedback.textContent = message;
    feedback.className = 'feedback ' + (isSuccess ? 'success' : 'error');
    feedback.style.display = 'block';

    // Hide feedback after 5 seconds
    setTimeout(() => {
      feedback.style.display = 'none';
    }, 5000);
  }
});

// Fetch initial status
fetch('/api/status')
  .then(response => response.json())
  .then(data => {
    updateStatus(data.status);
    settingsPath.textContent = data.config.settingsPath;

    // Set form input values
    document.getElementById('settings-path-input').value = data.config.settingsPath;

    markdownPath.textContent = data.config.markdownPath;
    document.getElementById('markdown-path-input').value = data.config.markdownPath;

    // Add logs
    logsContainer.innerHTML = '';
    data.logs.forEach(log => addLogEntry(log));
    scrollLogsToBottom();
  })
  .catch(error => {
    showError('Failed to fetch status: ' + error.message);
  });

// Theme management
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
}

function initializeTheme() {
  const savedTheme = localStorage.getItem('theme') ||
    (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  applyTheme(savedTheme);
}

// Helper functions
function updateStatus(status) {
  isRunning = status.running;

  if (isRunning) {
    statusIndicator.className = 'status-indicator running';
    statusText.textContent = 'Running';
    startButton.disabled = true;
    stopButton.disabled = false;
  } else {
    statusIndicator.className = 'status-indicator stopped';
    statusText.textContent = 'Stopped';
    startButton.disabled = false;
    stopButton.disabled = true;
  }

  if (status.lastUpdate) {
    lastUpdate.textContent = new Date(status.lastUpdate).toLocaleString();
  }
}

function addLogEntry(log) {
  const entry = document.createElement('div');
  entry.className = 'log-entry';

  const timestamp = document.createElement('span');
  timestamp.className = 'timestamp';
  timestamp.textContent = new Date(log.timestamp).toLocaleTimeString();

  const type = document.createElement('span');
  type.className = 'type ' + log.type;
  type.textContent = log.type.toUpperCase();

  const message = document.createElement('span');
  message.className = 'message';
  message.textContent = log.message;

  entry.appendChild(timestamp);
  entry.appendChild(type);
  entry.appendChild(document.createTextNode(' '));
  entry.appendChild(message);

  logsContainer.appendChild(entry);
}

function scrollLogsToBottom() {
  logsContainer.scrollTop = logsContainer.scrollHeight;
}

function showError(message) {
  console.error(message);
  // You could implement a more user-friendly error notification here
}

// Theme toggle
const themeToggle = document.getElementById('theme-toggle');
themeToggle.addEventListener('click', () => {
  const currentTheme = document.documentElement.getAttribute('data-theme');
  const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
  applyTheme(newTheme);
});

// Initialize theme
initializeTheme();

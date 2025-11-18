import express from 'express';
import http from 'http';
import { Server as SocketIOServer } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs-extra';
import { loadConfig } from '../../config/loader.js';
import MCPWatcherService from '../../core/service.js';

// Setup paths for ESM modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Create Express app
const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server);

let service = null;
let config = null;
const logs = [];

/**
 * Initialize the web server
 * @returns {Promise<void>}
 */
async function init() {
  try {
    // Load configuration
    config = await loadConfig();
    
    // Create service
    service = new MCPWatcherService(config);
    
    // Setup middleware
    app.use(express.json());
    app.use(express.static(path.join(__dirname, 'public')));
    
    // Setup routes
    setupRoutes();
    
    // Setup Socket.IO
    setupSocketIO();
    
    // Setup event handlers
    setupEventHandlers();
    
    // Start service if auto-start is enabled
    if (config.service.autoStart) {
      await service.start();
    }
    
    // Start server
    const port = config.service.port || 8080;
    server.listen(port, () => {
      console.log(`Web server started at http://localhost:${port}`);
    });
  } catch (error) {
    console.error('Failed to initialize web server:', error);
    process.exit(1);
  }
}

/**
 * Setup Express routes
 */
function setupRoutes() {
  // Root route - serves the dashboard (static HTML file)
  app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  // API routes
  app.get('/api/status', (req, res) => {
    const status = service.getStatus();
    res.json({
      status,
      config: {
        settingsPath: config.paths.settings,
        markdownPath: config.paths.markdown,
        autoStart: config.service.autoStart
      },
      logs: logs.slice(-50) // Last 50 logs
    });
  });
  
  app.post('/api/start', async (req, res) => {
    try {
      if (service.watcher.running) {
        return res.json({ success: false, message: 'Service is already running' });
      }
      
      await service.start();
      res.json({ success: true, message: 'Service started successfully' });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });
  
  app.post('/api/stop', async (req, res) => {
    try {
      if (!service.watcher.running) {
        return res.json({ success: false, message: 'Service is not running' });
      }
      
      await service.stop();
      res.json({ success: true, message: 'Service stopped successfully' });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });
  
  app.post('/api/update', async (req, res) => {
    try {
      await service.forceUpdate();
      res.json({ success: true, message: 'Update triggered successfully' });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });
  
  app.post('/api/clear-logs', (req, res) => {
    logs.length = 0;
    res.json({ success: true, message: 'Logs cleared' });
    io.emit('logs-cleared');
  });
  
  // Configuration update endpoint
  app.post('/api/config/update', async (req, res) => {
    try {
      // Validate request body
      if (!req.body || typeof req.body !== 'object') {
        return res.status(400).json({ success: false, message: 'Request body must be an object' });
      }

      const { settingsPath, markdownPath } = req.body;

      // Validate at least one path is provided
      if (!settingsPath && !markdownPath) {
        return res.status(400).json({ success: false, message: 'At least one path must be provided' });
      }

      // updateConfig will perform additional validation
      await service.updateConfig({ settingsPath, markdownPath });
      res.json({ success: true, message: 'Configuration updated successfully' });
    } catch (error) {
      res.status(400).json({ success: false, message: error.message });
    }
  });
}

/**
 * Setup Socket.IO for real-time updates
 */
function setupSocketIO() {
  io.on('connection', (socket) => {
    console.log('Client connected');
    
    // Send initial logs and status
    socket.emit('init', {
      logs: logs.slice(-50),
      status: service.getStatus()
    });
    
    socket.on('disconnect', () => {
      console.log('Client disconnected');
    });
    
    // Handle commands from client
    socket.on('start', async () => {
      try {
        await service.start();
        socket.emit('status', service.getStatus());
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });
    
    socket.on('stop', async () => {
      try {
        await service.stop();
        socket.emit('status', service.getStatus());
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });
    
    socket.on('update', async () => {
      try {
        await service.forceUpdate();
      } catch (error) {
        socket.emit('error', { message: error.message });
      }
    });
  });
}

/**
 * Setup event handlers for the service
 */
function setupEventHandlers() {
  // Log event handler
  const logEvent = (type, message) => {
    const logEntry = {
      type,
      message,
      timestamp: new Date()
    };
    
    logs.push(logEntry);
    
    // Keep logs limited to last 500 entries
    if (logs.length > 500) {
      logs.shift();
    }
    
    // Emit log to connected clients
    io.emit('log', logEntry);
  };
  
  // Set up service event handlers
  service.on('info', (message) => logEvent('info', message));
  service.on('error', (message) => logEvent('error', message));
  service.on('warning', (message) => logEvent('warning', message));
  service.on('started', (message) => {
    logEvent('success', message);
    io.emit('status', service.getStatus());
  });
  service.on('config-updated', (data) => {
    logEvent('info', `Configuration updated: Settings=${data.settingsPath}, Markdown=${data.markdownPath}`);
    io.emit('config-updated', data);
  });
  service.on('stopped', (message) => {
    logEvent('info', message);
    io.emit('status', service.getStatus());
  });
  service.on('updated', (data) => {
    logEvent('success', `Generated markdown documentation at ${data.markdownPath}`);
    io.emit('updated', data);
  });
}

// If this is the main script being run, initialize the server
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log('Starting MCP Config Watcher Web Interface...');
  init();
}

export default { init };

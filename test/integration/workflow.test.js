import { MCPWatcherService } from '../../src/core/service.js';
import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';
import { jest } from '@jest/globals';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Integration: Main Workflow', () => {
  let testDir;
  let settingsPath;
  let markdownPath;
  let service;

  beforeAll(async () => {
    // Create temporary test directory
    testDir = path.join(__dirname, '../temp-integration-test');
    await fs.ensureDir(testDir);

    settingsPath = path.join(testDir, 'test-settings.json');
    markdownPath = path.join(testDir, 'test-output.md');
  });

  afterAll(async () => {
    // Clean up test directory
    if (service) {
      await service.stop();
    }
    await fs.remove(testDir);
  });

  it('should process settings file and generate markdown documentation', async () => {
    // Create test MCP settings file
    const testSettings = {
      mcpServers: {
        'test-server': {
          command: 'node',
          args: ['test.js'],
          autoApprove: ['test_tool_1', 'test_tool_2'],
          env: {},
          disabled: false
        }
      }
    };

    await fs.writeFile(settingsPath, JSON.stringify(testSettings, null, 2));

    // Create service with test configuration
    const config = {
      paths: {
        settings: settingsPath,
        markdown: markdownPath
      },
      watcher: {
        pollInterval: 100,
        awaitWriteFinish: {
          stabilityThreshold: 500,
          pollInterval: 100
        }
      },
      service: {
        autoStart: false,
        port: 8081,
        logLevel: 'error'
      },
      discovery: {
        enabled: false  // Disable discovery for integration test
      },
      ai: {
        enabled: false
      }
    };

    service = new MCPWatcherService(config);

    // Listen for updated event
    const updatePromise = new Promise((resolve) => {
      service.once('updated', (data) => {
        resolve(data);
      });
    });

    // Start service and force update
    await service.start();
    await service.forceUpdate();

    // Wait for update to complete
    const updateData = await updatePromise;

    // Verify markdown file was created
    const markdownExists = await fs.pathExists(markdownPath);
    expect(markdownExists).toBe(true);

    // Verify markdown content
    const markdownContent = await fs.readFile(markdownPath, 'utf8');
    expect(markdownContent).toContain('# MCP Servers and Tools');
    expect(markdownContent).toContain('test-server');
    expect(markdownContent).toContain('test_tool_1');
    expect(markdownContent).toContain('test_tool_2');

    // Verify update data
    expect(updateData.settingsPath).toBe(settingsPath);
    expect(updateData.markdownPath).toBe(markdownPath);
    expect(updateData.timestamp).toBeInstanceOf(Date);

    // Stop service
    await service.stop();
  }, 10000); // 10 second timeout for integration test
});

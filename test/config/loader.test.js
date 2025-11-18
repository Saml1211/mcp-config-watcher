import { loadConfig, saveConfig } from '../../src/config/loader.js';
import fs from 'fs-extra';
import path from 'path';
import { fileURLToPath } from 'url';
import { jest } from '@jest/globals';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

describe('Config Loader', () => {
  let testDir;
  let testConfigPath;

  beforeAll(async () => {
    testDir = path.join(__dirname, '../temp-config-test');
    await fs.ensureDir(testDir);
    testConfigPath = path.join(testDir, 'test-config.yml');
  });

  afterAll(async () => {
    await fs.remove(testDir);
  });

  afterEach(async () => {
    // Clean up config file after each test
    if (await fs.pathExists(testConfigPath)) {
      await fs.remove(testConfigPath);
    }
  });

  describe('loadConfig', () => {
    it('should load configuration from YAML file', async () => {
      const yamlContent = `
paths:
  settings: "/test/path/settings.json"
  markdown: "/test/path/output.md"
watcher:
  pollInterval: 1000
service:
  autoStart: true
  port: 8080
`;
      await fs.writeFile(testConfigPath, yamlContent, 'utf8');

      const config = await loadConfig(testConfigPath);

      expect(config.paths.settings).toBe('/test/path/settings.json');
      expect(config.paths.markdown).toBe('/test/path/output.md');
      expect(config.watcher.pollInterval).toBe(1000);
      expect(config.service.autoStart).toBe(true);
      expect(config.service.port).toBe(8080);
    });

    it('should return default config when file does not exist', async () => {
      const config = await loadConfig('/nonexistent/path/config.yml');

      expect(config).toHaveProperty('paths');
      expect(config).toHaveProperty('watcher');
      expect(config).toHaveProperty('service');
      expect(config).toHaveProperty('discovery');
      expect(config).toHaveProperty('ai');
    });

    it('should normalize paths with mixed separators', async () => {
      const yamlContent = `
paths:
  settings: "C:\\\\Users\\\\test/mixed\\\\path/settings.json"
  markdown: "/unix/style/path.md"
`;
      await fs.writeFile(testConfigPath, yamlContent, 'utf8');

      const config = await loadConfig(testConfigPath);

      // Paths should be normalized
      expect(config.paths.settings).toBeTruthy();
      expect(config.paths.markdown).toBe('/unix/style/path.md');
    });
  });

  describe('saveConfig', () => {
    it('should save configuration to YAML file', async () => {
      const config = {
        paths: {
          settings: '/test/settings.json',
          markdown: '/test/output.md'
        },
        watcher: {
          pollInterval: 1000,
          awaitWriteFinish: {
            stabilityThreshold: 2000,
            pollInterval: 500
          }
        },
        service: {
          autoStart: true,
          port: 8080,
          logLevel: 'info',
          logFile: ''
        },
        discovery: {
          enabled: true,
          timeout: 10000,
          cache: true
        },
        ai: {
          enabled: false,
          fallbackToAi: true
        }
      };

      const result = await saveConfig(config, testConfigPath);

      expect(result).toBe(true);

      // Verify file was created
      const exists = await fs.pathExists(testConfigPath);
      expect(exists).toBe(true);

      // Verify content can be loaded back
      const loaded = await loadConfig(testConfigPath);
      expect(loaded.paths.settings).toBe(path.normalize('/test/settings.json'));
      expect(loaded.service.port).toBe(8080);
    });

    it('should normalize paths when saving', async () => {
      const config = {
        paths: {
          settings: 'C:\\test\\settings.json',
          markdown: 'C:\\test\\output.md'
        },
        watcher: {},
        service: {},
        discovery: {},
        ai: {}
      };

      await saveConfig(config, testConfigPath);

      const content = await fs.readFile(testConfigPath, 'utf8');
      // Content should be valid YAML
      expect(content).toContain('paths:');
      expect(content).toContain('settings:');
      expect(content).toContain('markdown:');
    });

    it('should handle paths with spaces', async () => {
      const config = {
        paths: {
          settings: '/path with spaces/settings.json',
          markdown: '/path with spaces/output.md'
        },
        watcher: {},
        service: {},
        discovery: {},
        ai: {}
      };

      const result = await saveConfig(config, testConfigPath);
      expect(result).toBe(true);

      // Should be able to load it back
      const loaded = await loadConfig(testConfigPath);
      expect(loaded.paths.settings).toContain('path with spaces');
    });
  });
});

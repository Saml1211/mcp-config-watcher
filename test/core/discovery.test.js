import { MCPToolDiscovery } from '../../src/core/mcp-tool-discovery.js';
import { jest } from '@jest/globals';

describe('MCPToolDiscovery', () => {
  let discovery;
  const testConfig = {
    discovery: {
      enabled: true,
      timeout: 5000,
      cache: true
    }
  };

  beforeEach(() => {
    discovery = new MCPToolDiscovery(testConfig);
  });

  describe('extractFromJsonRpc', () => {
    it('should extract tools from JSON-RPC 2.0 response', () => {
      const output = JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          tools: [
            { name: 'tool1', description: 'First tool' },
            { name: 'tool2', description: 'Second tool' }
          ]
        }
      });

      const tools = discovery.extractFromJsonRpc(output);
      expect(tools).toEqual(['tool1', 'tool2']);
    });

    it('should return empty array for invalid JSON-RPC response', () => {
      const output = 'invalid json';
      const tools = discovery.extractFromJsonRpc(output);
      expect(tools).toEqual([]);
    });

    it('should return empty array when no tools in response', () => {
      const output = JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        result: {
          tools: []
        }
      });

      const tools = discovery.extractFromJsonRpc(output);
      expect(tools).toEqual([]);
    });
  });

  describe('extractFromOpenAI', () => {
    it('should extract tools from OpenAI functions format', () => {
      const output = JSON.stringify({
        functions: [
          { name: 'function1' },
          { name: 'function2' }
        ]
      });

      const tools = discovery.extractFromOpenAI(output);
      expect(tools).toEqual(['function1', 'function2']);
    });

    it('should extract tools from tools array format', () => {
      const output = JSON.stringify({
        tools: [
          { name: 'tool1' },
          { name: 'tool2' }
        ]
      });

      const tools = discovery.extractFromOpenAI(output);
      expect(tools).toEqual(['tool1', 'tool2']);
    });

    it('should return empty array for invalid format', () => {
      const output = 'not json';
      const tools = discovery.extractFromOpenAI(output);
      expect(tools).toEqual([]);
    });
  });

  describe('extractFromLineByLine', () => {
    it('should extract tools from name fields in JSON lines', () => {
      const output = `{"name": "tool1"}
{"name": "tool2"}`;

      const tools = discovery.extractFromLineByLine(output);
      expect(tools).toContain('tool1');
      expect(tools).toContain('tool2');
    });

    it('should extract tools from pattern matching', () => {
      const output = 'Available tools: get_user_info, update_profile_data';
      const tools = discovery.extractFromLineByLine(output);

      // Should find underscore-separated identifiers
      expect(tools.some(t => t.includes('_'))).toBe(true);
    });

    it('should return empty array for empty output', () => {
      const output = '';
      const tools = discovery.extractFromLineByLine(output);
      expect(tools).toEqual([]);
    });
  });

  describe('extractToolsFromOutput', () => {
    it('should try extraction methods in order and return first match', () => {
      const jsonRpcOutput = JSON.stringify({
        jsonrpc: '2.0',
        result: {
          tools: [{ name: 'rpc_tool' }]
        }
      });

      const tools = discovery.extractToolsFromOutput(jsonRpcOutput);
      expect(tools).toEqual(['rpc_tool']);
    });

    it('should return empty array for empty output', () => {
      const tools = discovery.extractToolsFromOutput('');
      expect(tools).toEqual([]);
    });

    it('should return unique tools', () => {
      const output = JSON.stringify({
        tools: [
          { name: 'tool1' },
          { name: 'tool1' },  // duplicate
          { name: 'tool2' }
        ]
      });

      const tools = discovery.extractToolsFromOutput(output);
      expect(tools).toEqual(['tool1', 'tool2']);
    });
  });

  describe('clearCache', () => {
    it('should clear the cached tools', () => {
      // Add some fake cache data
      discovery.cachedTools.set('test-server', ['tool1', 'tool2']);

      expect(discovery.cachedTools.size).toBe(1);

      discovery.clearCache();

      expect(discovery.cachedTools.size).toBe(0);
    });
  });
});

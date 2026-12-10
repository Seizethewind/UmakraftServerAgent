import {runWebSearch} from './searchProviders.ts';
import type {
  ToolRegistry,
  WebResearchInput,
  WebSearchInput,
} from './types.ts';
import {runWebResearch} from './webResearch.ts';

export function registerDefaultWebTools(registry: ToolRegistry): void {
  const existing = new Set(registry.list().map((t) => t.name));

  if (!existing.has('web.search')) {
    registry.register({
      name: 'web.search',
      description:
        'Search the live web using DuckDuckGo with automatic Wikipedia fallback (no API key required).',
      accessLevel: 'read',
      source: 'local',
      inputSchema: {
        type: 'object',
        properties: {
          query: {type: 'string', description: 'Search query string.'},
          maxResults: {type: 'number', description: 'Maximum search results (default 5).'},
        },
        required: ['query'],
      },
      execute: (input) => runWebSearch(input as WebSearchInput),
    });
  }

  if (!existing.has('web.research')) {
    registry.register({
      name: 'web.research',
      description:
        'Search top public pages, strip HTML safely, and extract ranked research findings with citations.',
      accessLevel: 'read',
      source: 'local',
      inputSchema: {
        type: 'object',
        properties: {
          query: {type: 'string', description: 'Research topic or question.'},
          maxPages: {type: 'number', description: 'Maximum pages to inspect.'},
        },
        required: ['query'],
      },
      execute: (input) => runWebResearch(input as WebResearchInput),
    });
  }
}

import { RouteInfo } from './collect-routes.js';
import { DocsGeneratorOptions, RouteMeta } from './types.js';
import { getStyles, getScripts, getLogo } from './assets-inline.js';
import { generateSnippets } from './generate-snippets.js';

/**
 * Generate beautiful HTML documentation from route information
 * @param routes - Array of route information
 * @param options - Generation options
 * @returns HTML string
 */
export function generateDocsHtml(routes: RouteInfo[], options: DocsGeneratorOptions = {}): string {
  const { transformer, defaultBaseURL } = options;
  const title = escapeHtml(options.title ?? 'API Documentation');
  const groupedRoutes = groupRoutesByPrefix(routes);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
  <script src="https://code.iconify.design/3/3.1.0/iconify.min.js"></script>
  <style>${getStyles()}</style>
</head>
<body>
  <button class="config-button" id="configButton" onclick="openConfigModal()">
    <span class="iconify" data-icon="mdi:cog" style="width: 16px; height: 16px;"></span>
    <span>Settings</span>
  </button>

  <button class="scroll-top-btn" id="scrollTopBtn" onclick="window.scrollTo({top:0,behavior:'smooth'})" aria-label="Scroll to top">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg>
  </button>

  <div class="config-modal" id="configModal">
    <div class="config-modal-content">
      <div class="config-modal-header">
        <div class="config-modal-title">Settings</div>
        <div class="config-modal-description">
          Set the base URL for your tRPC API endpoint. This is required to test endpoints in the playground.
          Include the full mount path (for example, add <code>/trpc</code> if your server is mounted at <code>/trpc</code>; otherwise use whatever path your server is configured to use).
        </div>
      </div>
      <div class="config-form-group">
        <label class="config-label" for="baseUrlInput">Base URL</label>
        <input 
          type="text" 
          id="baseUrlInput" 
          class="config-input" 
          placeholder="e.g., http://localhost:3000/trpc"
        />
        <div class="config-input-hint">
          Enter the full URL including protocol (http:// or https://). 
          Note: the host must match exactly (e.g. <code>localhost</code> vs <code>127.0.0.1</code>) mixing them can cause CORS/origin errors (Failed to fetch).
        </div>
      </div>
      <div class="config-form-group">
        <label class="config-label">Global headers</label>
        <div id="trpc-global-headers"></div>
        <button type="button" class="btn-add" onclick="addGlobalHeader()">
          <span class="iconify" data-icon="mdi:plus" style="width: 14px; height: 14px;"></span>
          Add Header
        </button>
        <div class="config-input-hint">
          Sent with every request, e.g. <code>Authorization</code>. A header set on an endpoint overrides
          the global one. Saved in this browser.
        </div>
      </div>
      <div class="config-modal-actions">
        <button class="btn-secondary" onclick="closeConfigModal()">Cancel</button>
        <button class="btn-primary" onclick="saveSettings()">
          <span class="iconify" data-icon="mdi:content-save" style="width: 14px; height: 14px;"></span>
          Save
        </button>
      </div>
    </div>
  </div>

  <div class="mobile-topbar">
    <button class="mobile-topbar-toggle" id="mobileMenuToggle" aria-label="Toggle navigation">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <line x1="3" y1="12" x2="21" y2="12"></line>
        <line x1="3" y1="6" x2="21" y2="6"></line>
        <line x1="3" y1="18" x2="21" y2="18"></line>
      </svg>
    </button>
    <span class="mobile-topbar-title">${title}</span>
    <button class="mobile-topbar-config" id="mobileConfigButton" onclick="openConfigModal()" aria-label="Settings">
      <span class="iconify" data-icon="mdi:cog" style="width: 18px; height: 18px;"></span>
    </button>
  </div>
  <div class="sidebar-overlay" id="sidebarOverlay"></div>
  <div class="container">
    <nav class="sidebar" id="sidebar">
      <div class="sidebar-header">
        <img src="${getLogo()}" alt="Logo" class="sidebar-logo" />
        <span class="sidebar-brand">${title}</span>
      </div>
      <div class="sidebar-nav">
        <div class="sidebar-title">Navigation</div>
        ${Object.entries(groupedRoutes)
          .map(
            ([group, groupRoutes]) => `
          <div class="sidebar-group">
            <div class="sidebar-group-title">${formatGroupName(group)}</div>
            ${groupRoutes
              .map(
                route => `
              <a href="#${route.path.replace(/\./g, '-')}" class="sidebar-link">
                <span class="link-type-dot dot-${route.type}"></span>
                ${escapeHtml(String(route.meta?.name ?? route.path.split('.').pop()))}
              </a>
            `
              )
              .join('')}
          </div>
        `
          )
          .join('')}
      </div>
      <div class="sidebar-footer">
        <a href="https://github.com/liorcodev/trpc-docs-generator" target="_blank" rel="noopener noreferrer" class="sidebar-footer-link" title="View on GitHub">
          <span class="iconify" data-icon="mdi:github" style="width: 20px; height: 20px;"></span>
          <span>View on GitHub</span>
        </a>
      </div>
    </nav>

    <main class="main-content">
      <header>
        <div class="header-top">
          <h1>${title}</h1>
          <p class="header-subtitle">
            <span class="header-pill">tRPC</span>
            API Documentation
          </p>
        </div>
        <div class="stats">
          <div class="stat">
            <div class="stat-value">${routes.length}</div>
            <div class="stat-label">Total Endpoints</div>
          </div>
          <div class="stat">
            <div class="stat-value">${routes.filter(r => !(r.meta?.docs as RouteMeta['docs'])?.auth).length}</div>
            <div class="stat-label">Public Endpoints</div>
            <div class="stat-breakdown">
              <span>${routes.filter(r => !(r.meta?.docs as RouteMeta['docs'])?.auth && r.type === 'query').length} Queries</span>
              <span>•</span>
              <span>${routes.filter(r => !(r.meta?.docs as RouteMeta['docs'])?.auth && r.type === 'mutation').length} Mutations</span>
            </div>
          </div>
          <div class="stat">
            <div class="stat-value">${routes.filter(r => (r.meta?.docs as RouteMeta['docs'])?.auth).length}</div>
            <div class="stat-label">Protected Endpoints</div>
            <div class="stat-breakdown">
              <span>${routes.filter(r => (r.meta?.docs as RouteMeta['docs'])?.auth && r.type === 'query').length} Queries</span>
              <span>•</span>
              <span>${routes.filter(r => (r.meta?.docs as RouteMeta['docs'])?.auth && r.type === 'mutation').length} Mutations</span>
            </div>
          </div>
        </div>
      </header>

      <div class="search-filter-bar">
        <div class="search-box">
          <span class="iconify search-icon" data-icon="mdi:magnify"></span>
          <input 
            type="search" 
            id="searchInput" 
            class="search-input" 
            placeholder="Search endpoints, descriptions..."
          />
        </div>
        
        <div class="filter-group">
          <select id="typeFilter" class="filter-select">
            <option value="all">All Types</option>
            <option value="query">Queries</option>
            <option value="mutation">Mutations</option>
          </select>
          
          <select id="authFilter" class="filter-select">
            <option value="all">All Endpoints</option>
            <option value="public">Public</option>
            <option value="protected">Protected</option>
          </select>
          
          <select id="tagFilter" class="filter-select">
            <option value="all">All Tags</option>
            ${Array.from(
              new Set(routes.flatMap(r => (r.meta?.docs as RouteMeta['docs'])?.tags || []))
            )
              .sort()
              .map(tag => `<option value="${escapeHtml(tag)}">${escapeHtml(tag)}</option>`)
              .join('')}
          </select>
        </div>
        
        <div class="filter-controls">
          <div class="results-count" id="resultsCount">
            Showing ${routes.length} of ${routes.length} endpoints
          </div>
          <button class="clear-filters-btn" id="clearFiltersBtn" onclick="clearFilters()">
            <span class="iconify" data-icon="mdi:filter-remove" style="width: 14px; height: 14px;"></span>
            Clear Filters
          </button>
        </div>
      </div>

      <div class="main-body">
        ${Object.entries(groupedRoutes)
          .map(
            ([group, groupRoutes]) => `
          <section class="route-group" id="group-${group}">
            <h2 class="route-group-header">${formatGroupName(group)}</h2>
            ${groupRoutes.map(route => generateRouteCard(route, transformer)).join('')}
          </section>
        `
          )
          .join('')}
      </div>
    </main>
  </div>

  <script>
    // tRPC transformer configuration
    window.TRPC_TRANSFORMER = ${transformer ? `'${transformer}'` : 'undefined'};
    // Fallback base URL when the user hasn't configured/saved one yet
    window.TRPC_DEFAULT_BASE_URL = ${defaultBaseURL ? JSON.stringify(defaultBaseURL) : 'undefined'};

    ${getScripts()}
  </script>
</body>
</html>`;
}

/**
 * Group routes by their path prefix for organized display
 * @param routes - Array of route information
 * @returns Object mapping group names to arrays of routes
 */
function groupRoutesByPrefix(routes: RouteInfo[]): Record<string, RouteInfo[]> {
  const grouped: Record<string, RouteInfo[]> = {};

  for (const route of routes) {
    const parts = route.path.split('.');
    const prefix = parts.length > 1 ? parts.slice(0, -1).join('.') : 'root';

    if (!grouped[prefix]) {
      grouped[prefix] = [];
    }
    grouped[prefix].push(route);
  }

  return grouped;
}

/**
 * Format a group name for display (capitalize, add separators)
 * @param group - Group name string
 * @returns Formatted group name
 */
function formatGroupName(group: string): string {
  if (group === 'root') return 'Root';
  return group
    .split('.')
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' › ');
}

function generateRouteCard(
  route: RouteInfo,
  transformer?: DocsGeneratorOptions['transformer']
): string {
  const docs = route.meta?.docs as RouteMeta['docs'];
  const routeId = route.path.replace(/\./g, '-');
  const snippets = generateSnippets(route, { transformer });

  // Prepare searchable text and filter attributes
  const searchableText = [
    route.path,
    route.meta?.name || '',
    docs?.description || '',
    ...(docs?.tags || [])
  ]
    .join(' ')
    .toLowerCase();

  return `
    <div class="route-card type-${route.type}" 
         id="${routeId}"
         data-type="${route.type}"
         data-auth="${docs?.auth ? 'true' : 'false'}"
         data-tags="${escapeHtml((docs?.tags || []).join(','))}"
         data-search="${escapeHtml(searchableText)}">
      <div class="route-header">
        <span class="method-badge method-${route.type}">${route.type}</span>
        <div class="route-path-info">
          ${route.meta?.name ? `<span class="route-name">${escapeHtml(String(route.meta.name))}</span>` : ''}
          <span class="route-path">${route.path}</span>
        </div>
        <div class="route-tags">
          ${docs?.auth ? '<span class="tag tag-auth"><span class="iconify" data-icon="mdi:shield-lock" style="vertical-align: -0.125em; margin-right: 0.25rem;"></span>Auth</span>' : ''}
          ${docs?.deprecated ? '<span class="tag tag-deprecated"><span class="iconify" data-icon="mdi:alert" style="vertical-align: -0.125em; margin-right: 0.25rem;"></span>Deprecated</span>' : ''}
          ${(docs?.tags || []).map(tag => `<span class="tag">${escapeHtml(tag)}</span>`).join('')}
        </div>
        <svg class="route-chevron" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M6 9l6 6 6-6"/>
        </svg>
      </div>
      <div class="route-body">
        <div class="route-body-inner">
          ${docs?.description ? `<p class="route-description">${escapeHtml(docs.description)}</p>` : ''}

          ${
            docs?.auth
              ? `
            <div class="auth-info">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
              </svg>
              <span>Authentication Required</span>
              ${
                (docs?.roles || []).length > 0
                  ? `
                <div class="roles-list">
                  ${(docs?.roles || []).map(role => `<span class="role-badge">${escapeHtml(role)}</span>`).join(' or ')}
                </div>
              `
                  : ''
              }
            </div>
          `
              : ''
          }

          ${
            route.inputTypeScript
              ? `
            <div class="route-section">
              <div class="route-section-title"><span class="iconify" data-icon="mdi:import" style="vertical-align: -0.125em; margin-right: 0.5rem;"></span>Input Schema</div>
              <div class="schema-block">                <div class="schema-block-header">
                  <span class="schema-lang-label">TypeScript</span>
                  <button class="copy-btn" onclick="copySchema(this)">Copy</button>
                </div>                <pre>${escapeHtml(route.inputTypeScript)}</pre>
              </div>
            </div>
          `
              : ''
          }

          ${
            route.outputTypeScript
              ? `
            <div class="route-section">
              <div class="route-section-title"><span class="iconify" data-icon="mdi:export" style="vertical-align: -0.125em; margin-right: 0.5rem;"></span>Output Schema</div>
              <div class="schema-block">                <div class="schema-block-header">
                  <span class="schema-lang-label">TypeScript</span>
                  <button class="copy-btn" onclick="copySchema(this)">Copy</button>
                </div>                <pre>${escapeHtml(route.outputTypeScript)}</pre>
              </div>
            </div>
          `
              : ''
          }

          <div class="route-section">
            <div class="route-section-title"><span class="iconify" data-icon="mdi:code-tags" style="vertical-align: -0.125em; margin-right: 0.5rem;"></span>Code Examples</div>
            <div class="snippet-tabs" role="tablist">
              <button class="snippet-tab active" type="button" data-snippet-tab="curl" onclick="switchSnippetTab('curl', this)">cURL</button>
              <button class="snippet-tab" type="button" data-snippet-tab="fetch" onclick="switchSnippetTab('fetch', this)">fetch</button>
              <button class="snippet-tab" type="button" data-snippet-tab="trpcClient" onclick="switchSnippetTab('trpcClient', this)">tRPC Client</button>
            </div>
            <div class="schema-block snippet-panel" data-snippet-panel="curl">
              <div class="schema-block-header">
                <span class="schema-lang-label">Shell</span>
                <button class="copy-btn" onclick="copySchema(this)">Copy</button>
              </div>
              <pre data-base-url-template="true">${escapeHtml(snippets.curl)}</pre>
            </div>
            <div class="schema-block snippet-panel" data-snippet-panel="fetch" style="display: none;">
              <div class="schema-block-header">
                <span class="schema-lang-label">JavaScript</span>
                <button class="copy-btn" onclick="copySchema(this)">Copy</button>
              </div>
              <pre data-base-url-template="true">${escapeHtml(snippets.fetch)}</pre>
            </div>
            <div class="schema-block snippet-panel" data-snippet-panel="trpcClient" style="display: none;">
              <div class="schema-block-header">
                <span class="schema-lang-label">TypeScript</span>
                <button class="copy-btn" onclick="copySchema(this)">Copy</button>
              </div>
              <pre data-base-url-template="true">${escapeHtml(snippets.trpcClient)}</pre>
            </div>
          </div>

          <div class="test-panel">
            <div class="test-panel-header">
              <div class="test-panel-title">
                <span class="iconify" data-icon="mdi:test-tube"></span>
                Test Endpoint
              </div>
            </div>
            <div class="test-panel-body">

            <div class="headers-manager">
              <label class="test-section-label">Request Headers</label>
              <div class="global-headers" id="trpc-chips-${routeId}" data-route="${routeId}"></div>
              <div id="headers-${routeId}" class="headers-container">
                <div class="header-row">
                  <input type="text" class="header-input" placeholder="Header name" data-type="key">
                  <input type="text" class="header-input" placeholder="Header value" data-type="value">
                  <button class="btn-icon" onclick="removeHeader(this)" title="Remove header">
                    <span class="iconify" data-icon="mdi:close" style="width: 16px; height: 16px;"></span>
                  </button>
                </div>
              </div>
              <div style="display: flex; gap: 0.5rem; align-items: center; margin-top: 0.5rem;">
                <button class="btn-add" onclick="addHeader('${routeId}')">
                  <span class="iconify" data-icon="mdi:plus" style="width: 14px; height: 14px;"></span>
                  Add Header
                </button>
                <button class="btn-add" onclick="openConfigModal()">
                  <span class="iconify" data-icon="mdi:cog" style="width: 14px; height: 14px;"></span>
                  Global Headers
                </button>
              </div>
            </div>

            ${
              route.inputExample
                ? `
            <div class="test-section">
              <label class="test-section-label" for="input-${routeId}">Request Body (JSON)</label>
              ${
                route.inputOptionalFields && route.inputOptionalFields.length > 0
                  ? `
              <div class="optional-fields">
                <span class="optional-fields-title">Optional fields (click to add):</span>
                <div>
                  ${route.inputOptionalFields
                    .map(
                      field =>
                        `<span class="optional-field-badge" onclick="addOptionalField('${routeId}', '${escapeHtml(field.name)}', ${escapeHtml(JSON.stringify(field.example))}, this)">
                      <span class="iconify" data-icon="mdi:plus-circle"></span>
                      ${escapeHtml(field.name)}
                    </span>`
                    )
                    .join('')}
                </div>
              </div>
              `
                  : ''
              }
              <textarea 
                id="input-${routeId}" 
                class="input-field" 
                placeholder="Enter request body as JSON...">${escapeHtml(route.inputExample)}</textarea>
              <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.375rem;">
                💡 Tip: Schema is pre-filled with required fields. Click badges above to add optional fields.
              </div>
            </div>
            `
                : ''
            }

            <div class="test-actions-row">
              <button class="btn-primary" onclick="testEndpoint('${routeId}', '${route.path}', '${route.type}')" id="test-btn-${routeId}">
                <span class="iconify" data-icon="mdi:send" style="width: 18px; height: 18px;"></span>
                Send Request
              </button>
              <div class="history-dropdown-wrapper">
                <button class="btn-add history-btn" onclick="toggleHistoryDropdown('${routeId}', '${route.path}', '${route.type}')" id="history-btn-${routeId}">
                  <span class="iconify" data-icon="mdi:history" style="width: 14px; height: 14px;"></span>
                  History
                </button>
                <div id="history-dropdown-${routeId}" class="history-dropdown" style="display: none;"></div>
              </div>
            </div>

            <div id="response-${routeId}" class="response-container" data-output-schema="${escapeHtml(route.outputSchema ?? '')}" style="display: none;"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

/**
 * Escape HTML special characters in a string
 * @param str - String to escape
 * @returns HTML-safe string
 */
function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

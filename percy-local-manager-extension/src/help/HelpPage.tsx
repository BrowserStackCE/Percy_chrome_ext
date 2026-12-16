import { useEffect, useMemo, useState, type ReactNode } from 'react';

const setupCards = [
  {
    title: 'macOS',
    steps: [
      <>Open Terminal in the supplied <code>percy-mac</code> folder.</>,
      <>Install Node.js and npm if needed. Go is not required for the prebuilt server.</>,
      <><code>chmod +x server server-arm64 server.sh</code></>,
      <><code>xattr -d com.apple.quarantine server server-arm64</code> only if macOS blocks the downloaded binaries.</>,
      <><code>./server.sh start</code></>,
    ],
  },
  {
    title: 'Linux',
    steps: [
      <>Open a terminal in the supplied <code>percy-linux</code> folder.</>,
      <>Install Node.js and npm if needed. Go is not required for the prebuilt server.</>,
      <><code>chmod +x server server.sh</code></>,
      <><code>./server.sh start</code></>,
    ],
  },
  {
    title: 'Windows',
    steps: [
      <>Install Node.js LTS if needed, then reopen Command Prompt or PowerShell.</>,
      <>Open a terminal in the supplied <code>percy-windows</code> folder.</>,
      <><code>server.bat start</code></>,
      <>If SmartScreen appears, choose <strong>More info</strong>, then <strong>Run anyway</strong>.</>,
    ],
  },
];

const sections = [
  { id: 'overview', title: 'What is Percy Chrome Extension?' },
  { id: 'backend', title: 'Start the backend' },
  { id: 'token', title: 'Set your Percy token' },
  { id: 'manual', title: 'Manual snapshots' },
  { id: 'workflow', title: 'Record and replay workflows' },
  { id: 'troubleshooting', title: 'Troubleshooting' },
];

const troubleshooting = [
  {
    id: 'trouble-backend',
    title: 'The popup says “Backend server is offline”',
    text: <>Start the server using the command for your OS above. Open <code>http://localhost:4321/health</code> to check that it responds, then reopen the popup. On macOS or Linux, use <code>./server.sh status</code> and check <code>server.log</code> if it will not start; on Windows, check <code>server.log</code> and use <code>server.bat status</code>.</>,
  },
  {
    id: 'trouble-token',
    title: 'Builds fail or Percy rejects the token',
    text: <>Open the extension popup, select the gear icon, and save a valid <strong>Percy full access token</strong>. Read-only or restricted tokens cannot create builds. If you saved the token while the backend was offline, start the backend and save the token again so the snapshot-library integration can also receive it. Never share your token.</>,
  },
  {
    id: 'trouble-record',
    title: 'Record Workflow does not start',
    text: <>Recording requires an active <code>http://</code> or <code>https://</code> tab. Chrome internal pages (for example <code>chrome://extensions</code>) cannot be recorded. Reload the website tab and try again if the recorder cannot attach to it.</>,
  },
  {
    id: 'trouble-shortcut',
    title: 'Snapshot shortcut: Cmd/Ctrl+S opens the browser Save dialog',
    text: <>The shortcut works only during an unpaused workflow recording. Click back into the website page (not an input in the floating panel), make sure the recorder says <strong>Recording</strong>, and press <kbd>⌘</kbd>+<kbd>S</kbd> on macOS or <kbd>Ctrl</kbd>+<kbd>S</kbd> on Windows/Linux. It is not handled while paused.</>,
  },
  {
    id: 'trouble-save',
    title: 'Cannot save a workflow',
    text: <>Stop the recording first, add at least one <strong>Capture Snapshot</strong> checkpoint, and enter a workflow name. Review the step list for any steps reported without a locator; edit those steps or delete and record them again before saving.</>,
  },
  {
    id: 'trouble-replay',
    title: 'A workflow replay misses a menu, element, or visual state',
    text: <>Record the journey again from a stable starting page. For a hover-only visual state, hover the target and press Cmd/Ctrl+S without moving the pointer to the floating panel; that adds a checkpoint for the currently rendered state. For a menu item click, the recorder may also capture its detected menu trigger. Add a longer checkpoint wait or edit the step/checkpoint from the Snapshots page if the page needs more time to settle.</>,
  },
];

function getSectionFromHash(hash: string) {
  const id = hash.slice(1);
  if (sections.some((section) => section.id === id)) return id;
  if (troubleshooting.some((item) => item.id === id)) return 'troubleshooting';
  if (id.startsWith('manual-step-') || id === 'manual-screenshots') return 'manual';
  if (id.startsWith('workflow-step-')) return 'workflow';
  if (id === 'token-screenshots') return 'token';
  return 'overview';
}

function toAnchorSlug(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const tokenScreenshots = [
  {
    src: '/help/screenshots/token-settings.png',
    alt: 'Percy extension settings with a saved token displayed as masked dots.',
    caption: 'Enter the Percy token in settings. The token stays masked in the extension.',
  },
  {
    src: '/help/screenshots/token-saved.png',
    alt: 'Percy extension token settings with a green Token saved confirmation.',
    caption: 'The extension confirms when the token is saved.',
  },
];

const manualScreenshots = [
  {
    src: '/help/screenshots/manual-capture-start.png',
    alt: 'BrowserStack Demo page with the Percy extension popup open to the Capture Snapshot panel.',
    title: 'Open the page to capture',
    caption: 'Open the extension on the page you want to capture.',
  },
  {
    src: '/help/screenshots/manual-capture-popup.png',
    alt: 'Percy extension popup showing the capture panel and workflow recording controls.',
    title: 'Name and capture the snapshot',
    caption: 'Name a snapshot if desired, then choose Capture Snapshot.',
  },
  {
    src: '/help/screenshots/manual-snapshot-queue.png',
    alt: 'Snapshot queue showing two saved snapshots and the Finalize Build button.',
    title: 'Review the queue and finalize the build',
    caption: 'Review queued snapshots and finalize them as a Percy build.',
  },
  {
    src: '/help/screenshots/manual-build-complete.png',
    alt: 'Completed Percy build showing two of two snapshots sent.',
    title: 'Check the build progress',
    caption: 'Confirm the snapshots were sent and follow the link to open the Percy build.',
  },
];

const workflowScreenshots = [
  {
    src: '/help/screenshots/workflow-recording-start.png',
    alt: 'Floating recorder panel over BrowserStack Demo with the first recorded action.',
    title: 'Start recording',
    caption: 'Open the feature’s starting page and choose Record Workflow. The popup closes and the floating recorder appears on the tab.',
  },
  {
    src: '/help/screenshots/workflow-cart-state.png',
    alt: 'Floating recorder panel showing recorded steps while the shopping cart is open.',
    title: 'Perform the user journey',
    caption: 'Use the website normally. Clicks, text entry, selects, checkbox changes, and scrolling are recorded. Pause when you need to do something outside the workflow.',
  },
  {
    src: '/help/screenshots/workflow-snapshot-home.png',
    alt: 'Floating recorder panel listing a Home snapshot checkpoint.',
    title: 'Add visual checkpoints',
    caption: <>Leave the page in the state to capture, then press <kbd>⌘</kbd>+<kbd>S</kbd> on macOS or <kbd>Ctrl</kbd>+<kbd>S</kbd> on Windows/Linux. This adds a checkpoint without moving the pointer. The recorder’s <strong>Capture Snapshot</strong> button also works when reaching the panel will not dismiss the state. The default wait is 4 seconds.</>,
  },
  {
    src: '/help/screenshots/workflow-save.png',
    alt: 'Recorder save dialog with the workflow name and Save Workflow button.',
    title: 'Stop, review, and save',
    caption: 'Stop recording, name the workflow, and save it.',
  },
  {
    src: '/help/screenshots/workflow-select.png',
    alt: 'Snapshots page with a saved workflow selected and branch settings visible.',
    title: 'Select the saved workflow',
    caption: 'Open View Snapshots, choose the saved journey, set any desired branch or target branch, and provide any requested run-only secrets.',
  },
  {
    src: '/help/screenshots/workflow-replay.png',
    alt: 'Snapshots page with a workflow selected and the Replay / Create Build button.',
    title: 'Replay to create a build',
    caption: 'Select Replay / Create Build to run the workflow.',
  },
  {
    src: '/help/screenshots/workflow-pending.png',
    alt: 'Workflow run panel showing pending steps and snapshot checkpoints.',
    title: 'Monitor the run',
    caption: 'Follow workflow progress and logs on the Snapshots page while the backend replays the journey in Playwright and captures each checkpoint.',
  },
  {
    src: '/help/screenshots/workflow-passed.png',
    alt: 'Completed workflow panel showing five of five steps passed and uploaded checkpoints.',
    title: 'Confirm the run passed',
    caption: 'Confirm that the steps passed and all snapshot checkpoints uploaded.',
  },
  {
    src: '/help/screenshots/workflow-run-summary.png',
    alt: 'Workflow history showing a passed run and links to its Percy build and logs.',
    title: 'Open the run summary',
    caption: 'Open the completed run summary, Percy build, or logs.',
  },
  {
    src: '/help/screenshots/percy-processing.png',
    alt: 'Percy build page while snapshots are still processing.',
    title: 'Review the Percy build',
    caption: 'Percy processes uploaded snapshots before displaying visual comparisons.',
  },
  {
    src: '/help/screenshots/percy-build-review.png',
    alt: 'Percy visual review with the captured storefront snapshot beside the comparison view.',
    title: 'Review visual changes',
    caption: 'Review the resulting snapshot and visual changes in Percy.',
  },
];

function ScreenshotGallery({
  screenshots,
}: {
  screenshots: Array<{ src: string; alt: string; caption: string }>;
}) {
  return (
    <div className="help-screenshot-gallery">
      {screenshots.map((screenshot) => (
        <figure className="help-visual" key={screenshot.src}>
          <a href={screenshot.src} target="_blank" rel="noreferrer">
            <img
              src={screenshot.src}
              alt={screenshot.alt}
              width="1209"
              height="768"
              loading="lazy"
              decoding="async"
            />
          </a>
          <figcaption>{screenshot.caption}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function ScreenshotSteps({
  sectionId,
  screenshots,
}: {
  sectionId: 'manual' | 'workflow';
  screenshots: Array<{ src: string; alt: string; title: string; caption: ReactNode }>;
}) {
  return (
    <div className="manual-screenshot-steps">
      {screenshots.map((screenshot, index) => (
        <article
          id={`${sectionId}-step-${toAnchorSlug(screenshot.title)}`}
          className={`manual-screenshot-step${index % 2 === 1 ? ' manual-screenshot-step--reversed' : ''}`}
          key={screenshot.src}
        >
          <a className="manual-screenshot-step__image" href={screenshot.src} target="_blank" rel="noreferrer">
            <img
              src={screenshot.src}
              alt={screenshot.alt}
              width="1209"
              height="768"
              loading="lazy"
              decoding="async"
            />
          </a>
          <div className="manual-screenshot-step__copy">
            <span className="manual-screenshot-step__number">Step {index + 1}</span>
            <h4>{screenshot.title}</h4>
            <p>{screenshot.caption}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function HelpPage() {
  const [query, setQuery] = useState('');
  const [selectedSection, setSelectedSection] = useState(() => getSectionFromHash(window.location.hash));
  useEffect(() => {
    const handleHashChange = () => setSelectedSection(getSectionFromHash(window.location.hash));
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);
  const visibleSections = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized
      ? sections.filter((section) => section.title.toLowerCase().includes(normalized))
      : sections;
  }, [query]);
  const visibleTroubleshooting = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized
      ? troubleshooting.filter((item) => item.title.toLowerCase().includes(normalized))
      : troubleshooting;
  }, [query]);
  const currentSection = sections.find((section) => section.id === selectedSection) ?? sections[0];
  const onPageItems = [
    { href: `#${currentSection.id}`, title: currentSection.title },
    ...(selectedSection === 'token'
      ? [{ href: '#token-screenshots', title: 'Token setup screenshots' }]
      : []),
    ...(selectedSection === 'manual'
      ? [
          { href: '#manual-screenshots', title: 'Manual capture screenshots' },
          ...manualScreenshots.map((screenshot) => ({
            href: `#manual-step-${toAnchorSlug(screenshot.title)}`,
            title: screenshot.title,
          })),
        ]
      : []),
    ...(selectedSection === 'workflow'
      ? workflowScreenshots.map((screenshot) => ({
          href: `#workflow-step-${toAnchorSlug(screenshot.title)}`,
          title: screenshot.title,
        }))
      : []),
    ...(selectedSection === 'troubleshooting'
      ? troubleshooting.map((item) => ({ href: `#${item.id}`, title: item.title }))
      : []),
  ];

  return (
    <>
      <header className="help-topbar">
        <a
          className="help-brand"
          href="#overview"
          aria-label="Percy Chrome Extension documentation home"
          onClick={() => setSelectedSection('overview')}
        >
          <img src="/icons/percy-icon.svg" alt="" width="24" height="24" />
          <span className="help-brand__title">Percy Chrome Extension</span>
          <span className="help-brand__divider" aria-hidden="true" />
          <span className="help-brand__section">Documentation</span>
        </a>
        <label className="help-search">
          <span aria-hidden="true">⌕</span>
          <input
            type="search"
            placeholder="Search documentation"
            aria-label="Search documentation by title"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </header>

      <div className="help-shell">
        <aside className="help-sidebar" aria-label="Documentation navigation">
          <label className="help-sidebar__search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              placeholder="Search by title"
              aria-label="Search sections by title"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <nav className="help-nav">
            <details open>
              <summary>Overview</summary>
              {visibleSections.some((section) => section.id === 'overview' || section.id === 'backend') && (
                <div className="help-nav__items">
                  {visibleSections.filter((section) => section.id === 'overview' || section.id === 'backend').map((section) => (
                    <a
                      href={`#${section.id}`}
                      key={section.id}
                      aria-current={selectedSection === section.id ? 'page' : undefined}
                      onClick={() => setSelectedSection(section.id)}
                    >
                      {section.title}
                    </a>
                  ))}
                </div>
              )}
            </details>
            <details open>
              <summary>Get started</summary>
              {visibleSections.some((section) => ['token', 'manual', 'workflow'].includes(section.id)) && (
                <div className="help-nav__items">
                  {visibleSections.filter((section) => ['token', 'manual', 'workflow'].includes(section.id)).map((section) => (
                    <a
                      href={`#${section.id}`}
                      key={section.id}
                      aria-current={selectedSection === section.id ? 'page' : undefined}
                      onClick={() => setSelectedSection(section.id)}
                    >
                      {section.title}
                    </a>
                  ))}
                </div>
              )}
            </details>
            <details open>
              <summary>Troubleshooting</summary>
              {(visibleSections.some((section) => section.id === 'troubleshooting') || visibleTroubleshooting.length > 0) && (
                <div className="help-nav__items">
                  {visibleSections.some((section) => section.id === 'troubleshooting') && (
                    <a
                      href="#troubleshooting"
                      aria-current={selectedSection === 'troubleshooting' ? 'page' : undefined}
                      onClick={() => setSelectedSection('troubleshooting')}
                    >
                      Common issues
                    </a>
                  )}
                  {visibleTroubleshooting.map((item) => (
                    <a
                      href={`#${item.id}`}
                      key={item.id}
                      aria-current={selectedSection === 'troubleshooting' ? 'page' : undefined}
                      onClick={() => setSelectedSection('troubleshooting')}
                    >
                      {item.title}
                    </a>
                  ))}
                </div>
              )}
            </details>
            {visibleSections.length === 0 && visibleTroubleshooting.length === 0 && (
              <p className="help-nav__empty">No section titles match “{query}”.</p>
            )}
          </nav>
        </aside>

        <main className="help-content">
          <div className="help-content__layout">
            <div className="help-content__inner">
              <div className="help-breadcrumb">
                <span>Percy Chrome Extension</span>
                <span aria-hidden="true">›</span>
                <span>Documentation</span>
              </div>

              <section className="help-intro" id="overview" hidden={selectedSection !== 'overview'}>
                <p className="help-eyebrow">Percy Chrome Extension</p>
                <h1>How to use Percy Chrome Extension</h1>
                <p>
                  Capture a page or application state as a Percy snapshot, or record
                  a user journey and replay it to capture the same checkpoints
                  consistently. Snapshots are sent through the local backend to
                  Percy, where you can review visual changes against a baseline.
                </p>
                <div className="help-flow" aria-label="Usage steps">
                  <a href="#backend" onClick={() => setSelectedSection('backend')}>
                    <span className="help-flow__number">01</span>
                    <strong>Start the backend</strong>
                    <span>Run the local service and confirm it is connected.</span>
                  </a>
                  <a href="#token" onClick={() => setSelectedSection('token')}>
                    <span className="help-flow__number">02</span>
                    <strong>Connect Percy</strong>
                    <span>Save a full-access Percy token in the extension.</span>
                  </a>
                  <a href="#manual" onClick={() => setSelectedSection('manual')}>
                    <span className="help-flow__number">03</span>
                    <strong>Capture snapshots manually</strong>
                    <span>Capture the current page or state, then queue more snapshots if needed.</span>
                  </a>
                  <a href="#workflow" onClick={() => setSelectedSection('workflow')}>
                    <span className="help-flow__number">04</span>
                    <strong>Record and replay workflows</strong>
                    <span>Save a repeatable journey and replay it to capture checkpoints consistently.</span>
                  </a>
                  <a href="#workflow-step-review-visual-changes" onClick={() => setSelectedSection('workflow')}>
                    <span className="help-flow__number">05</span>
                    <strong>Review the Percy build</strong>
                    <span>Open the build to compare snapshots with the baseline and review visual changes.</span>
                  </a>
                </div>
              </section>

              <section className="help-section" id="backend" hidden={selectedSection !== 'backend'}>
                <h2>Start the backend service</h2>
                <p className="help-lead">Start the local service before taking snapshots or replaying a workflow.</p>
                <div className="help-os-grid">
                  {setupCards.map((card) => (
                    <article className="help-card" key={card.title}>
                      <h3>{card.title}</h3>
                      <ol>
                        {card.steps.map((step, index) => <li key={index}>{step}</li>)}
                      </ol>
                    </article>
                  ))}
                </div>
                <p className="help-note">
                  The packaged backend listens on <code>http://localhost:4321</code>.
                  The popup shows <strong>Backend Connected</strong> when reachable.
                  Full platform instructions are included alongside each server package.
                </p>
              </section>

              <section className="help-section" id="token" hidden={selectedSection !== 'token'}>
                <h2>Set your Percy token</h2>
                <p className="help-lead">Connect the extension to the Percy project where builds should be created.</p>
                <ol className="help-steps">
                  <li>Go to <code>chrome://extensions</code>, turn on <strong>Developer mode</strong>, and choose <strong>Load unpacked</strong>.</li>
                  <li>Select the supplied extension folder, or the <code>dist</code> folder if you built from source.</li>
                  <li>Open the extension popup, click the <strong>gear icon</strong>, paste your <strong>Percy full access token</strong>, and save it.</li>
                </ol>
                <div className="help-callout">
                  <strong>Full access is required.</strong> Read-only or restricted
                  tokens cannot create Percy builds. The token is stored in Chrome
                  extension storage and used for Percy actions. Treat it like a
                  password; do not share it or include it in screenshots.
                </div>
                <h3 className="help-gallery-heading" id="token-screenshots">Token setup screenshots</h3>
                <ScreenshotGallery screenshots={tokenScreenshots} />
              </section>

              <section className="help-section" id="manual" hidden={selectedSection !== 'manual'}>
                <h2>Manual snapshots</h2>
                <p className="help-lead">Best for quick captures during manual regression testing.</p>
                <ol className="help-steps">
                  <li>Open the page you want to test in Chrome and open the Percy extension popup.</li>
                  <li>Optionally enter a snapshot name. Otherwise, the page title is used.</li>
                  <li>Select <strong>Capture Snapshot</strong>. The current page DOM, URL, and viewport are sent to the local backend and added to the snapshot queue.</li>
                  <li>Repeat on the pages or states you want included in the build.</li>
                  <li>Select <strong>View Snapshots</strong>. Review the queued rows, set the build branch and optional target branch if needed, then select <strong>Finalize Build</strong>. When it finishes, choose <strong>Open Percy Build</strong>.</li>
                </ol>
                <p className="help-note">
                  Advanced options include viewport widths, minimum height, CSS
                  scope, JavaScript rendering, and Percy CSS. Widths default to
                  1028px and 360px. Captures can be queued without a token; a
                  full access token is required to finalize a build.
                </p>
                <h3 className="help-gallery-heading" id="manual-screenshots">Manual capture screenshots</h3>
                <ScreenshotSteps sectionId="manual" screenshots={manualScreenshots} />
              </section>

              <section className="help-section" id="workflow" hidden={selectedSection !== 'workflow'}>
                <h2>Record and replay a workflow</h2>
                <p className="help-lead">Use this for a code-frozen feature or a journey you want to repeat across builds.</p>
                <ScreenshotSteps sectionId="workflow" screenshots={workflowScreenshots} />
                <p className="help-note">
                  Sensitive values such as passwords are not stored in a workflow.
                  Provide them for the run when prompted. For hover states, use the
                  shortcut while the pointer is over the target; it works only
                  while recording is active and not paused.
                </p>
              </section>

              <section className="help-section" id="troubleshooting" hidden={selectedSection !== 'troubleshooting'}>
                <h2>Troubleshooting</h2>
                <p className="help-lead">Start with these common setup, capture, and replay issues.</p>
                <div className="help-troubleshooting">
                  {troubleshooting.map((item) => (
                    <details className="help-issue" id={item.id} key={item.id}>
                      <summary>{item.title}</summary>
                      <p>{item.text}</p>
                    </details>
                  ))}
                </div>
              </section>

              <footer className="help-footer" hidden={selectedSection !== 'overview'}>
                Need more detail? Use the platform-specific Instructions file supplied
                with the backend, or check the backend’s <code>server.log</code>.
              </footer>
            </div>

            <aside className="help-page-toc" aria-label="On this page">
              <h2>ON THIS PAGE</h2>
              <nav aria-label="On this page">
                {onPageItems.map((item) => (
                  <a
                    href={item.href}
                    key={item.href}
                    onClick={() => setSelectedSection(getSectionFromHash(item.href))}
                  >
                    {item.title}
                  </a>
                ))}
              </nav>
            </aside>
          </div>
        </main>
      </div>
    </>
  );
}

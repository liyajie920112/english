type RootLike = {
  unmount: () => void;
  render: (node: unknown) => void;
};

const MOUNT_NODE_ID = 'agentation-toolbar-root';

function getMountNode() {
  let node = document.getElementById(MOUNT_NODE_ID);
  if (node) return node;

  node = document.createElement('div');
  node.id = MOUNT_NODE_ID;
  document.body.appendChild(node);
  return node;
}

export async function initAgentationToolbar() {
  if (!import.meta.env.DEV) return;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (document.getElementById(MOUNT_NODE_ID)?.dataset.agentationMounted === 'true') return;

  try {
    const [{ createElement }, { createRoot }, { Agentation }] = await Promise.all([
      import('react'),
      import('react-dom/client'),
      import('agentation'),
    ]);

    const mountNode = getMountNode();
    const root = createRoot(mountNode) as RootLike;
    root.render(
      createElement(Agentation as any, {
        endpoint: import.meta.env.VITE_AGENTATION_ENDPOINT || 'http://localhost:4747',
      } as any),
    );
    mountNode.dataset.agentationMounted = 'true';
  } catch (error) {
    console.warn('[agentation] init failed', error);
  }
}

import { useEffect, useState } from 'react';
import Layout from '@theme/Layout';
import useBaseUrl from '@docusaurus/useBaseUrl';
import { useLocation } from '@docusaurus/router';

export default function CodeTourPage() {
  const viewer = useBaseUrl('/codetour-viewer/');
  const bridge = useBaseUrl('/codetour-viewer/codetour-embed.js');
  const { search } = useLocation();
  const [src, setSrc] = useState(null);

  useEffect(() => {
    if (!document.querySelector(`script[src="${bridge}"]`)) {
      const script = document.createElement('script');
      script.src = bridge;
      document.head.appendChild(script);
    }
    setSrc(viewer + search);
  }, [viewer, bridge, search]);

  return (
    <Layout title="CodeTour" description="Interactive map of this project's features" noFooter>
      <main style={{ display: 'flex', flex: 1, minHeight: 'calc(100vh - var(--ifm-navbar-height))' }}>
        {src && (
          <iframe
            data-codetour
            src={src}
            title="CodeTour"
            style={{ flex: 1, width: '100%', border: 0 }}
          />
        )}
      </main>
    </Layout>
  );
}

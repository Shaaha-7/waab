import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { I18nProvider, useI18n } from './i18n';
import { StoreProvider } from './store';
import { ErrorBoundary, FullScreen, ToastProvider } from './components/ui';
import App from './App';
import './styles.css';

function Root() {
  const { t } = useI18n();
  return (
    <ToastProvider>
      <ErrorBoundary fallback={() => <FullScreen><p>{t('err_generic')}</p><button className="btn gold" onClick={() => location.reload()}>{t('reload')}</button></FullScreen>}>
        <StoreProvider
          loading={<FullScreen><span className="loader" aria-label={t('loading')} /></FullScreen>}
          offline={(retry) => <FullScreen><p>{t('offlineMsg')}</p><button className="btn gold" onClick={retry}>{t('retry')}</button></FullScreen>}
        >
          <HashRouter>
            <App />
          </HashRouter>
        </StoreProvider>
      </ErrorBoundary>
    </ToastProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <I18nProvider>
      <Root />
    </I18nProvider>
  </React.StrictMode>,
);

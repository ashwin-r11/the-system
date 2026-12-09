import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { installErrorCapture } from './dev/debug';
import { applyCachedFx, installPixelSnapping } from './fx/fx';
import { installAudioUnlock } from './sound/synth';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';

installErrorCapture();
applyCachedFx();
installPixelSnapping();
installAudioUnlock();

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

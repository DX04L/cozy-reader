import { useEffect, useState } from 'react';
import { isWebAppPlatform } from '@/services/environment';

/** Whether the web app is in the browser's full screen. Always false in the native apps. */
export const useWebFullscreen = () => {
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    if (!isWebAppPlatform()) return;
    const updateFullscreen = () => setFullscreen(!!document.fullscreenElement);
    updateFullscreen();
    document.addEventListener('fullscreenchange', updateFullscreen);
    return () => document.removeEventListener('fullscreenchange', updateFullscreen);
  }, []);
  return fullscreen;
};

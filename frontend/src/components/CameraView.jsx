import React, { useEffect, useRef, useState } from 'react';

const CameraView = ({ camera, onRemove, onLog }) => {
  const canvasRef = useRef(null);
  const videoRef = useRef(null);
  const playerRef = useRef(null);
  const hlsInstanceRef = useRef(null);
  const containerRef = useRef(null);
  
  const [status, setStatus] = useState('connecting'); // 'connecting' | 'streaming' | 'paused' | 'error'
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [resolution, setResolution] = useState('960x540');
  const [fps, setFps] = useState(0);

  const isHls = camera.url.includes('.m3u8') || camera.url.startsWith('http');

  // Helper to determine backend WebSocket stream URL
  const getWsUrl = (id) => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.hostname === 'localhost' ? 'localhost:5000' : window.location.host;
    return `${protocol}//${host}/stream/${id}`;
  };

  // Helper to proxy HLS streams that block foreign referrers (e.g. Malang CCTV)
  const getStreamUrl = (url) => {
    if (url.includes('malangkota.go.id')) {
      const match = url.match(/([^/]+\.m3u8)$/);
      const filename = match ? match[1] : '101.m3u8';
      return `/api/proxy-stream/${filename}`;
    }
    return url;
  };

  const startStreaming = () => {
    setStatus('connecting');
    setErrorMessage('');

    if (isHls) {
      startHlsStreaming();
    } else {
      startRtspStreaming();
    }
  };

  const startRtspStreaming = () => {
    if (!canvasRef.current) return;
    
    const wsUrl = getWsUrl(camera.id);
    onLog(`[Camera: ${camera.name}] Connecting to RTSP websocket stream...`);

    try {
      playerRef.current = new window.JSMpeg.Player(wsUrl, {
        canvas: canvasRef.current,
        autoplay: true,
        audio: false,
        reconnectInterval: 5,
        onSourceEstablished: () => {
          setStatus('streaming');
          onLog(`[Camera: ${camera.name}] Stream connection established. Decoding active.`);
        },
        onSourceCompleted: () => {
          setStatus('paused');
          onLog(`[Camera: ${camera.name}] Stream stopped.`);
        },
        onVideoDecode: (decoder) => {
          if (Math.random() < 0.05) {
            setResolution(`${decoder.width}x${decoder.height}`);
            setFps(Math.round(decoder.frameRate || 25));
          }
        }
      });

      if (playerRef.current.source && playerRef.current.source.socket) {
        const originalOnError = playerRef.current.source.socket.onerror;
        playerRef.current.source.socket.onerror = (err) => {
          setStatus('error');
          setErrorMessage('Failed to connect to stream server. Verify RTSP link.');
          onLog(`[Camera: ${camera.name}] Streaming websocket error.`);
          if (originalOnError) originalOnError(err);
        };
      }
    } catch (err) {
      console.error(err);
      setStatus('error');
      setErrorMessage(err.message || 'Initialization failed');
      onLog(`[Camera: ${camera.name}] Error starting player: ${err.message}`);
    }
  };

  const startHlsStreaming = () => {
    if (!videoRef.current) return;

    const streamUrl = getStreamUrl(camera.url);
    onLog(`[Camera: ${camera.name}] Starting HLS stream from ${streamUrl}...`);

    try {
      // Use Hls.js library if supported by browser
      if (window.Hls && window.Hls.isSupported()) {
        const hls = new window.Hls({
          maxMaxBufferLength: 5,        // Cap maximum buffer length to prevent lag accumulation
          enableWorker: true,           // Use Web Worker to improve performance
          lowLatencyMode: true,         // Optimize for low-latency live streams
          liveBackBuffer: 0,            // Automatically discard old buffer chunks
          liveSyncDuration: 3,          // Start playback 3 seconds behind live edge
          liveMaxLatencyDuration: 6     // Allow up to 6 seconds delay before catching up
        });
        hlsInstanceRef.current = hls;
        
        hls.loadSource(streamUrl);
        hls.attachMedia(videoRef.current);
        
        hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
          setStatus('streaming');
          onLog(`[Camera: ${camera.name}] HLS manifest parsed successfully. Playing video...`);
          videoRef.current.play().catch(e => {
            onLog(`[Camera: ${camera.name}] Autoplay blocked: click play button.`);
            setStatus('paused');
          });
        });

        // Periodically read resolution/stats
        const handleTimeUpdate = () => {
          if (videoRef.current) {
            setResolution(`${videoRef.current.videoWidth}x${videoRef.current.videoHeight}`);
            setFps(25); // HLS standard estimation
          }
        };
        videoRef.current.addEventListener('timeupdate', handleTimeUpdate);
        videoRef.current.timeupdateHandler = handleTimeUpdate;

        hls.on(window.Hls.Events.ERROR, (event, data) => {
          if (data.fatal) {
            console.error('Fatal HLS Error:', data);
            setStatus('error');
            setErrorMessage(`HLS stream load failed: ${data.details}`);
            onLog(`[Camera: ${camera.name}] Fatal HLS error: ${data.details}`);
            hls.destroy();
            hlsInstanceRef.current = null;
          }
        });
      } else if (videoRef.current.canPlayType('application/vnd.apple.mpegurl')) {
        // Native Apple HLS support (Safari / iOS Chrome)
        videoRef.current.src = streamUrl;
        
        const handleLoadedMetadata = () => {
          setStatus('streaming');
          videoRef.current.play().catch(e => {
            setStatus('paused');
          });
          setResolution(`${videoRef.current.videoWidth}x${videoRef.current.videoHeight}`);
          onLog(`[Camera: ${camera.name}] Playing HLS stream via native browser decoder.`);
        };
        
        const handleVideoError = () => {
          setStatus('error');
          setErrorMessage('Failed to load video source.');
          onLog(`[Camera: ${camera.name}] Native video player encountered error.`);
        };
        
        videoRef.current.addEventListener('loadedmetadata', handleLoadedMetadata);
        videoRef.current.addEventListener('error', handleVideoError);
        
        videoRef.current.metadataHandler = handleLoadedMetadata;
        videoRef.current.errorHandler = handleVideoError;
      } else {
        setStatus('error');
        setErrorMessage('HLS streaming is not supported by your web browser.');
        onLog(`[Camera: ${camera.name}] HLS playback not supported by browser.`);
      }
    } catch (err) {
      console.error(err);
      setStatus('error');
      setErrorMessage(err.message || 'HLS player crash');
    }
  };

  const stopStreaming = () => {
    // Clean RTSP stream
    if (playerRef.current) {
      playerRef.current.destroy();
      playerRef.current = null;
      onLog(`[Camera: ${camera.name}] RTSP connection stopped.`);
    }

    // Clean HLS stream
    if (hlsInstanceRef.current) {
      hlsInstanceRef.current.destroy();
      hlsInstanceRef.current = null;
      onLog(`[Camera: ${camera.name}] HLS connection stopped.`);
    }

    if (videoRef.current) {
      // Remove event listeners
      if (videoRef.current.timeupdateHandler) {
        videoRef.current.removeEventListener('timeupdate', videoRef.current.timeupdateHandler);
      }
      if (videoRef.current.metadataHandler) {
        videoRef.current.removeEventListener('loadedmetadata', videoRef.current.metadataHandler);
      }
      if (videoRef.current.errorHandler) {
        videoRef.current.removeEventListener('error', videoRef.current.errorHandler);
      }
      videoRef.current.pause();
      videoRef.current.src = "";
      videoRef.current.load();
    }

    setStatus('paused');
  };

  useEffect(() => {
    startStreaming();
    return () => stopStreaming();
  }, [camera.id, camera.url]);

  const handlePlayPause = () => {
    if (isHls && videoRef.current) {
      if (videoRef.current.paused) {
        videoRef.current.play().then(() => {
          setStatus('streaming');
        }).catch(() => {});
      } else {
        videoRef.current.pause();
        setStatus('paused');
      }
    } else {
      if (status === 'paused' || status === 'error') {
        startStreaming();
      } else {
        stopStreaming();
      }
    }
  };

  const handleSnapshot = () => {
    try {
      const canvas = document.createElement('canvas');
      let source = null;
      let w = 960;
      let h = 540;

      if (isHls && videoRef.current) {
        source = videoRef.current;
        w = videoRef.current.videoWidth || 960;
        h = videoRef.current.videoHeight || 540;
      } else if (!isHls && canvasRef.current) {
        source = canvasRef.current;
        w = canvasRef.current.width;
        h = canvasRef.current.height;
      }

      if (!source) return;

      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source, 0, 0, w, h);

      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      const link = document.createElement('a');
      const timestamp = new Date().toISOString().replace(/T/, '_').replace(/\..+/, '').replace(/:/g, '-');
      link.download = `cctv_snapshot_${camera.name.replace(/\s+/g, '_')}_${timestamp}.jpg`;
      link.href = dataUrl;
      link.click();
      onLog(`[Camera: ${camera.name}] Snapshot captured and downloaded.`);
    } catch (err) {
      onLog(`[Camera: ${camera.name}] Snapshot failed: ${err.message}`);
    }
  };

  const toggleFullscreen = () => {
    const container = containerRef.current;
    if (!container) return;

    if (!document.fullscreenElement) {
      container.requestFullscreen().then(() => {
        setIsFullscreen(true);
      }).catch(err => {
        onLog(`[UI] Failed to enter fullscreen: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
      setIsFullscreen(false);
    }
  };

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  return (
    <div 
      ref={containerRef} 
      className={`camera-view-card ${isFullscreen ? 'fullscreen' : ''} ${status}`}
    >
      {/* Video Stream Layer */}
      <div className="canvas-wrapper">
        {isHls ? (
          <video 
            ref={videoRef} 
            className="cctv-canvas" 
            muted 
            playsInline 
            autoPlay
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        ) : (
          <canvas ref={canvasRef} className="cctv-canvas" />
        )}
        
        {/* Connection/Error Status Overlays */}
        {status === 'connecting' && (
          <div className="overlay-indicator connecting">
            <div className="spinner"></div>
            <span>Connecting to CCTV feed...</span>
          </div>
        )}

        {status === 'paused' && (
          <div className="overlay-indicator paused">
            <svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14c-.55 0-1-.45-1-1V9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1zm4 0c-.55 0-1-.45-1-1V9c0-.55.45-1 1-1s1 .45 1 1v6c0 .55-.45 1-1 1z"/>
            </svg>
            <span>Stream Offline / Paused</span>
          </div>
        )}

        {status === 'error' && (
          <div className="overlay-indicator error">
            <svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
            </svg>
            <span>Connection Error</span>
            <p className="error-subtext">{errorMessage}</p>
          </div>
        )}
      </div>

      {/* Header Info Overlay */}
      <div className="camera-header-overlay">
        <div className="camera-title-group">
          <span className={`status-dot ${status}`}></span>
          <h3 className="camera-name">{camera.name}</h3>
        </div>
        <div className="stream-badges">
          {status === 'streaming' && (
            <>
              <span className="badge res">{resolution}</span>
              <span className="badge fps">{fps} FPS</span>
            </>
          )}
          <span className="badge type">{isHls ? 'HLS Stream' : 'RTSP Transcoded'}</span>
        </div>
      </div>

      {/* Footer Controls Overlay */}
      <div className="camera-controls-overlay">
        <div className="left-controls">
          <button 
            className="control-btn play-pause-btn" 
            onClick={handlePlayPause}
            title={status === 'streaming' || status === 'connecting' ? "Pause Stream" : "Play Stream"}
          >
            {status === 'streaming' || status === 'connecting' ? (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M8 5v14l11-7z"/>
              </svg>
            )}
          </button>

          <button 
            className="control-btn snapshot-btn" 
            onClick={handleSnapshot}
            disabled={status !== 'streaming'}
            title="Capture Screenshot"
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
              <circle cx="12" cy="12" r="3.2"/>
              <path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z"/>
            </svg>
          </button>
        </div>

        <div className="right-controls">
          <button 
            className="control-btn fullscreen-btn" 
            onClick={toggleFullscreen}
            title="Toggle Fullscreen"
          >
            {isFullscreen ? (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"/>
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/>
              </svg>
            )}
          </button>

          {onRemove && (
            <button 
              className="control-btn delete-btn" 
              onClick={() => onRemove(camera.id)}
              title="Delete Camera Configuration"
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/>
              </svg>
            </button>
          )}
        </div>
      </div>
      
      {/* CCTV Details Overlay */}
      <div className="camera-details-overlay">
        <span className="camera-desc">{camera.description || "No description provided."}</span>
      </div>
    </div>
  );
};

export default CameraView;

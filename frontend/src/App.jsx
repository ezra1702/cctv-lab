import React, { useState, useEffect } from 'react';
import CameraView from './components/CameraView.jsx';
import CameraModal from './components/CameraModal.jsx';
import StatsPanel from './components/StatsPanel.jsx';
import LogView from './components/LogView.jsx';

const App = () => {
  const [cameras, setCameras] = useState([]);
  const [layout, setLayout] = useState('grid-2'); // 'grid-1' | 'grid-2' | 'grid-4' | 'grid-9'
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [logs, setLogs] = useState([]);

  // Fetch cameras from Express API
  const fetchCameras = async () => {
    try {
      const res = await fetch('/api/cameras');
      if (res.ok) {
        const data = await res.json();
        setCameras(data);
        
        // Auto-select optimal layout based on initial camera count
        if (data.length <= 1) {
          setLayout('grid-1');
        } else if (data.length === 2) {
          setLayout('grid-2');
        } else if (data.length <= 4) {
          setLayout('grid-4');
        } else {
          setLayout('grid-9');
        }
      } else {
        addLog('System: Error fetching cameras list from backend.');
      }
    } catch (e) {
      addLog(`System Connection Fail: Failed to reach Express server. ${e.message}`);
    }
  };

  // Add a log entry with timestamp
  const addLog = (text) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    setLogs((prev) => [...prev, { time, text }].slice(-100)); // Capped at last 100 entries
  };

  useEffect(() => {
    addLog('System Initialization: CCTV Dashboard loaded.');
    fetchCameras();
  }, []);

  const handleSaveCamera = async (camData) => {
    try {
      const res = await fetch('/api/cameras', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(camData)
      });

      if (res.ok) {
        const newCam = await res.json();
        addLog(`System: Camera "${newCam.name}" added successfully.`);
        setIsModalOpen(false);
        fetchCameras();
      } else {
        const data = await res.json();
        addLog(`System Error: Failed to add camera. ${data.error || 'Server error'}`);
      }
    } catch (e) {
      addLog(`System Error: Connection failed while adding camera. ${e.message}`);
    }
  };

  const handleDeleteCamera = async (id) => {
    const camera = cameras.find(c => c.id === id);
    if (!camera) return;

    if (!window.confirm(`Are you sure you want to delete camera "${camera.name}"? This stops active streaming.`)) {
      return;
    }

    try {
      const res = await fetch(`/api/cameras/${id}`, {
        method: 'DELETE'
      });

      if (res.ok) {
        addLog(`System: Camera "${camera.name}" configuration deleted.`);
        fetchCameras();
      } else {
        addLog(`System Error: Failed to delete camera.`);
      }
    } catch (e) {
      addLog(`System Error: Connection failed while deleting camera. ${e.message}`);
    }
  };

  const handleClearLogs = () => {
    setLogs([]);
    addLog('Console logs cleared.');
  };

  return (
    <div className="app-container">
      {/* Top Brand & Actions Bar */}
      <header className="dashboard-header">
        <div className="brand">
          <span className="logo-icon">📹</span>
          <div className="brand-text">
            <h1>SentryEye CCTV</h1>
            <p>Hikvision Live Stream Monitor Dashboard</p>
          </div>
        </div>

        <div className="header-actions">
          {cameras.length > 0 && (
            <div className="layout-selector">
              <button 
                className={`layout-btn ${layout === 'grid-1' ? 'active' : ''}`} 
                onClick={() => setLayout('grid-1')}
              >
                1 View
              </button>
              <button 
                className={`layout-btn ${layout === 'grid-2' ? 'active' : ''}`} 
                onClick={() => setLayout('grid-2')}
              >
                2 Split
              </button>
              <button 
                className={`layout-btn ${layout === 'grid-4' ? 'active' : ''}`} 
                onClick={() => setLayout('grid-4')}
              >
                4 Grid
              </button>
              <button 
                className={`layout-btn ${layout === 'grid-9' ? 'active' : ''}`} 
                onClick={() => setLayout('grid-9')}
              >
                9 Grid
              </button>
            </div>
          )}

          <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{marginRight: '2px'}}>
              <line x1="12" y1="5" x2="12" y2="19"></line>
              <line x1="5" y1="12" x2="19" y2="12"></line>
            </svg>
            Add CCTV Stream
          </button>
        </div>
      </header>

      {/* Backend Performance Metrics Dashboard */}
      <StatsPanel activeCount={cameras.length} />

      {/* Main Stream Area */}
      <main className="stream-section">
        {cameras.length === 0 ? (
          <div className="empty-state-panel">
            <div className="empty-icon">🎥</div>
            <h3>No CCTV Cameras Configured</h3>
            <p>
              To get started, add a camera config with its RTSP stream link. We have prepared a demo stream for you, but you can also configure your own Hikvision feeds.
            </p>
            <button className="btn btn-primary" onClick={() => setIsModalOpen(true)}>
              Configure First Stream
            </button>
          </div>
        ) : (
          <div className={`cctv-grid ${layout}`}>
            {cameras.map((camera) => (
              <CameraView
                key={camera.id}
                camera={camera}
                onRemove={handleDeleteCamera}
                onLog={addLog}
              />
            ))}
          </div>
        )}
      </main>

      {/* Terminal Logging Section */}
      <LogView logs={logs} onClear={handleClearLogs} />

      {/* Camera Add Modal overlay */}
      {isModalOpen && (
        <CameraModal 
          onClose={() => setIsModalOpen(false)} 
          onSave={handleSaveCamera} 
        />
      )}
    </div>
  );
};

export default App;

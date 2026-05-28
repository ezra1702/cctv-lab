import React, { useEffect, useState } from 'react';

const StatsPanel = ({ activeCount }) => {
  const [stats, setStats] = useState({
    activeStreamsCount: 0,
    streams: [],
    memory: { rss: '0 MB', heapUsed: '0 MB' },
    uptime: '0 seconds'
  });

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (e) {
      // Fail silently
    }
  };

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 3000);
    return () => clearInterval(interval);
  }, []);

  const formatUptime = (secondsStr) => {
    const totalSeconds = parseInt(secondsStr) || 0;
    const hrs = Math.floor(totalSeconds / 3600);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    
    return [
      hrs > 0 ? `${hrs}h` : null,
      mins > 0 ? `${mins}m` : null,
      `${secs}s`
    ].filter(Boolean).join(' ');
  };

  // Estimate network bandwidth (assume 1 Mbps per active stream transcoding)
  const estimatedBandwidth = (stats.activeStreamsCount * 1.2).toFixed(1);

  return (
    <div className="stats-grid">
      <div className="stat-card">
        <div className="stat-icon-wrapper active-streams">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
            <path d="M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4zM14 16H5V8h9v8z"/>
          </svg>
        </div>
        <div className="stat-info">
          <span className="stat-label">Active Transcoders</span>
          <span className="stat-value">{stats.activeStreamsCount}</span>
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-icon-wrapper memory-rss">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
            <path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/>
          </svg>
        </div>
        <div className="stat-info">
          <span className="stat-label">Memory Allocation (RSS)</span>
          <span className="stat-value">{stats.memory.rss}</span>
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-icon-wrapper bandwidth">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
            <path d="M12 3c-4.97 0-9 4.03-9 9 0 2.12.74 4.07 1.97 5.61L4.35 19.4c-1.49-1.99-2.35-4.48-2.35-7.4 0-6.63 5.37-12 12-12s12 5.37 12 12c0 2.92-.86 5.41-2.35 7.4l-1.62-1.79C20.26 16.07 21 14.12 21 12c0-4.97-4.03-9-9-9zm0 4c-2.76 0-5 2.24-5 5 0 1.25.47 2.4 1.24 3.28L6.8 17c-1.11-1.39-1.8-3.11-1.8-5 0-4.42 3.58-8 8-8s8 3.58 8 8c0 1.89-.69 3.61-1.8 5l-1.44-1.72C18.53 14.4 19 13.25 19 12c0-2.76-2.24-5-5-5zm0 4c-1.1 0-2 .9-2 2 0 .52.21 1 .54 1.35l-1.44 1.72C8.42 15.17 8 13.63 8 12c0-2.21 1.79-4 4-4s4 1.79 4 4c0 1.63-.42 3.17-1.1 4.07l-1.44-1.72c.33-.35.54-.83.54-1.35 0-1.1-.9-2-2-2z"/>
          </svg>
        </div>
        <div className="stat-info">
          <span className="stat-label">Estimated Throughput</span>
          <span className="stat-value">{estimatedBandwidth} Mbps</span>
        </div>
      </div>

      <div className="stat-card">
        <div className="stat-icon-wrapper uptime">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
            <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/>
          </svg>
        </div>
        <div className="stat-info">
          <span className="stat-label">Streaming Uptime</span>
          <span className="stat-value">{formatUptime(stats.uptime)}</span>
        </div>
      </div>
    </div>
  );
};

export default StatsPanel;

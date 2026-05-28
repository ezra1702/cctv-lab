import React, { useEffect, useRef } from 'react';

const LogView = ({ logs, onClear }) => {
  const containerRef = useRef(null);

  useEffect(() => {
    if (containerRef.current) {
      containerRef.current.scrollTop = containerRef.current.scrollHeight;
    }
  }, [logs]);

  return (
    <div className="logs-panel-card">
      <div className="logs-header">
        <div className="logs-title-group">
          <span className="terminal-dot red"></span>
          <span className="terminal-dot yellow"></span>
          <span className="terminal-dot green"></span>
          <h3>Live Activity Console</h3>
        </div>
        <button className="clear-logs-btn" onClick={onClear}>
          Clear Console
        </button>
      </div>
      <div ref={containerRef} className="logs-terminal">
        {logs.length === 0 ? (
          <div className="log-line empty">Console is listening for stream events...</div>
        ) : (
          logs.map((log, index) => {
            let logClass = 'info';
            if (log.text.includes('Error') || log.text.includes('fail') || log.text.includes('error')) {
              logClass = 'error';
            } else if (log.text.includes('established') || log.text.includes('active') || log.text.includes('connected')) {
              logClass = 'success';
            } else if (log.text.includes('Stopping') || log.text.includes('Disconnect')) {
              logClass = 'warning';
            }
            
            return (
              <div key={index} className={`log-line ${logClass}`}>
                <span className="log-timestamp">[{log.time}]</span>
                <span className="log-text">{log.text}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default LogView;

import React, { useState } from 'react';

const CameraModal = ({ onClose, onSave, initialCamera = null }) => {
  const [name, setName] = useState(initialCamera ? initialCamera.name : '');
  const [url, setUrl] = useState(initialCamera ? initialCamera.url : '');
  const [description, setDescription] = useState(initialCamera ? initialCamera.description : '');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) {
      setError('Camera name is required.');
      return;
    }

    if (!url.trim()) {
      setError('Stream URL is required.');
      return;
    }

    if (!url.startsWith('rtsp://') && !url.startsWith('http://') && !url.startsWith('https://')) {
      setError('URL must be a valid RTSP stream (rtsp://...) or a valid HLS stream (http://... or https://...)');
      return;
    }

    onSave({
      name: name.trim(),
      url: url.trim(),
      description: description.trim()
    });
  };

  return (
    <div className="modal-overlay">
      <div className="modal-card">
        <div className="modal-header">
          <h2>{initialCamera ? 'Edit Camera Configuration' : 'Add New CCTV Stream'}</h2>
          <button className="close-btn" onClick={onClose}>&times;</button>
        </div>
        
        <form onSubmit={handleSubmit} className="modal-form">
          {error && <div className="form-error-msg">{error}</div>}
          
          <div className="form-group">
            <label htmlFor="cam-name">Camera Name</label>
            <input
              type="text"
              id="cam-name"
              placeholder="e.g. Front Gate, Living Room, Malang Traffic"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="cam-url">CCTV Stream URL (RTSP or HLS)</label>
            <input
              type="text"
              id="cam-url"
              placeholder="rtsp://... or https://.../stream.m3u8"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              required
            />
            <small className="form-help-text">
              • **RTSP (IP Camera / Hikvision)**: <code>rtsp://&lt;user&gt;:&lt;pass&gt;@&lt;ip&gt;:554/Streaming/Channels/101</code><br />
              • **HLS (Public CCTV)**: <code>https://cctv.malangkota.go.id/cctv-stream/streams/101.m3u8</code> (Auto-proxied to bypass access blocks)
            </small>
          </div>

          <div className="form-group">
            <label htmlFor="cam-desc">Description / Notes</label>
            <textarea
              id="cam-desc"
              rows="3"
              placeholder="Provide a location or notes (e.g. 'Covers main gate driveway, runs 25fps')"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {initialCamera ? 'Save Changes' : 'Add Camera'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CameraModal;

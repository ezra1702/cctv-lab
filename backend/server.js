import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import cors from 'cors';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import ffmpeg from 'fluent-ffmpeg';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import { Readable } from 'stream';

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CAMERAS_FILE = path.join(__dirname, 'cameras.json');

const app = express();
app.use(cors());
app.use(express.json());

const server = createServer(app);
const wss = new WebSocketServer({ noServer: true });

const activeStreams = new Map();

function loadCameras() {
  try {
    if (!fs.existsSync(CAMERAS_FILE)) {
      fs.writeFileSync(CAMERAS_FILE, JSON.stringify([], null, 2));
      return [];
    }
    const data = fs.readFileSync(CAMERAS_FILE, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error('Error reading cameras file:', err);
    return [];
  }
}

function saveCameras(cameras) {
  try {
    fs.writeFileSync(CAMERAS_FILE, JSON.stringify(cameras, null, 2));
  } catch (err) {
    console.error('Error writing cameras file:', err);
  }
}

app.get('/api/cameras', (req, res) => {
  res.json(loadCameras());
});

app.post('/api/cameras', (req, res) => {
  const { name, url, description } = req.body;
  if (!name || !url) {
    return res.status(400).json({ error: 'Name and RTSP URL are required' });
  }

  const cameras = loadCameras();
  const newCamera = {
    id: `cam-${Date.now()}`,
    name,
    url,
    description: description || ''
  };
  
  cameras.push(newCamera);
  saveCameras(cameras);
  res.status(201).json(newCamera);
});

app.put('/api/cameras/:id', (req, res) => {
  const { id } = req.params;
  const { name, url, description } = req.body;
  
  const cameras = loadCameras();
  const index = cameras.findIndex(c => c.id === id);
  
  if (index === -1) {
    return res.status(404).json({ error: 'Camera not found' });
  }

  cameras[index] = {
    ...cameras[index],
    name: name || cameras[index].name,
    url: url || cameras[index].url,
    description: description !== undefined ? description : cameras[index].description
  };

  saveCameras(cameras);
  res.json(cameras[index]);
});

app.delete('/api/cameras/:id', (req, res) => {
  const { id } = req.params;
  const cameras = loadCameras();
  const filtered = cameras.filter(c => c.id !== id);
  
  if (cameras.length === filtered.length) {
    return res.status(404).json({ error: 'Camera not found' });
  }

  stopStream(id);

  saveCameras(filtered);
  res.json({ message: 'Camera deleted successfully' });
});

let cachedCookies = '';

async function refreshSessionCookies() {
  try {
    console.log('[Proxy] Refreshing Malang CCTV session cookies...');
    const response = await fetch('https://cctv.malangkota.go.id/sebaran-cctv', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
      }
    });

    const setCookies = response.headers.getSetCookie ? response.headers.getSetCookie() : [];
    if (setCookies && setCookies.length > 0) {
      cachedCookies = setCookies.map(c => c.split(';')[0]).join('; ');
    } else {
      const rawCookie = response.headers.get('set-cookie');
      if (rawCookie) {
        cachedCookies = rawCookie.split(';')[0];
      }
    }
    console.log('[Proxy] Obtained cookies:', cachedCookies);
  } catch (err) {
    console.error('[Proxy] Failed to refresh session cookies:', err.message);
  }
}

app.get('/api/proxy-stream/*', async (req, res) => {
  const subPath = req.params[0];
  if (!subPath) {
    return res.status(400).send('Stream path parameter is required.');
  }

  const targetUrl = `https://cctv.malangkota.go.id/cctv-stream/streams/${subPath}`;

  const fetchWithAuth = async (retry = true) => {
    if (!cachedCookies) {
      await refreshSessionCookies();
    }

    try {
      const response = await fetch(targetUrl, {
        headers: {
          'Referer': 'https://cctv.malangkota.go.id/sebaran-cctv',
          'Origin': 'https://cctv.malangkota.go.id',
          'Cookie': cachedCookies,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });

      if (response.status === 403 && retry) {
        console.warn(`[Proxy] 403 Forbidden on ${subPath}. Retrying with fresh cookies...`);
        await refreshSessionCookies();
        return await fetchWithAuth(false);
      }

      return response;
    } catch (err) {
      if (retry) {
        console.warn(`[Proxy] Fetch failed on ${subPath}. Retrying with fresh cookies...`);
        await refreshSessionCookies();
        return await fetchWithAuth(false);
      }
      throw err;
    }
  };

  try {
    const response = await fetchWithAuth();

    if (!response.ok) {
      console.error(`[Proxy] Failed to fetch from target ${subPath}: ${response.status} ${response.statusText}`);
      return res.status(response.status).send(`Failed to fetch from target: ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type');
    if (contentType) {
      res.setHeader('Content-Type', contentType);
    }
    
    res.setHeader('Access-Control-Allow-Origin', '*');

    if (response.body) {
      Readable.fromWeb(response.body).pipe(res);
    } else {
      res.end();
    }
  } catch (error) {
    console.error('[Proxy] Error fetching from Malang CCTV:', error);
    res.status(500).send('Proxy error: ' + error.message);
  }
});

app.get('/api/stats', (req, res) => {
  const mem = process.memoryUsage();
  const streams = Array.from(activeStreams.entries()).map(([id, info]) => ({
    id,
    viewers: info.clients.size
  }));

  res.json({
    activeStreamsCount: activeStreams.size,
    streams,
    memory: {
      rss: Math.round(mem.rss / 1024 / 1024) + ' MB',
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024) + ' MB'
    },
    uptime: Math.round(process.uptime()) + ' seconds'
  });
});

function startStream(cameraId, cameraUrl) {
  if (activeStreams.has(cameraId)) {
    return activeStreams.get(cameraId);
  }

  console.log(`[StreamServer] Starting new stream transcoder for: ${cameraId} (${cameraUrl})`);
  const clients = new Set();

  const ffmpegProcess = ffmpeg(cameraUrl)
    .addInputOption('-rtsp_transport', 'tcp')
    .on('start', () => {
      console.log(`[FFmpeg] Started transcoding process for camera ${cameraId}`);
    })
    .on('stderr', (line) => {
      if (line.toLowerCase().includes('error') || line.toLowerCase().includes('warning')) {
        console.warn(`[FFmpeg ${cameraId}] ${line.trim()}`);
      }
    })
    .on('error', (err) => {
      console.error(`[FFmpeg ${cameraId}] Error: ${err.message}`);
      broadcastToClients(clients, JSON.stringify({ type: 'error', message: err.message }));
      stopStream(cameraId);
    })
    .on('end', () => {
      console.log(`[FFmpeg ${cameraId}] Process finished.`);
      stopStream(cameraId);
    })
    .outputFormat('mpegts')
    .videoCodec('mpeg1video')
    .addOutputOption('-b:v', '1000k') 
    .addOutputOption('-r', '25')    
    .addOutputOption('-bf', '0')      
    .addOutputOption('-vf', 'scale=960:-2')
    .noAudio(); 

  const stream = ffmpegProcess.pipe();
  
  stream.on('data', (chunk) => {
    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(chunk, { binary: true });
      }
    });
  });

  const streamInfo = { ffmpegProcess, clients, stream };
  activeStreams.set(cameraId, streamInfo);
  return streamInfo;
}

function stopStream(cameraId) {
  const info = activeStreams.get(cameraId);
  if (!info) return;

  console.log(`[StreamServer] Stopping stream transcoder for camera: ${cameraId}`);
  
  info.clients.forEach(client => {
    try {
      client.close();
    } catch (e) {}
  });

  try {
    info.ffmpegProcess.kill('SIGKILL');
  } catch (e) {
    console.error(`[StreamServer] Error killing ffmpeg process for ${cameraId}:`, e.message);
  }

  activeStreams.delete(cameraId);
}

function broadcastToClients(clients, message) {
  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url, `http://${request.headers.host}`);
  const match = url.pathname.match(/^\/stream\/(cam-\w+|demo-camera)$/);

  if (match) {
    const cameraId = match[1];
    const cameras = loadCameras();
    const camera = cameras.find(c => c.id === cameraId);

    if (!camera) {
      console.warn(`[Upgrade] Connection rejected. Camera ID ${cameraId} not found.`);
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, camera);
    });
  } else {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
  }
});

wss.on('connection', (ws, request, camera) => {
  const cameraId = camera.id;
  console.log(`[WebSocket] Client connected for stream: ${cameraId}`);

  const streamInfo = startStream(cameraId, camera.url);
  streamInfo.clients.add(ws);

  ws.send(JSON.stringify({ type: 'status', status: 'connected', camera: camera.name }));

  ws.on('close', () => {
    console.log(`[WebSocket] Client disconnected from stream: ${cameraId}`);
    const info = activeStreams.get(cameraId);
    if (info) {
      info.clients.delete(ws);
      
  
      if (info.clients.size === 0) {
        console.log(`[StreamServer] No clients remaining. Initiating teardown for: ${cameraId}`);
        stopStream(cameraId);
      }
    }
  });

  ws.on('error', (err) => {
    console.error(`[WebSocket] Client error for ${cameraId}:`, err.message);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(``);
  console.log(` RTSP & HLS CCTV Web Streaming Server Active`);
  console.log(` HTTP API & Websocket Server listening on port ${PORT}`);
  console.log(``);
});

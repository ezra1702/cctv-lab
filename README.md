# SentryEye CCTV - RTSP & HLS Web Streaming Dashboard

A premium, modern web dashboard for monitoring CCTV cameras. It decodes RTSP streams (compatible with Hikvision, Dahua, and general IP cameras) and HLS streams. RTSP feeds are transcoded on-the-fly to MPEG1 using FFmpeg and broadcasted via WebSockets for low-latency browser rendering (using JSMpeg).

---

## Key Features

*   **Low Latency Streaming:** Direct RTSP transcoding using FFmpeg to MPEG-1 TS, sent to the browser via WebSockets.
*   **HLS Stream Support:** Embedded HLS viewer with a built-in proxy server to bypass referrer and CORS protections (specifically optimized for Malang City CCTV feeds).
*   **Flexible Grid Layouts:** Choose between Single View, 2-Split, 4-Grid, or 9-Grid depending on your stream count.
*   **Interactive Control Bar:** Live status indicators, stream resolution, real-time FPS display, and a full-screen toggle.
*   **Live Snapshots:** Capture and download screenshots of any active CCTV feed instantly.
*   **Performance Metrics Panel:** Real-time backend performance metrics, showing active stream counts, server uptime, and memory usage.

---

## Prerequisites

Before running the application, ensure you have:
*   [Node.js](https://nodejs.org/) installed (v18 or higher recommended).
*   *Note: FFmpeg is handled automatically by the project via `@ffmpeg-installer/ffmpeg`.*

---

## Setup & Installation

Follow these steps to run the application locally:

### 1. Start the Backend Server
The backend handles RTSP transcoding and API requests.

```bash
# Navigate to the backend folder
cd backend

# Install dependencies
npm install

# Start the server (runs on http://localhost:5000)
npm start
```

### 2. Start the Frontend Dashboard
The frontend is built with React, Vite, and CSS.

```bash
# Navigate to the frontend folder (open a new terminal/command prompt)
cd ../frontend

# Install dependencies
npm install

# Start the development server (runs on http://localhost:3000)
npm run dev
```

Open your browser and navigate to **`http://localhost:3000`** to view the dashboard.

---

## How to Share Your Dashboard

You can share your local dashboard with others using one of the following methods:

### Method A: Share via Local Wi-Fi Network (LAN)
If other devices (like smartphones, tablets, or other laptops) are connected to the **same Wi-Fi/router** as your host computer:

1.  Find the **Local IP Address** of your computer:
    *   **Windows (Command Prompt):** Run `ipconfig` and look for the `IPv4 Address` (e.g., `192.168.1.15`).
    *   **macOS / Linux (Terminal):** Run `ifconfig` or `ip a`.
2.  On the other device's browser, open:
    ```text
    http://<YOUR_LOCAL_IP>:3000
    ```
    *(e.g., `http://192.168.1.15:3000`)*

---

### Method B: Share via the Public Internet (Using ngrok)
If you want to share the dashboard with someone outside your network, you can expose your local port `3000` securely.

1.  **Install ngrok:**
    *   **Windows:** Run `winget install ngrok.ngrok` (in Command Prompt/PowerShell) or download it from [ngrok.com](https://ngrok.com/).
    *   **macOS:** Run `brew install ngrok/ngrok/ngrok`.
2.  **Authenticate your agent:**
    Run the command with your personal authtoken (retrieve it from your ngrok dashboard):
    ```bash
    ngrok config add-authtoken <YOUR_AUTHTOKEN>
    ```
3.  **Start the tunnel:**
    Expose your local frontend server (running on port `3000`):
    ```bash
    ngrok http 3000
    ```
4.  Copy the secure forwarding URL (e.g., `https://xxxx.ngrok-free.dev`) generated in your terminal and share it!

---

##  Technology Stack

*   **Frontend:** React (Vite), JSMpeg, Vanilla CSS (Glassmorphism design system)
*   **Backend:** Node.js, Express, WebSocket (`ws`), Fluent-FFmpeg

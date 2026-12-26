# ASCII Hacker Studio

A Vite-based browser app that converts an uploaded video into animated ASCII art, adds a soft green scan-reveal intro, and records the result with the source video's audio track.

## Features

- Upload a local video file
- Adjustable ASCII detail (character columns)
- Adjustable hacker-style intro duration
- Optional green terminal texture
- Original audio captured alongside the canvas video
- Browser-side processing: the source video is not uploaded to a backend
- Deployable as a static site on Vercel

## Run locally

Requirements: Node.js 18+

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Deploy to GitHub and Vercel

1. Create a GitHub repository.
2. Upload the contents of this project (keep `package.json`, `index.html`, and `src/` at the repository root).
3. In Vercel, choose **Add New → Project** and import the repository.
4. Vercel should detect Vite automatically. Use:
   - Build command: `npm run build`
   - Output directory: `dist`
   - Install command: `npm install`
5. Deploy.

No environment variables or backend are required.

## Audio and export format

The app captures the canvas video stream and adds the original video's audio track using the browser's media capture APIs. This keeps audio and video together in one recording. For reliable browser support, the export is WebM, not guaranteed MP4. Use a current version of Chrome or Edge for the best experience.

Some browsers block audio capture from local video elements or do not support MediaRecorder. In that case, the app displays an error instead of silently producing a video without sound.

## Performance notes

ASCII rendering is CPU-intensive. Higher column counts and long/high-resolution source videos require more processing. For smoother results, close other heavy tabs and start with a shorter clip. Processing happens in real time, so a 30-second source video takes approximately 30 seconds plus the intro to record.

## Project structure

```text
ascii-hacker-studio/
├── index.html
├── package.json
├── README.md
└── src/
    ├── main.js
    └── style.css
```

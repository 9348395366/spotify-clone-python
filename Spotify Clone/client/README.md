# Lets Nacho - React client

This is a Vite + React frontend that talks to the existing Flask backend in the parent folder.

Quick start:

1. From the `client` folder, install deps:

   npm install

2. Start Flask (in project root):

   python app.py

3. Start React dev server (in `client`):

   npm run dev

Vite dev server proxies API requests to `http://localhost:5000` (see `vite.config.js`).

# Zenith TerrainForge

**Zenith TerrainForge** is a professional, high-performance desktop workstation for generating 3D terrain, dense point clouds, and geospatial Gaussian splat models from satellite and aerial optical imagery.

Built with **Tauri v2**, **React 19**, **TypeScript**, **Tailwind CSS**, **Zustand**, and **Three.js WebGL2**.

---

## Key Features

- **Monochrome CAD/Desktop Aesthetic**: Minimal dark palette, high information density, custom desktop titlebar with native window controls.
- **Satellite Image Ingestion**: Drag & drop support for GeoTIFF, PNG, JPEG, and WEBP tiles up to 4096×4096 with instant built-in satellite demo presets.
- **Interactive Split-View Inspection**: Seamless comparative slider between original optical imagery and AI-estimated dense depth maps.
- **Multi-Model Pipeline**:
  - `Depth Anything V3` (SOTA Foundation Monocular Depth with Small & Large variants)
  - `Depth Anything V2` (High Robustness Generalist Depth)
  - `ZoeDepth Metric` (Metric Elevation Estimation in Meters)
  - `GeoDepth Aerial` (Fine-tuned European Space Agency & USGS LiDAR)
  - `Lotus 2 Depth` (Dense Surface Normal and Crevice Reconstruction)
- **Three 3D Visualization Modes**:
  - **3D Terrain Viewer**: Displaced elevation mesh textured with satellite imagery, wireframe overlay, relief vertical scaling, STL base floor thickness sliders, and directional sun lighting.
  - **Point Cloud Viewer**: Real-time 3D point cloud with elevation colormaps (Viridis/Turbo), RGB satellite texture, and point density subsampling.
  - **Geo Splatting Viewer**: 3D Gaussian Splat particle rasterizer with ellipsoidal splat scales and quality settings.
- **Batch Processing Queue**: Collapsible drawer for queueing and sequentially reconstructing multiple aerial tiles.
- **Multi-Format Export**: Native Tauri filesystem or download export for OBJ, GLTF, GLB, STL, PLY, XYZ, and SPLAT.
- **System Telemetry Panel**: Live hardware monitoring for GPU (NVIDIA RTX / CUDA), CPU, RAM, VRAM, and inference backend.

---

## Desktop Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Space` / `Enter` | Run 3D Terrain Generation |
| `R` | Reset 3D Viewport Camera |
| `G` | Toggle Reference Ground Grid |
| `W` | Toggle Wireframe Overlay |
| `L` | Toggle Directional Sun Lighting |
| `P` | Toggle Perspective / Orthographic Camera |
| `F` | Toggle Viewport Fullscreen |
| `Left Click + Drag` | Orbit 3D Camera |
| `Right Click + Drag` | Pan Viewport |
| `Scroll Wheel` | Zoom In / Out |
| `Ctrl + E` | Open Export Dialog |

---

## Running the Application

### Frontend Development (Vite Dev Server)
```bash
pnpm dev
```
Open `http://localhost:1420` in any modern browser.

### Native Desktop Mode (Tauri)
```bash
pnpm tauri dev
```

### Production Build
```bash
pnpm build
```

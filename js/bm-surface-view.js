/* Interactive, Gamma-centred band surfaces. All assets load as classic scripts. */
(function (root) {
  'use strict';
  class BMSurfaceView {
    constructor(container, canvas, overlay) {
      this.container = container; this.canvas = canvas; this.overlay = overlay;
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: false });
      this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      this.renderer.localClippingEnabled = true;
      this.scene = new THREE.Scene();
      this.camera = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 100);
      this.camera.up.set(0, 0, 1);
      this.scene.add(new THREE.AmbientLight(0xffffff, 1.5));
      const light = new THREE.DirectionalLight(0xffffff, 2.2); light.position.set(-3, -4, 6); this.scene.add(light);
      const back = new THREE.DirectionalLight(0xffffff, 0.8); back.position.set(2, 3, -2); this.scene.add(back);
      this.group = new THREE.Group(); this.scene.add(this.group);
      this.azimuth = -0.8; this.elevation = 0.45; this.zoom = 1; this.labels = []; this.pointers = new Map();
      this.canvas.addEventListener('pointerdown', event => {
        this.canvas.focus(); this.canvas.setPointerCapture(event.pointerId);
        this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      });
      this.canvas.addEventListener('pointermove', event => {
        const previous = this.pointers.get(event.pointerId); if (!previous) return;
        if (this.pointers.size === 1) {
          this.azimuth -= (event.clientX - previous.x) * 0.009;
          this.elevation = Math.max(0.04, Math.min(Math.PI / 2 - 0.001, this.elevation + (event.clientY - previous.y) * 0.008));
        } else {
          const other = [...this.pointers.entries()].find(([id]) => id !== event.pointerId)[1];
          const before = Math.hypot(previous.x - other.x, previous.y - other.y), after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
          if (before > 4) this.zoom = Math.max(0.65, Math.min(2.4, this.zoom * after / before));
        }
        this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY }); this.render();
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) this.canvas.addEventListener(type, event => this.pointers.delete(event.pointerId));
      this.canvas.addEventListener('wheel', event => { event.preventDefault(); this.zoom = Math.max(0.65, Math.min(2.4, this.zoom * Math.exp(-event.deltaY * 0.001))); this.render(); }, { passive: false });
      this.canvas.addEventListener('keydown', event => {
        const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-', '=', 'Home'];
        if (!keys.includes(event.key)) return; event.preventDefault();
        if (event.key === 'Home') { this.setView('oblique'); return; }
        if (event.key === 'ArrowLeft') this.azimuth += 0.12;
        if (event.key === 'ArrowRight') this.azimuth -= 0.12;
        if (event.key === 'ArrowUp') this.elevation += 0.08;
        if (event.key === 'ArrowDown') this.elevation -= 0.08;
        if (event.key === '+' || event.key === '=') this.zoom *= 1.1;
        if (event.key === '-') this.zoom /= 1.1;
        this.elevation = Math.max(0.04, Math.min(Math.PI / 2 - 0.001, this.elevation));
        this.zoom = Math.max(0.65, Math.min(2.4, this.zoom)); this.render();
      });
      this.canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.lost = true; });
      this.canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.update(this.data, this.settings); });
      new ResizeObserver(() => this.render()).observe(container);
    }
    setView(view) {
      this.zoom = 1;
      if (view === 'top') { this.azimuth = -Math.PI / 2; this.elevation = Math.PI / 2 - 0.001; }
      else if (view === 'side') { this.azimuth = -Math.PI / 2; this.elevation = 0.04; }
      else { this.azimuth = -0.8; this.elevation = 0.45; }
      this.render();
    }
    clear() {
      this.group.traverse(object => { object.geometry?.dispose(); if (object.material) object.material.dispose(); });
      this.group.clear(); this.labels = [];
    }
    line(points, color, dashed = false) {
      const geometry = new THREE.BufferGeometry().setFromPoints(points.map(p => new THREE.Vector3(...p)));
      const material = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.045, gapSize: 0.04 }) : new THREE.LineBasicMaterial({ color });
      const object = new THREE.Line(geometry, material); if (dashed) object.computeLineDistances(); this.group.add(object);
    }
    label(text, position, align = 'center') { this.labels.push({ text, position: new THREE.Vector3(...position), align }); }
    update(data, settings) {
      if (!data) return;
      this.data = data; this.settings = settings; this.clear();
      const dark = document.documentElement.classList.contains('theme-dark'), ink = dark ? '#c9d9d5' : '#41534f';
      const grid = dark ? '#49615a' : '#bccbc6';
      const indices = settings.bands.filter(b => b.visible).map(b => b.index);
      let max = 1;
      for (const row of data.energies) for (const index of indices) max = Math.max(max, Math.abs(row[index]));
      this.bound = settings.window === 'auto' ? max * 1.08 : Number(settings.window);
      const h = 1.15 * settings.stretch, scale = h / this.bound;
      this.halfHeight = h;
      const clipping = [new THREE.Plane(new THREE.Vector3(0, 0, -1), h), new THREE.Plane(new THREE.Vector3(0, 0, 1), h)];
      for (const band of settings.bands) {
        if (!band.visible) continue;
        const coordinates = new Float32Array(data.mesh.points.length * 3);
        data.mesh.points.forEach((point, i) => { coordinates[3 * i] = point.x; coordinates[3 * i + 1] = point.y; coordinates[3 * i + 2] = data.energies[i][band.index] * scale; });
        const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(coordinates, 3));
        geometry.setIndex(data.mesh.triangles); geometry.computeVertexNormals();
        const material = new THREE.MeshPhongMaterial({ color: band.color, side: THREE.DoubleSide, shininess: 28,
          transparent: settings.opacity < 1, opacity: settings.opacity, depthWrite: settings.opacity === 1, clippingPlanes: clipping, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
        const mesh = new THREE.Mesh(geometry, material); this.group.add(mesh);
        if (settings.wireframe) {
          const edges = new THREE.WireframeGeometry(geometry);
          this.group.add(new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: band.color, transparent: true, opacity: 0.4, clippingPlanes: clipping })));
        }
      }
      const corners = data.mesh.corners, floor = -h - 0.12;
      const hex = z => [...corners, corners[0]].map(p => [p.x, p.y, z]);
      this.line(hex(floor), ink); this.line(hex(0), grid, true);
      for (let i = 0; i < corners.length; i++) {
        const p = corners[i]; this.line([[p.x, p.y, floor], [p.x, p.y, h]], grid, true);
        this.label(i % 2 === 0 ? 'Kₘ' : 'K′ₘ', [p.x * 1.13, p.y * 1.13, floor]);
      }
      this.label('Γₘ', [0, 0, floor]);
      this.line([[0, 0, floor], [1.25, 0, floor]], ink); this.label('kₓ / kθ', [1.34, 0, floor]);
      this.line([[0, 0, floor], [0, 1.27, floor]], ink); this.label('kᵧ / kθ', [0, 1.4, floor]);
      const zx = -1.17, zy = -0.88;
      this.line([[zx, zy, -h], [zx, zy, h + 0.08]], ink);
      for (const fraction of [-1, -0.5, 0, 0.5, 1]) {
        const z = h * fraction; this.line([[zx - 0.035, zy, z], [zx + 0.035, zy, z]], ink);
        this.label(Number((this.bound * fraction).toPrecision(3)).toString(), [zx - 0.08, zy, z], 'right');
      }
      this.label('E − Eᴅ (meV)', [zx, zy, h + 0.25]); this.render();
    }
    render() {
      if (this.lost) return;
      const width = Math.max(240, this.container.clientWidth), height = this.container.clientHeight;
      if (!height) return;
      this.renderer.setSize(width, height, false);
      const dark = document.documentElement.classList.contains('theme-dark');
      this.scene.background = new THREE.Color(dark ? '#1d2925' : '#f7faf8');
      const aspect = width / height, extent = Math.max(2.25, 2.5 / aspect, (this.halfHeight || 1.2) + 0.75) / this.zoom;
      this.camera.left = -extent * aspect; this.camera.right = extent * aspect; this.camera.top = extent; this.camera.bottom = -extent;
      this.camera.position.set(8 * Math.cos(this.elevation) * Math.cos(this.azimuth), 8 * Math.cos(this.elevation) * Math.sin(this.azimuth), 8 * Math.sin(this.elevation));
      this.camera.lookAt(0, 0, 0); this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
      this.renderer.render(this.scene, this.camera);
      const ratio = Math.min(devicePixelRatio || 1, 2);
      this.overlay.width = Math.round(width * ratio); this.overlay.height = Math.round(height * ratio);
      const ctx = this.overlay.getContext('2d'); ctx.scale(ratio, ratio); ctx.font = `${width < 450 ? 11 : 12}px system-ui, sans-serif`; ctx.textBaseline = 'middle';
      for (const label of this.labels) {
        const p = label.position.clone().project(this.camera), x = (p.x + 1) * width / 2, y = (1 - p.y) * height / 2;
        ctx.textAlign = label.align; ctx.lineWidth = 4; ctx.strokeStyle = dark ? '#1d2925' : '#f7faf8'; ctx.strokeText(label.text, x, y);
        ctx.fillStyle = dark ? '#e2eee9' : '#243b32'; ctx.fillText(label.text, x, y);
      }
    }
    snapshot() {
      this.render(); const canvas = document.createElement('canvas'); canvas.width = this.canvas.width; canvas.height = this.canvas.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(this.canvas, 0, 0); ctx.drawImage(this.overlay, 0, 0, canvas.width, canvas.height); return canvas;
    }
  }
  root.BMSurfaceView = BMSurfaceView;
})(globalThis);

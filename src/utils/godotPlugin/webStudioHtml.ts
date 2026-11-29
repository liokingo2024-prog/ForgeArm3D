export const WEB_STUDIO_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ForgeArm Studio — Godot 4.7 Character &amp; Weapon Pipeline</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #0b0d12;
      --surface: #12161f;
      --surface-alt: #161b26;
      --surface-hover: #1b2230;
      --border: #1e2532;
      --border-strong: #2b3547;
      --text: #eef1f7;
      --muted: #8b95a8;
      --dim: #5e687c;
      --accent: #f59e0b;
      --accent-hover: #fbbf24;
      --accent-tint: rgba(245, 158, 11, 0.11);
      --ok: #22c55e;
      --ok-tint: rgba(34, 197, 94, 0.12);
      --err: #ef4444;
      --err-tint: rgba(239, 68, 68, 0.12);
      --radius: 10px;
      --font-sans: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      background: var(--bg);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 14px;
      line-height: 1.5;
      min-height: 100vh;
      -webkit-font-smoothing: antialiased;
    }

    .app-shell {
      max-width: 1180px;
      margin: 0 auto;
      padding: 20px 24px 56px;
    }

    /* Header */
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 20px;
      flex-wrap: wrap;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-mark {
      width: 34px;
      height: 34px;
      border-radius: 8px;
      background: var(--accent-tint);
      border: 1px solid rgba(245, 158, 11, 0.35);
      display: grid;
      place-items: center;
      color: var(--accent);
      font-weight: 700;
      font-size: 13px;
      font-family: var(--font-mono);
    }
    .brand-title {
      font-size: 16px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .brand-sub {
      font-size: 12px;
      color: var(--muted);
    }
    .conn-bar {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      color: var(--muted);
      font-family: var(--font-mono);
    }
    .conn-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--accent);
    }
    .conn-dot.live { background: var(--ok); }
    .conn-dot.off { background: var(--err); }

    /* 3-Job Stepper */
    .stepper {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 12px;
      margin-bottom: 24px;
    }
    @media (max-width: 840px) {
      .stepper { grid-template-columns: 1fr; }
    }
    .step-btn {
      text-align: left;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 14px 16px;
      cursor: pointer;
      color: var(--text);
      display: flex;
      align-items: flex-start;
      gap: 12px;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .step-btn:hover {
      background: var(--surface-alt);
      border-color: var(--border-strong);
    }
    .step-btn.active {
      border-color: var(--accent);
      background: linear-gradient(180deg, rgba(245, 158, 11, 0.08) 0%, var(--surface) 100%);
    }
    .step-num {
      width: 26px;
      height: 26px;
      border-radius: 7px;
      background: var(--surface-alt);
      border: 1px solid var(--border-strong);
      display: grid;
      place-items: center;
      font-family: var(--font-mono);
      font-size: 12px;
      font-weight: 600;
      color: var(--muted);
      flex-shrink: 0;
      margin-top: 1px;
    }
    .step-btn.active .step-num {
      background: var(--accent);
      border-color: var(--accent);
      color: #0b0d12;
    }
    .step-btn.done .step-num {
      background: var(--ok-tint);
      border-color: rgba(34, 197, 94, 0.45);
      color: var(--ok);
    }
    .step-title {
      font-size: 13.5px;
      font-weight: 600;
      margin-bottom: 2px;
    }
    .step-desc {
      font-size: 12px;
      color: var(--muted);
      line-height: 1.35;
    }
    .step-meta {
      margin-top: 5px;
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--accent);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 260px;
    }
    .step-btn.done .step-meta { color: var(--ok); }

    /* Workspace Split */
    .workspace {
      display: grid;
      grid-template-columns: minmax(0, 1fr) 336px;
      gap: 20px;
      align-items: start;
    }
    @media (max-width: 980px) {
      .workspace { grid-template-columns: 1fr; }
    }
    .job-panel { display: none; }
    .job-panel.active { display: block; }

    /* Cards & Sections */
    .section {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 18px 20px;
      margin-bottom: 16px;
    }
    .sec-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
      flex-wrap: wrap;
    }
    .sec-title {
      font-size: 14px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }
    .sec-sub {
      font-size: 12px;
      color: var(--muted);
    }

    .grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px;
    }
    .grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 680px) {
      .grid-2, .grid-3 { grid-template-columns: 1fr; }
    }

    /* Form Controls */
    label.field-label {
      display: block;
      font-size: 11.5px;
      font-weight: 600;
      color: var(--muted);
      margin-bottom: 6px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    input[type="text"],
    input[type="number"],
    select {
      width: 100%;
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border-strong);
      border-radius: 8px;
      padding: 8px 11px;
      font-size: 13px;
      font-family: var(--font-sans);
      outline: none;
      transition: border-color 0.15s ease;
    }
    input[type="text"].mono,
    .mono {
      font-family: var(--font-mono);
      font-size: 12px;
    }
    input:focus, select:focus {
      border-color: var(--accent);
    }

    /* Dropzones */
    .dropzone {
      border: 1.5px dashed var(--border-strong);
      border-radius: var(--radius);
      background: rgba(11, 13, 18, 0.55);
      padding: 18px 16px;
      text-align: center;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      min-height: 96px;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .dropzone:hover, .dropzone.drag {
      border-color: var(--accent);
      background: var(--accent-tint);
    }
    .dropzone strong {
      display: block;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 3px;
    }
    .dropzone span {
      font-size: 12px;
      color: var(--muted);
    }

    /* Buttons */
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      border-radius: 8px;
      border: 1px solid var(--border-strong);
      background: var(--surface-alt);
      color: var(--text);
      font-family: var(--font-sans);
      font-size: 13px;
      font-weight: 600;
      padding: 8px 14px;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
      white-space: nowrap;
    }
    .btn:hover:not(:disabled) {
      background: var(--surface-hover);
      border-color: #3a465c;
    }
    .btn:disabled {
      opacity: 0.48;
      cursor: not-allowed;
    }
    .btn-primary {
      background: var(--accent);
      border-color: var(--accent);
      color: #0b0d12;
      width: 100%;
      padding: 11px 16px;
      font-size: 13.5px;
    }
    .btn-primary:hover:not(:disabled) {
      background: var(--accent-hover);
      border-color: var(--accent-hover);
    }
    .btn-next {
      background: var(--ok-tint);
      border-color: rgba(34, 197, 94, 0.45);
      color: #86efac;
      width: 100%;
      margin-top: 8px;
    }
    .btn-sm {
      padding: 5px 10px;
      font-size: 12px;
    }
    .btn-ghost {
      background: transparent;
      border-color: transparent;
      color: var(--muted);
      padding: 4px 8px;
    }
    .btn-ghost:hover:not(:disabled) {
      color: var(--text);
      background: var(--surface-hover);
    }

    /* Preset Grid */
    .preset-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    @media (max-width: 720px) {
      .preset-grid { grid-template-columns: 1fr; }
    }
    .preset-card {
      text-align: left;
      background: var(--bg);
      border: 1px solid var(--border-strong);
      border-radius: 8px;
      padding: 11px 13px;
      cursor: pointer;
      color: var(--text);
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .preset-card:hover { background: var(--surface-alt); }
    .preset-card.active {
      border-color: var(--accent);
      background: var(--accent-tint);
    }
    .preset-name {
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 2px;
    }
    .preset-meta {
      font-size: 11.5px;
      color: var(--muted);
      line-height: 1.35;
    }

    /* Radio & Check Tiles */
    .choice-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    @media (max-width: 680px) {
      .choice-grid { grid-template-columns: 1fr; }
    }
    .choice-tile {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      background: var(--bg);
      border: 1px solid var(--border-strong);
      border-radius: 8px;
      padding: 10px 12px;
      cursor: pointer;
    }
    .choice-tile.selected {
      border-color: var(--accent);
      background: var(--accent-tint);
    }
    .choice-tile input {
      margin-top: 3px;
      accent-color: var(--accent);
    }
    .choice-title { font-size: 12.5px; font-weight: 600; }
    .choice-desc { font-size: 11.5px; color: var(--muted); margin-top: 1px; }

    .toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 9px 0;
      border-bottom: 1px solid var(--border);
    }
    .toggle-row:last-child { border-bottom: none; padding-bottom: 0; }
    .toggle-row:first-child { padding-top: 0; }
    .toggle-title { font-size: 13px; font-weight: 500; }
    .toggle-sub { font-size: 11.5px; color: var(--muted); }
    input[type="checkbox"] {
      width: 16px;
      height: 16px;
      accent-color: var(--accent);
      cursor: pointer;
      flex-shrink: 0;
    }

    /* Lists & Tables */
    .file-list {
      margin-top: 10px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--bg);
      max-height: 190px;
      overflow-y: auto;
    }
    .file-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 7px 11px;
      border-bottom: 1px solid var(--border);
      font-family: var(--font-mono);
      font-size: 11.5px;
    }
    .file-item:last-child { border-bottom: none; }

    .table-wrap {
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      background: var(--bg);
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 12.5px;
    }
    th {
      text-align: left;
      padding: 8px 11px;
      font-size: 11px;
      font-weight: 600;
      color: var(--muted);
      text-transform: uppercase;
      letter-spacing: 0.04em;
      background: var(--surface-alt);
      border-bottom: 1px solid var(--border);
    }
    td {
      padding: 7px 11px;
      border-bottom: 1px solid var(--border);
      vertical-align: middle;
    }
    tr:last-child td { border-bottom: none; }
    .slot-cat {
      font-size: 11px;
      color: var(--muted);
      font-family: var(--font-mono);
    }
    .key-bind-btn {
      font-family: var(--font-mono);
      font-size: 11.5px;
      background: var(--surface-alt);
      color: var(--text);
      border: 1px solid var(--border-strong);
      border-radius: 6px;
      padding: 4px 10px;
      cursor: pointer;
    }
    .key-bind-btn.listening {
      border-color: var(--accent);
      background: var(--accent-tint);
      color: var(--accent);
    }

    /* Sticky Right Action Rail */
    .rail {
      position: sticky;
      top: 16px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 18px;
    }
    .rail-head {
      font-size: 13.5px;
      font-weight: 700;
      margin-bottom: 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .rail-summary {
      font-size: 12px;
      color: var(--muted);
      margin-bottom: 14px;
      display: grid;
      gap: 8px;
    }
    .rail-kv {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 6px;
    }
    .rail-kv span:last-child {
      color: var(--text);
      font-family: var(--font-mono);
      font-size: 11.5px;
      text-align: right;
      word-break: break-all;
    }
    .log-box {
      margin-top: 14px;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 10px;
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--muted);
      max-height: 220px;
      overflow-y: auto;
      white-space: pre-wrap;
      line-height: 1.45;
    }
    .log-ok { color: #86efac; }
    .log-err { color: #fca5a5; }
    .inline-row {
      display: flex;
      gap: 8px;
      align-items: center;
      margin-top: 8px;
    }
    .inline-note {
      font-size: 12px;
      color: var(--muted);
      margin-top: 6px;
    }
    .muted-empty {
      padding: 12px;
      text-align: center;
      font-size: 12px;
      color: var(--dim);
    }
    .clip-text-list {
      margin-top: 8px;
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--muted);
      line-height: 1.5;
      word-break: break-word;
    }
  </style>
</head>
<body>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">FA</div>
        <div>
          <div class="brand-title">ForgeArm Studio</div>
          <div class="brand-sub">Godot 4.7 Character, Mixamo FBX/GLB, AAA Controller &amp; Weapon Rig Pipeline</div>
        </div>
      </div>
      <div class="conn-bar">
        <span id="connDot" class="conn-dot"></span>
        <span id="connText">Connecting to Godot...</span>
        <button class="btn btn-sm" id="btnRefreshState" type="button">Refresh Project</button>
      </div>
    </header>

    <nav class="stepper" aria-label="Pipeline Steps">
      <button type="button" class="step-btn active" data-step="1">
        <div class="step-num" id="stepNum1">1</div>
        <div>
          <div class="step-title">Character Mixamo Pack</div>
          <div class="step-desc">Skin + Animation Pack (.fbx / .glb) &rarr; 1 merged .glb</div>
          <div class="step-meta" id="stepMeta1">Ready for Mixamo files</div>
        </div>
      </button>
      <button type="button" class="step-btn" data-step="2">
        <div class="step-num" id="stepNum2">2</div>
        <div>
          <div class="step-title">Player Scene &amp; Presets</div>
          <div class="step-desc">Cameras, Forward Aim, Anims &amp; Inputs &rarr; player.tscn</div>
          <div class="step-meta" id="stepMeta2">Needs character .glb</div>
        </div>
      </button>
      <button type="button" class="step-btn" data-step="3">
        <div class="step-num" id="stepNum3">3</div>
        <div>
          <div class="step-title">Add Weapon to Player</div>
          <div class="step-desc">ForgeArm weapon .glb + 42-bone grip &amp; FX &rarr; .tscn</div>
          <div class="step-meta" id="stepMeta3">Needs player .tscn + weapon</div>
        </div>
      </button>
    </nav>

    <div class="workspace">
      <main>
        <!-- ==================== JOB 1: MIXAMO FBX / GLB MERGER ==================== -->
        <section id="jobPanel1" class="job-panel active">
          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">1A. Base Character Model (With Skin)</div>
                <div class="sec-sub">Mixamo character downloaded "With Skin" (.fbx, .glb, .gltf, or .zip pack). Godot converts .fbx automatically.</div>
              </div>
            </div>
            <div class="grid-2">
              <div>
                <div class="dropzone" id="dropSkin">
                  <strong>Drop Character Skin (.fbx / .glb / .zip)</strong>
                  <span>or click to browse local file</span>
                  <input type="file" id="fileSkin" accept=".fbx,.glb,.gltf,.zip" hidden />
                </div>
              </div>
              <div>
                <label class="field-label" for="skinProjectSelect">Or Pick From Godot res://</label>
                <div class="inline-row" style="margin-top:0">
                  <select id="skinProjectSelect"><option value="">-- Select project file --</option></select>
                </div>
                <label class="field-label" for="skinPathInput" style="margin-top:10px">Selected Character Path</label>
                <input type="text" id="skinPathInput" class="mono" placeholder="res://forgearm_assets/characters/soldier.fbx" />
              </div>
            </div>
            <div id="skinClipPreview" class="clip-text-list"></div>
          </div>

          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">1B. Mixamo Animation Pack (.zip or Batch .fbx / .glb)</div>
                <div class="sec-sub">Drop your Mixamo Animation Pack .zip directly OR multi-select .fbx / .glb clips (Idle, Walk, Run, Sprint, Crouch, Jump, Reload, Fire).</div>
              </div>
              <button class="btn btn-sm" id="btnClearAnims" type="button">Clear List</button>
            </div>
            <div class="dropzone" id="dropAnims">
              <strong>Drop Mixamo Animation Pack (.zip) or Files (.fbx / .glb)</strong>
              <span>automatically extracts every clip inside .zip packs</span>
              <input type="file" id="fileAnims" accept=".zip,.fbx,.glb,.gltf" multiple hidden />
            </div>
            <div class="inline-row">
              <select id="animAddSelect"><option value="">-- Or add animation file from res:// --</option></select>
              <button class="btn btn-sm" id="btnAddProjectAnim" type="button">Add File</button>
            </div>
            <div id="animFileList" class="file-list">
              <div class="muted-empty">No animation files queued yet. Drop your Mixamo .zip pack or .fbx / .glb files above.</div>
            </div>
          </div>

          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">1C. Merged Output .glb</div>
                <div class="sec-sub">Produces one unified binary .glb containing the skinned mesh, skeleton, and all renamed animation clips.</div>
              </div>
            </div>
            <label class="field-label" for="mergedOutInput">Output Merged GLB Path</label>
            <input type="text" id="mergedOutInput" class="mono" value="res://forgearm_assets/characters/player_merged.glb" />
            <div class="toggle-row" style="margin-top:10px">
              <div>
                <div class="toggle-title">Force Locomotion In-Place (Lock Hips X/Z Root Motion)</div>
                <div class="toggle-sub">Strips horizontal forward/strafe translation from Walk, Run, Sprint &amp; Crouch clips so CharacterBody3D never drifts off its capsule</div>
              </div>
              <input type="checkbox" id="chkMergeInPlace" checked />
            </div>
            <div id="mergedClipsSummary" class="clip-text-list"></div>
          </div>
        </section>

        <!-- ==================== JOB 2: PLAYER SCENE & AAA PRESETS ==================== -->
        <section id="jobPanel2" class="job-panel">
          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">2A. Animated Character Source (.glb / .fbx)</div>
                <div class="sec-sub">Auto-filled from Step 1, or upload/select any already-merged player.glb with animations.</div>
              </div>
              <button class="btn btn-sm" id="btnInspectChar" type="button">Re-Scan Animations</button>
            </div>
            <div class="grid-2">
              <div class="dropzone" id="dropPlayerGlb">
                <strong>Drop Animated Player (.glb / .fbx)</strong>
                <span>to skip Step 1 if already combined</span>
                <input type="file" id="filePlayerGlb" accept=".glb,.gltf,.fbx" hidden />
              </div>
              <div>
                <label class="field-label" for="playerCharSelect">Pick From Project res://</label>
                <select id="playerCharSelect"><option value="">-- Select merged player GLB --</option></select>
                <label class="field-label" for="playerCharInput" style="margin-top:10px">Character Resource Path</label>
                <input type="text" id="playerCharInput" class="mono" placeholder="res://forgearm_assets/characters/player_merged.glb" />
              </div>
            </div>
          </div>

          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">2B. AAA Game Preset</div>
                <div class="sec-sub">One click sets Camera Modes, Forward/Aim rotation logic, Speeds, Crossfade &amp; Input Map below.</div>
              </div>
            </div>
            <div class="preset-grid" id="presetGrid">
              <button type="button" class="preset-card active" data-preset="tactical_shooter">
                <div class="preset-name">Tactical TPS Shooter</div>
                <div class="preset-meta">Ghost Recon / Division · Shoulder + Orbit + FPS · Free-Run + Aim Lock</div>
              </button>
              <button type="button" class="preset-card" data-preset="arcade_fps">
                <div class="preset-name">Competitive FPS</div>
                <div class="preset-meta">Valorant / CoD · First-Person default · Always Face Camera Aim</div>
              </button>
              <button type="button" class="preset-card" data-preset="action_tps">
                <div class="preset-name">Action TPS Free-Run</div>
                <div class="preset-meta">GTA / Helldivers 2 · Free-Orbit TPS · Runs any dir, snaps on Aim/Fire</div>
              </button>
              <button type="button" class="preset-card" data-preset="top_down_twinstick">
                <div class="preset-name">Top-Down Twin-Stick</div>
                <div class="preset-meta">Darkwood / Isometric · Top-Down Cam · WASD move + Cursor Aim</div>
              </button>
              <button type="button" class="preset-card" data-preset="heavy_milsim">
                <div class="preset-name">Heavy Mil-Sim Strafe</div>
                <div class="preset-meta">Tarkov / ArmA · Strict Strafe + Upper-Body Fire/Reload mask</div>
              </button>
              <button type="button" class="preset-card" data-preset="custom">
                <div class="preset-name">Custom Tuning</div>
                <div class="preset-meta">Manual combination of cameras, facing behavior, animations &amp; keys</div>
              </button>
            </div>
          </div>

          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">2C. Player Forward, Aiming &amp; Camera Coupling</div>
                <div class="sec-sub">Control exactly how pressing W and aiming rotate your character and camera.</div>
              </div>
            </div>

            <label class="field-label">Character Facing &amp; Aim Rotation Behavior</label>
            <div class="choice-grid" id="facingModeGrid" style="margin-bottom:14px">
              <label class="choice-tile selected">
                <input type="radio" name="facingMode" value="free_run_aim_override" checked />
                <div>
                  <div class="choice-title">Free-Run -&gt; Snap to Aim (AAA Hybrid)</div>
                  <div class="choice-desc">Character faces travel direction when running freely, and smoothly locks to camera aim when holding Aim or Firing.</div>
                </div>
              </label>
              <label class="choice-tile">
                <input type="radio" name="facingMode" value="follow_camera_aim" />
                <div>
                  <div class="choice-title">Always Face Camera Aim</div>
                  <div class="choice-desc">Character always rotates with camera yaw and strafes smoothly left/right/back relative to crosshair.</div>
                </div>
              </label>
              <label class="choice-tile">
                <input type="radio" name="facingMode" value="follow_movement" />
                <div>
                  <div class="choice-title">Always Face Movement</div>
                  <div class="choice-desc">Character turns smoothly into walk/run direction like classic 3rd-person action adventures.</div>
                </div>
              </label>
              <label class="choice-tile">
                <input type="radio" name="facingMode" value="cursor_aim" />
                <div>
                  <div class="choice-title">Cursor Aim (Top-Down Twin-Stick)</div>
                  <div class="choice-desc">WASD moves independently while character rotates and shoots toward your mouse cursor on the ground plane.</div>
                </div>
              </label>
            </div>

            <div class="grid-3" style="margin-bottom:14px">
              <div>
                <label class="field-label" for="movementBasisMode">W/A/S/D Movement Basis</label>
                <select id="movementBasisMode">
                  <option value="camera_planar">Camera-Relative Planar</option>
                  <option value="camera_strafe">Strict Strafe Relative</option>
                  <option value="movement_facing">Travel-Aligned Planar</option>
                  <option value="character_local">Tank / Character Local</option>
                </select>
              </div>
              <div>
                <label class="field-label" for="defaultCamSelect">Default Active Camera</label>
                <select id="defaultCamSelect">
                  <option value="tps_shoulder">Over-Shoulder TPS</option>
                  <option value="tps_orbit">Free-Orbit TPS</option>
                  <option value="fps">First-Person (FPS)</option>
                  <option value="top_down">Top-Down Tactical</option>
                  <option value="chase_fixed">Fixed Follow Chase</option>
                </select>
              </div>
              <div>
                <label class="field-label" for="baseFovInput">Base / ADS FOV</label>
                <div class="inline-row" style="margin-top:0">
                  <input type="number" id="baseFovInput" value="70" min="45" max="110" step="1" title="Base FOV" />
                  <input type="number" id="adsFovInput" value="52" min="25" max="90" step="1" title="ADS Zoom FOV" />
                </div>
              </div>
            </div>

            <label class="field-label">Enabled Toggleable Cameras (Press Key V In-Game to Cycle)</label>
            <div class="choice-grid" style="margin-bottom:12px">
              <label class="choice-tile selected">
                <input type="checkbox" class="cam-toggle" value="tps_shoulder" checked />
                <div><div class="choice-title">Over-Shoulder TPS</div><div class="choice-desc">SpringArm offset right/left shoulder (Q swaps shoulder)</div></div>
              </label>
              <label class="choice-tile selected">
                <input type="checkbox" class="cam-toggle" value="tps_orbit" checked />
                <div><div class="choice-title">Free-Orbit TPS</div><div class="choice-desc">Centered 360 orbit camera for traversal</div></div>
              </label>
              <label class="choice-tile selected">
                <input type="checkbox" class="cam-toggle" value="fps" checked />
                <div><div class="choice-title">First-Person (FPS)</div><div class="choice-desc">Head-level view locked to aim crosshair</div></div>
              </label>
              <label class="choice-tile">
                <input type="checkbox" class="cam-toggle" value="top_down" />
                <div><div class="choice-title">Top-Down Tactical</div><div class="choice-desc">High angled rig with automatic visible cursor</div></div>
              </label>
              <label class="choice-tile">
                <input type="checkbox" class="cam-toggle" value="chase_fixed" />
                <div><div class="choice-title">Fixed Follow Chase</div><div class="choice-desc">Trailing SpringArm behind player</div></div>
              </label>
            </div>

            <div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Auto-Align Mixamo +Z Forward to Godot -Z</div>
                  <div class="toggle-sub">Computes pelvis-to-toe vector mathematically so character never runs backwards</div>
                </div>
                <input type="checkbox" id="chkAutoAlign" checked />
              </div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Snap Character Forward to Aim on Hip-Fire</div>
                  <div class="toggle-sub">Turns character toward aim yaw briefly whenever firing without ADS</div>
                </div>
                <input type="checkbox" id="chkFaceFire" checked />
              </div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">AAA Aim Offset &amp; Turn-In-Place (Anti-Foot-Slide)</div>
                  <div class="toggle-sub">Twists upper spine &amp; head with aim while keeping feet planted up to the deadzone, then pivots cleanly</div>
                </div>
                <div class="inline-row" style="margin-top:0">
                  <input type="number" id="turnDeadzoneInput" value="48" min="15" max="85" step="1" style="width:68px" title="Turn-In-Place Deadzone (degrees)" />
                  <input type="checkbox" id="chkAimOffsetTurnInPlace" checked />
                </div>
              </div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Flip Character 180° Override</div>
                  <div class="toggle-sub">Enable only if using an exotic non-standard custom armature facing opposite</div>
                </div>
                <input type="checkbox" id="chkFlip180" />
              </div>
            </div>
          </div>

          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">2D. Auto-Picked Animations &amp; Blend Tree Tuning</div>
                <div class="sec-sub">Auto-mapped from Mixamo clip names inside your character GLB. Override any slot manually.</div>
              </div>
              <button class="btn btn-sm" id="btnAutoMapAnims" type="button">Auto-Match Mixamo Clips</button>
            </div>
            <div class="grid-3" style="margin-bottom:14px">
              <div>
                <label class="field-label" for="xfadeInput">Crossfade Time (sec)</label>
                <input type="number" id="xfadeInput" value="0.16" min="0.02" max="0.6" step="0.02" />
              </div>
              <div>
                <label class="field-label" for="blendSmoothInput">Blend2D Smoothness</label>
                <input type="number" id="blendSmoothInput" value="10" min="2" max="30" step="1" />
              </div>
              <div>
                <label class="field-label">Walk / Run / Sprint (m/s)</label>
                <div class="inline-row" style="margin-top:0">
                  <input type="number" id="walkSpeedInput" value="2.6" min="0.5" max="12" step="0.1" title="Walk Speed" />
                  <input type="number" id="runSpeedInput" value="5.2" min="1" max="16" step="0.1" title="Run Speed" />
                  <input type="number" id="sprintSpeedInput" value="7.4" min="1" max="20" step="0.1" title="Sprint Speed" />
                </div>
              </div>
            </div>
            <div class="toggle-row" style="margin-bottom:8px">
              <div>
                <div class="toggle-title">Force Animations In-Place (Strip Hips X/Z Root Motion)</div>
                <div class="toggle-sub">Keeps vertical hip bounce/crouch intact while pinning horizontal travel to origin (skips Death clips)</div>
              </div>
              <input type="checkbox" id="chkAnimInPlace" checked />
            </div>
            <div class="toggle-row" style="margin-bottom:12px">
              <div>
                <div class="toggle-title">Upper-Body Bone Mask for Fire &amp; Reload</div>
                <div class="toggle-sub">Plays Fire &amp; Reload OneShots on torso/arms while legs keep running seamlessly</div>
              </div>
              <input type="checkbox" id="chkUpperBodyMask" checked />
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>State Slot</th><th>Category</th><th>Assigned Animation Clip</th></tr>
                </thead>
                <tbody id="animTableBody"></tbody>
              </table>
            </div>
          </div>

          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">2E. Auto-Picked Action Input Map</div>
                <div class="sec-sub">Written straight to Godot ProjectSettings. Click any key button to press a new key or mouse button.</div>
              </div>
              <button class="btn btn-sm" id="btnApplyInputsOnly" type="button">Save InputMap Only</button>
            </div>
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>Action</th><th>Role</th><th>Bound Keys</th><th>Rebind</th></tr>
                </thead>
                <tbody id="inputTableBody"></tbody>
              </table>
            </div>
          </div>
        </section>

        <!-- ==================== JOB 3: ADD WEAPON TO PLAYER ==================== -->
        <section id="jobPanel3" class="job-panel">
          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">3A. Target Player Scene (.tscn)</div>
                <div class="sec-sub">Auto-filled from Step 2, or upload/select any existing player.tscn to arm or swap its weapon.</div>
              </div>
            </div>
            <div class="grid-2">
              <div class="dropzone" id="dropPlayerScene">
                <strong>Drop Existing Player (.tscn)</strong>
                <span>optional if built in Step 2</span>
                <input type="file" id="filePlayerScene" accept=".tscn" hidden />
              </div>
              <div>
                <label class="field-label" for="attachPlayerSelect">Pick Player Scene From res://</label>
                <select id="attachPlayerSelect"><option value="">-- Select .tscn scene --</option></select>
                <label class="field-label" for="attachPlayerInput" style="margin-top:10px">Player Scene Path</label>
                <input type="text" id="attachPlayerInput" class="mono" value="res://forgearm_rigs/player.tscn" />
              </div>
            </div>
            <div id="playerSceneInspect" class="clip-text-list"></div>
          </div>

          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">3B. ForgeArm Weapon (.glb / .gltf / .tscn)</div>
                <div class="sec-sub">Drop your weapon exported from ForgeArm 3D. Contains 42-bone grip pose JSON + Muzzle / Eject / ADS sockets.</div>
              </div>
            </div>
            <div class="grid-2">
              <div class="dropzone" id="dropWeapon">
                <strong>Drop ForgeArm Weapon (.glb)</strong>
                <span>auto-reads grip &amp; socket JSON extras</span>
                <input type="file" id="fileWeapon" accept=".glb,.gltf,.tscn" hidden />
              </div>
              <div>
                <label class="field-label" for="weaponSelect">Or Pick From Project res://</label>
                <select id="weaponSelect"><option value="">-- Select weapon asset --</option></select>
                <label class="field-label" for="weaponPathInput" style="margin-top:10px">Weapon Path</label>
                <input type="text" id="weaponPathInput" class="mono" placeholder="res://forgearm_assets/weapons/rifle.glb" />
              </div>
            </div>
            <div id="weaponInspectInfo" class="clip-text-list"></div>
          </div>

          <div class="section">
            <div class="sec-head">
              <div>
                <div class="sec-title">3C. Weapon Rig, Grip Math &amp; Toggleable FX</div>
                <div class="sec-sub">Solver locates right hand, left hand &amp; all finger chains purely by geometry — zero bone names needed.</div>
              </div>
            </div>
            <div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Enable 42-Bone Hand Grip &amp; Finger Solver</div>
                  <div class="toggle-sub">Attaches ForgeArmGripModifier so fingers curl &amp; left arm reaches handguard accurately</div>
                </div>
                <input type="checkbox" id="chkGripEnabled" checked />
              </div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Aim-Align Right Hand &amp; Weapon (Fixes Tilted Gun &amp; Left Wrist Twist)</div>
                  <div class="toggle-sub">Aligns right wrist/barrel cleanly to aim &amp; pitch instead of Mixamo upward-chest tilt; rolls forearm smoothly</div>
                </div>
                <input type="checkbox" id="chkAimAlignWeapon" checked />
              </div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Pose Right Aim Arm (Static / No-Anim Fallback)</div>
                  <div class="toggle-sub">Leave unchecked if using Mixamo rifle animations; check for static T-pose characters</div>
                </div>
                <input type="checkbox" id="chkPoseRightArm" />
              </div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Enable Weapon Rig FX (Runtime Toggle Key: B)</div>
                  <div class="toggle-sub">Muzzle Flash + Spring Recoil active on weapon; player can toggle FX live with Key B</div>
                </div>
                <input type="checkbox" id="chkEnableWeaponRig" checked />
              </div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Muzzle Flash FX (OmniLight3D + Sparks + Flash Mesh)</div>
                  <div class="toggle-sub">Auto-placed at Socket_Muzzle</div>
                </div>
                <input type="checkbox" id="chkMuzzleFlash" checked />
              </div>
              <div class="toggle-row">
                <div>
                  <div class="toggle-title">Procedural Recoil &amp; ADS Zoom</div>
                  <div class="toggle-sub">Spring kickback + camera ADS FOV zoom anchored to Socket_Optic_ADS</div>
                </div>
                <input type="checkbox" id="chkRecoil" checked />
              </div>
            </div>

            <div class="grid-3" style="margin-top:14px">
              <div>
                <label class="field-label" for="recoilKickInput">Recoil Kick (m)</label>
                <input type="number" id="recoilKickInput" value="0.035" min="0" max="0.2" step="0.005" />
              </div>
              <div>
                <label class="field-label" for="recoilPitchInput">Recoil Pitch (deg)</label>
                <input type="number" id="recoilPitchInput" value="3.6" min="0" max="20" step="0.2" />
              </div>
              <div>
                <label class="field-label" for="fireRateInput">Fire Rate (RPS)</label>
                <input type="number" id="fireRateInput" value="9.5" min="0.5" max="30" step="0.5" />
              </div>
            </div>
          </div>
        </section>
      </main>

      <!-- ==================== RIGHT ACTION RAIL ==================== -->
      <aside class="rail">
        <div class="rail-head">
          <span id="railTitle">Step 1 · Mixamo Pack Merger</span>
        </div>

        <!-- Step 1 Rail Controls -->
        <div id="railStep1">
          <div class="rail-summary">
            <div class="rail-kv"><span>Character Skin</span><span id="sumSkin">None</span></div>
            <div class="rail-kv"><span>Anim Pack Files</span><span id="sumAnimCount">0 files</span></div>
            <div class="rail-kv"><span>Output GLB</span><span id="sumMergedOut">player_merged.glb</span></div>
          </div>
          <button type="button" class="btn btn-primary" id="btnRunJob1">Combine into 1 Player GLB</button>
          <button type="button" class="btn btn-next" id="btnGoStep2">Continue to Step 2: Player Scene -&gt;</button>
        </div>

        <!-- Step 2 Rail Controls -->
        <div id="railStep2" style="display:none">
          <div style="margin-bottom:12px">
            <label class="field-label" for="playerSceneOutInput">Save Player Scene As</label>
            <input type="text" id="playerSceneOutInput" class="mono" value="res://forgearm_rigs/player.tscn" />
          </div>
          <div class="rail-summary">
            <div class="rail-kv"><span>Character GLB</span><span id="sumStep2Char">None</span></div>
            <div class="rail-kv"><span>Active Preset</span><span id="sumPreset">Tactical TPS Shooter</span></div>
            <div class="rail-kv"><span>Player Forward</span><span id="sumFacing">Free-Run -&gt; Aim Snap</span></div>
            <div class="rail-kv"><span>Mapped Anim Slots</span><span id="sumAnimSlots">0 / 26</span></div>
            <div class="rail-kv"><span>Input Actions</span><span id="sumInputCount">13 actions</span></div>
          </div>
          <label class="inline-row" style="margin-bottom:12px;cursor:pointer">
            <input type="checkbox" id="chkOpenStep2" checked />
            <span style="font-size:12.5px">Open scene in Godot Editor after build</span>
          </label>
          <button type="button" class="btn btn-primary" id="btnRunJob2">Build Player Scene (.tscn)</button>
          <button type="button" class="btn btn-next" id="btnGoStep3">Continue to Step 3: Add Weapon -&gt;</button>
        </div>

        <!-- Step 3 Rail Controls -->
        <div id="railStep3" style="display:none">
          <div style="margin-bottom:12px">
            <label class="field-label" for="armedSceneOutInput">Save Armed Scene As</label>
            <input type="text" id="armedSceneOutInput" class="mono" value="res://forgearm_rigs/player.tscn" />
          </div>
          <div class="rail-summary">
            <div class="rail-kv"><span>Player Scene</span><span id="sumStep3Player">player.tscn</span></div>
            <div class="rail-kv"><span>Weapon Asset</span><span id="sumStep3Weapon">None</span></div>
            <div class="rail-kv"><span>Grip Math</span><span id="sumStep3Grip">42-Bone Auto</span></div>
          </div>
          <label class="inline-row" style="margin-bottom:12px;cursor:pointer">
            <input type="checkbox" id="chkOpenStep3" checked />
            <span style="font-size:12.5px">Open armed scene in Godot Editor</span>
          </label>
          <button type="button" class="btn btn-primary" id="btnRunJob3">Attach Weapon to Player Scene</button>
        </div>

        <div id="logBox" class="log-box">ForgeArm Studio initialized. Waiting for step 1 Mixamo FBX/GLB or step 2 character GLB.</div>
      </aside>
    </div>
  </div>

  <script>
    (function () {
      var SLOT_DEFS = [
        { slot: 'idle', label: 'Idle (Standing)', cat: 'Idle', pats: ['idle', 'rifle_idle', 'standing_idle', 'breathing_idle'] },
        { slot: 'idle_aim', label: 'Idle Aiming', cat: 'Idle', pats: ['idle_aim', 'aim_idle', 'idle_aiming', 'rifle_aiming_idle'] },
        { slot: 'turn_left', label: 'Turn Left (In-Place)', cat: 'Turn', pats: ['turn_left', 'rifle_turn_left', 'left_turn', 'turn_90_left', 'turning_left'] },
        { slot: 'turn_right', label: 'Turn Right (In-Place)', cat: 'Turn', pats: ['turn_right', 'rifle_turn_right', 'right_turn', 'turn_90_right', 'turning_right'] },
        { slot: 'walk_fwd', label: 'Walk Forward', cat: 'Walk', pats: ['walk_forward', 'walking_forward', 'rifle_walk', 'walking', 'walk'] },
        { slot: 'walk_back', label: 'Walk Backward', cat: 'Walk', pats: ['walk_backward', 'walk_back', 'walking_backwards'] },
        { slot: 'walk_left', label: 'Walk Left', cat: 'Walk', pats: ['walk_left', 'strafe_walk_left', 'walking_left'] },
        { slot: 'walk_right', label: 'Walk Right', cat: 'Walk', pats: ['walk_right', 'strafe_walk_right', 'walking_right'] },
        { slot: 'run_fwd', label: 'Run Forward', cat: 'Run', pats: ['run_forward', 'rifle_run', 'running', 'run'] },
        { slot: 'run_back', label: 'Run Backward', cat: 'Run', pats: ['run_backward', 'run_back', 'run_backwards'] },
        { slot: 'run_left', label: 'Run Left', cat: 'Run', pats: ['run_left', 'strafe_left', 'strafe_run_left'] },
        { slot: 'run_right', label: 'Run Right', cat: 'Run', pats: ['run_right', 'strafe_right', 'strafe_run_right'] },
        { slot: 'sprint_fwd', label: 'Sprint Forward', cat: 'Sprint', pats: ['sprint_forward', 'rifle_sprint', 'sprint', 'sprinting'] },
        { slot: 'crouch_idle', label: 'Crouch Idle', cat: 'Crouch', pats: ['crouch_idle', 'idle_crouch', 'idle_crouching', 'crouching_idle', 'rifle_crouch_idle'] },
        { slot: 'crouch_aim', label: 'Crouch Aiming', cat: 'Crouch', pats: ['crouch_aim', 'idle_crouching_aiming', 'crouch_aiming_idle', 'crouching_aim'] },
        { slot: 'crouch_walk_fwd', label: 'Crouch Walk Fwd', cat: 'Crouch', pats: ['crouch_walk_forward', 'walk_crouch_forward', 'crouch_walk', 'crouched_walking'] },
        { slot: 'jump_start', label: 'Jump Take-off', cat: 'Air', pats: ['jump_up', 'jump_start', 'rifle_jump_up', 'jump'] },
        { slot: 'jump_loop', label: 'Jump Mid-Air Loop', cat: 'Air', pats: ['jump_loop', 'falling', 'in_air', 'fall_loop'] },
        { slot: 'jump_land', label: 'Jump Landing', cat: 'Air', pats: ['jump_down', 'jump_land', 'landing', 'hard_landing'] },
        { slot: 'fire', label: 'Fire Shot (OneShot)', cat: 'Combat', pats: ['fire', 'firing_rifle', 'fire_rifle', 'firing', 'shoot', 'rifle_fire'] },
        { slot: 'reload', label: 'Reload (OneShot)', cat: 'Combat', pats: ['reload', 'reloading', 'rifle_reload'] },
        { slot: 'death', label: 'Death', cat: 'Combat', pats: ['death_from_front', 'death_from_the_front', 'death', 'dying', 'rifle_death'] }
      ];

      var ACTION_ROLES = {
        move_forward: 'Move Forward',
        move_backward: 'Move Backward',
        move_left: 'Move / Strafe Left',
        move_right: 'Move / Strafe Right',
        jump: 'Jump',
        sprint: 'Sprint Hold',
        crouch: 'Crouch Toggle',
        fire: 'Fire Weapon',
        aim: 'Aim Down Sights (ADS)',
        reload: 'Reload Weapon',
        camera_next: 'Cycle Camera Mode',
        camera_toggle_shoulder: 'Swap TPS Shoulder Side',
        toggle_weapon_rig: 'Toggle Weapon FX Rig'
      };

      var PRESETS = {
        tactical_shooter: {
          title: 'Tactical TPS Shooter',
          facing_mode: 'free_run_aim_override',
          movement_basis_mode: 'camera_planar',
          face_aim_on_fire: true,
          cameras: ['tps_shoulder', 'tps_orbit', 'fps'],
          default_camera: 'tps_shoulder',
          base_fov: 70, ads_fov: 50,
          walk: 2.5, run: 5.0, sprint: 7.2, xfade: 0.16, smooth: 10, upper: true,
          inputs: [
            { action: 'move_forward', keys: ['W', 'Up'] },
            { action: 'move_backward', keys: ['S', 'Down'] },
            { action: 'move_left', keys: ['A', 'Left'] },
            { action: 'move_right', keys: ['D', 'Right'] },
            { action: 'jump', keys: ['Space'] },
            { action: 'sprint', keys: ['Shift'] },
            { action: 'crouch', keys: ['C', 'Ctrl'] },
            { action: 'fire', keys: ['LeftClick'] },
            { action: 'aim', keys: ['RightClick'] },
            { action: 'reload', keys: ['R'] },
            { action: 'camera_next', keys: ['V'] },
            { action: 'camera_toggle_shoulder', keys: ['Q'] },
            { action: 'toggle_weapon_rig', keys: ['B'] }
          ]
        },
        arcade_fps: {
          title: 'Competitive FPS',
          facing_mode: 'follow_camera_aim',
          movement_basis_mode: 'camera_strafe',
          face_aim_on_fire: true,
          cameras: ['fps', 'tps_shoulder'],
          default_camera: 'fps',
          base_fov: 82, ads_fov: 56,
          walk: 3.1, run: 6.0, sprint: 8.4, xfade: 0.10, smooth: 14, upper: true,
          inputs: [
            { action: 'move_forward', keys: ['W', 'Up'] },
            { action: 'move_backward', keys: ['S', 'Down'] },
            { action: 'move_left', keys: ['A', 'Left'] },
            { action: 'move_right', keys: ['D', 'Right'] },
            { action: 'jump', keys: ['Space'] },
            { action: 'sprint', keys: ['Shift'] },
            { action: 'crouch', keys: ['C'] },
            { action: 'fire', keys: ['LeftClick'] },
            { action: 'aim', keys: ['RightClick'] },
            { action: 'reload', keys: ['R'] },
            { action: 'camera_next', keys: ['V'] },
            { action: 'camera_toggle_shoulder', keys: ['Q'] },
            { action: 'toggle_weapon_rig', keys: ['B'] }
          ]
        },
        action_tps: {
          title: 'Action TPS Free-Run',
          facing_mode: 'free_run_aim_override',
          movement_basis_mode: 'movement_facing',
          face_aim_on_fire: true,
          cameras: ['tps_orbit', 'tps_shoulder'],
          default_camera: 'tps_orbit',
          base_fov: 74, ads_fov: 54,
          walk: 2.8, run: 5.8, sprint: 8.0, xfade: 0.20, smooth: 9, upper: true,
          inputs: [
            { action: 'move_forward', keys: ['W'] },
            { action: 'move_backward', keys: ['S'] },
            { action: 'move_left', keys: ['A'] },
            { action: 'move_right', keys: ['D'] },
            { action: 'jump', keys: ['Space'] },
            { action: 'sprint', keys: ['Shift'] },
            { action: 'crouch', keys: ['Ctrl'] },
            { action: 'fire', keys: ['LeftClick'] },
            { action: 'aim', keys: ['RightClick'] },
            { action: 'reload', keys: ['R'] },
            { action: 'camera_next', keys: ['C'] },
            { action: 'camera_toggle_shoulder', keys: ['Tab'] },
            { action: 'toggle_weapon_rig', keys: ['B'] }
          ]
        },
        top_down_twinstick: {
          title: 'Top-Down Twin-Stick',
          facing_mode: 'cursor_aim',
          movement_basis_mode: 'camera_planar',
          face_aim_on_fire: true,
          cameras: ['top_down', 'tps_orbit'],
          default_camera: 'top_down',
          base_fov: 54, ads_fov: 48,
          walk: 3.0, run: 5.5, sprint: 7.4, xfade: 0.14, smooth: 12, upper: true,
          inputs: [
            { action: 'move_forward', keys: ['W', 'Up'] },
            { action: 'move_backward', keys: ['S', 'Down'] },
            { action: 'move_left', keys: ['A', 'Left'] },
            { action: 'move_right', keys: ['D', 'Right'] },
            { action: 'jump', keys: ['Space'] },
            { action: 'sprint', keys: ['Shift'] },
            { action: 'crouch', keys: ['C'] },
            { action: 'fire', keys: ['LeftClick'] },
            { action: 'aim', keys: ['RightClick'] },
            { action: 'reload', keys: ['R'] },
            { action: 'camera_next', keys: ['V'] },
            { action: 'camera_toggle_shoulder', keys: ['Q'] },
            { action: 'toggle_weapon_rig', keys: ['B'] }
          ]
        },
        heavy_milsim: {
          title: 'Heavy Mil-Sim Strafe',
          facing_mode: 'follow_camera_aim',
          movement_basis_mode: 'camera_strafe',
          face_aim_on_fire: true,
          cameras: ['tps_shoulder', 'fps'],
          default_camera: 'tps_shoulder',
          base_fov: 66, ads_fov: 44,
          walk: 2.1, run: 4.3, sprint: 6.2, xfade: 0.18, smooth: 8, upper: true,
          inputs: [
            { action: 'move_forward', keys: ['W'] },
            { action: 'move_backward', keys: ['S'] },
            { action: 'move_left', keys: ['A'] },
            { action: 'move_right', keys: ['D'] },
            { action: 'jump', keys: ['Space'] },
            { action: 'sprint', keys: ['Shift'] },
            { action: 'crouch', keys: ['Ctrl', 'C'] },
            { action: 'fire', keys: ['LeftClick'] },
            { action: 'aim', keys: ['RightClick'] },
            { action: 'reload', keys: ['R'] },
            { action: 'camera_next', keys: ['V'] },
            { action: 'camera_toggle_shoulder', keys: ['E'] },
            { action: 'toggle_weapon_rig', keys: ['B'] }
          ]
        }
      };

      var FACING_LABELS = {
        free_run_aim_override: 'Free-Run -> Aim Snap',
        follow_camera_aim: 'Always Face Aim',
        follow_movement: 'Always Face Movement',
        cursor_aim: 'Cursor Aim (Twin-Stick)',
        tank_local: 'Tank / Local'
      };

      var state = {
        step: 1,
        preset: 'tactical_shooter',
        projectFiles: [],
        animPackPaths: [],
        detectedClips: [],
        animMap: {},
        inputBindings: JSON.parse(JSON.stringify(PRESETS.tactical_shooter.inputs)),
        listeningIdx: -1,
        doneSteps: { 1: false, 2: false, 3: false }
      };

      function el(id) { return document.getElementById(id); }

      function appendLog(msg, kind) {
        var box = el('logBox');
        var line = document.createElement('div');
        if (kind === 'ok') line.className = 'log-ok';
        else if (kind === 'err') line.className = 'log-err';
        line.textContent = '> ' + msg;
        box.appendChild(line);
        box.scrollTop = box.scrollHeight;
      }

      function setStep(num) {
        state.step = num;
        var stepBtns = document.querySelectorAll('.step-btn');
        for (var i = 0; i < stepBtns.length; i++) {
          var b = stepBtns[i];
          var s = Number(b.getAttribute('data-step'));
          b.classList.toggle('active', s === num);
          b.classList.toggle('done', !!state.doneSteps[s] && s !== num);
        }
        el('jobPanel1').classList.toggle('active', num === 1);
        el('jobPanel2').classList.toggle('active', num === 2);
        el('jobPanel3').classList.toggle('active', num === 3);

        el('railStep1').style.display = num === 1 ? 'block' : 'none';
        el('railStep2').style.display = num === 2 ? 'block' : 'none';
        el('railStep3').style.display = num === 3 ? 'block' : 'none';

        var titles = {
          1: 'Step 1 · Mixamo Pack Merger',
          2: 'Step 2 · Build Player Scene',
          3: 'Step 3 · Attach Weapon to Player'
        };
        el('railTitle').textContent = titles[num] || '';
        updateRailSummary();
      }

      function baseName(p) {
        if (!p) return 'None';
        var parts = String(p).split('/');
        return parts[parts.length - 1] || p;
      }

      function updateRailSummary() {
        el('sumSkin').textContent = baseName(el('skinPathInput').value.trim());
        el('sumAnimCount').textContent = state.animPackPaths.length + (state.animPackPaths.length === 1 ? ' file' : ' files');
        el('sumMergedOut').textContent = baseName(el('mergedOutInput').value.trim());

        el('sumStep2Char').textContent = baseName(el('playerCharInput').value.trim());
        el('sumPreset').textContent = PRESETS[state.preset] ? PRESETS[state.preset].title : 'Custom Tuning';
        var facingVal = getSelectedFacingMode();
        el('sumFacing').textContent = FACING_LABELS[facingVal] || facingVal;

        var mappedCount = 0;
        for (var k in state.animMap) {
          if (state.animMap[k]) mappedCount++;
        }
        el('sumAnimSlots').textContent = mappedCount + ' / ' + SLOT_DEFS.length;
        el('sumInputCount').textContent = state.inputBindings.length + ' actions';

        el('sumStep3Player').textContent = baseName(el('attachPlayerInput').value.trim());
        el('sumStep3Weapon').textContent = baseName(el('weaponPathInput').value.trim());
        el('sumStep3Grip').textContent = el('chkGripEnabled').checked ? '42-Bone Math ON' : 'Disabled';
      }

      function getSelectedFacingMode() {
        var r = document.querySelector('input[name="facingMode"]:checked');
        return r ? r.value : 'free_run_aim_override';
      }

      function setFacingModeRadio(val) {
        var tiles = document.querySelectorAll('#facingModeGrid .choice-tile');
        for (var i = 0; i < tiles.length; i++) {
          var inp = tiles[i].querySelector('input[type="radio"]');
          if (!inp) continue;
          var match = inp.value === val;
          inp.checked = match;
          tiles[i].classList.toggle('selected', match);
        }
      }

      function getEnabledCameras() {
        var out = [];
        var checks = document.querySelectorAll('.cam-toggle');
        for (var i = 0; i < checks.length; i++) {
          if (checks[i].checked) out.push(checks[i].value);
        }
        if (out.length === 0) out.push('tps_shoulder');
        return out;
      }

      function setEnabledCameras(list) {
        var checks = document.querySelectorAll('.cam-toggle');
        for (var i = 0; i < checks.length; i++) {
          var on = list.indexOf(checks[i].value) >= 0;
          checks[i].checked = on;
          var parent = checks[i].closest('.choice-tile');
          if (parent) parent.classList.toggle('selected', on);
        }
      }

      function selectPresetCard(presetId) {
        state.preset = presetId;
        var cards = document.querySelectorAll('#presetGrid .preset-card');
        for (var i = 0; i < cards.length; i++) {
          cards[i].classList.toggle('active', cards[i].getAttribute('data-preset') === presetId);
        }
        if (PRESETS[presetId]) {
          var p = PRESETS[presetId];
          setFacingModeRadio(p.facing_mode);
          el('movementBasisMode').value = p.movement_basis_mode;
          el('chkFaceFire').checked = !!p.face_aim_on_fire;
          setEnabledCameras(p.cameras);
          el('defaultCamSelect').value = p.default_camera;
          el('baseFovInput').value = p.base_fov;
          el('adsFovInput').value = p.ads_fov;
          el('walkSpeedInput').value = p.walk;
          el('runSpeedInput').value = p.run;
          el('sprintSpeedInput').value = p.sprint;
          el('xfadeInput').value = p.xfade;
          el('blendSmoothInput').value = p.smooth;
          el('chkUpperBodyMask').checked = !!p.upper;
          state.inputBindings = JSON.parse(JSON.stringify(p.inputs));
          renderInputTable();
        }
        updateRailSummary();
      }

      function markCustomPreset() {
        if (state.preset !== 'custom') {
          state.preset = 'custom';
          var cards = document.querySelectorAll('#presetGrid .preset-card');
          for (var i = 0; i < cards.length; i++) {
            cards[i].classList.toggle('active', cards[i].getAttribute('data-preset') === 'custom');
          }
        }
        updateRailSummary();
      }

      function autoMatchAnimationsLocal(clips) {
        var mapped = {};
        var norm = [];
        for (var i = 0; i < clips.length; i++) {
          var raw = String(clips[i]);
          norm.push({ raw: raw, clean: raw.toLowerCase().replace(/ /g, '_').replace(/-/g, '_') });
        }
        for (var s = 0; s < SLOT_DEFS.length; s++) {
          var def = SLOT_DEFS[s];
          var wantsCrouch = def.slot.indexOf('crouch') >= 0;
          var wantsLeft = def.slot.indexOf('left') >= 0;
          var wantsRight = def.slot.indexOf('right') >= 0;
          var wantsBack = def.slot.indexOf('back') >= 0;
          var bestRaw = '';
          var bestScore = 0;
          for (var c = 0; c < norm.length; c++) {
            var item = norm[c];
            for (var pIdx = 0; pIdx < def.pats.length; pIdx++) {
              var pat = def.pats[pIdx];
              var sc = -1;
              if (item.clean === pat) sc = 1000 - pIdx * 10;
              else if (item.clean.indexOf(pat) === 0) sc = 700 - pIdx * 10 - item.clean.length;
              else if (item.clean.indexOf(pat) >= 0) sc = 450 - pIdx * 10 - item.clean.length;
              if (sc > 0) {
                if (!wantsCrouch && item.clean.indexOf('crouch') >= 0) sc -= 500;
                if (!wantsLeft && item.clean.indexOf('left') >= 0) sc -= 350;
                if (!wantsRight && item.clean.indexOf('right') >= 0) sc -= 350;
                if (!wantsBack && item.clean.indexOf('back') >= 0) sc -= 350;
                if (def.slot === 'idle' && item.clean.indexOf('aim') >= 0) sc -= 180;
              }
              if (sc > bestScore) {
                bestScore = sc;
                bestRaw = item.raw;
              }
            }
          }
          if (bestRaw) mapped[def.slot] = bestRaw;
        }
        return mapped;
      }

      function renderAnimFileList() {
        var wrap = el('animFileList');
        wrap.innerHTML = '';
        if (state.animPackPaths.length === 0) {
          var empty = document.createElement('div');
          empty.className = 'muted-empty';
          empty.textContent = 'No animation files queued yet. Drop your Mixamo .fbx or .glb files above.';
          wrap.appendChild(empty);
          updateRailSummary();
          return;
        }
        for (var i = 0; i < state.animPackPaths.length; i++) {
          (function (idx) {
            var row = document.createElement('div');
            row.className = 'file-item';
            var span = document.createElement('span');
            span.textContent = state.animPackPaths[idx];
            var rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'btn btn-ghost btn-sm';
            rm.textContent = 'Remove';
            rm.onclick = function () {
              state.animPackPaths.splice(idx, 1);
              renderAnimFileList();
            };
            row.appendChild(span);
            row.appendChild(rm);
            wrap.appendChild(row);
          })(i);
        }
        updateRailSummary();
      }

      function renderAnimTable() {
        var tbody = el('animTableBody');
        tbody.innerHTML = '';
        for (var i = 0; i < SLOT_DEFS.length; i++) {
          (function (def) {
            var tr = document.createElement('tr');
            var tdLabel = document.createElement('td');
            tdLabel.textContent = def.label;
            var tdCat = document.createElement('td');
            tdCat.className = 'slot-cat';
            tdCat.textContent = def.cat;
            var tdSel = document.createElement('td');
            var sel = document.createElement('select');
            var optNone = document.createElement('option');
            optNone.value = '';
            optNone.textContent = state.detectedClips.length ? '-- Auto / Unassigned --' : '-- No clips loaded yet --';
            sel.appendChild(optNone);
            for (var c = 0; c < state.detectedClips.length; c++) {
              var clip = state.detectedClips[c];
              var o = document.createElement('option');
              o.value = clip;
              o.textContent = clip;
              sel.appendChild(o);
            }
            var curVal = state.animMap[def.slot] || '';
            if (curVal && state.detectedClips.indexOf(curVal) < 0) {
              var extraOpt = document.createElement('option');
              extraOpt.value = curVal;
              extraOpt.textContent = curVal;
              sel.appendChild(extraOpt);
            }
            sel.value = curVal;
            sel.onchange = function () {
              if (sel.value) state.animMap[def.slot] = sel.value;
              else delete state.animMap[def.slot];
              updateRailSummary();
            };
            tdSel.appendChild(sel);
            tr.appendChild(tdLabel);
            tr.appendChild(tdCat);
            tr.appendChild(tdSel);
            tbody.appendChild(tr);
          })(SLOT_DEFS[i]);
        }
        updateRailSummary();
      }

      function renderInputTable() {
        var tbody = el('inputTableBody');
        tbody.innerHTML = '';
        for (var i = 0; i < state.inputBindings.length; i++) {
          (function (idx) {
            var item = state.inputBindings[idx];
            var tr = document.createElement('tr');
            var tdAct = document.createElement('td');
            tdAct.className = 'mono';
            tdAct.textContent = item.action;
            var tdRole = document.createElement('td');
            tdRole.textContent = ACTION_ROLES[item.action] || item.action;
            var tdKeys = document.createElement('td');
            tdKeys.className = 'mono';
            tdKeys.textContent = (item.keys || []).join(' + ');
            var tdBtn = document.createElement('td');
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'key-bind-btn' + (state.listeningIdx === idx ? ' listening' : '');
            btn.textContent = state.listeningIdx === idx ? 'Press Key / Click...' : 'Rebind';
            btn.onclick = function () {
              state.listeningIdx = (state.listeningIdx === idx) ? -1 : idx;
              renderInputTable();
            };
            tdBtn.appendChild(btn);
            tr.appendChild(tdAct);
            tr.appendChild(tdRole);
            tr.appendChild(tdKeys);
            tr.appendChild(tdBtn);
            tbody.appendChild(tr);
          })(i);
        }
        updateRailSummary();
      }

      function normalizeEventKey(e) {
        if (e.key === ' ') return 'Space';
        if (e.key === 'Shift') return 'Shift';
        if (e.key === 'Control') return 'Ctrl';
        if (e.key === 'Alt') return 'Alt';
        if (e.key === 'Tab') return 'Tab';
        if (e.key === 'ArrowUp') return 'Up';
        if (e.key === 'ArrowDown') return 'Down';
        if (e.key === 'ArrowLeft') return 'Left';
        if (e.key === 'ArrowRight') return 'Right';
        if (e.key === 'Escape') return null;
        if (e.key && e.key.length === 1) return e.key.toUpperCase();
        return e.key;
      }

      window.addEventListener('keydown', function (e) {
        if (state.listeningIdx < 0) return;
        e.preventDefault();
        var token = normalizeEventKey(e);
        if (token) {
          state.inputBindings[state.listeningIdx].keys = [token];
          markCustomPreset();
        }
        state.listeningIdx = -1;
        renderInputTable();
      });

      window.addEventListener('mousedown', function (e) {
        if (state.listeningIdx < 0) return;
        var tgt = e.target;
        if (tgt && tgt.classList && tgt.classList.contains('key-bind-btn')) return;
        e.preventDefault();
        var mapBtn = e.button === 0 ? 'LeftClick' : (e.button === 2 ? 'RightClick' : (e.button === 1 ? 'MiddleClick' : ''));
        if (mapBtn) {
          state.inputBindings[state.listeningIdx].keys = [mapBtn];
          markCustomPreset();
        }
        state.listeningIdx = -1;
        renderInputTable();
      });

      function apiFetch(url, opts) {
        return fetch(url, opts || {}).then(function (r) {
          return r.json().catch(function () { return { ok: false, error: 'Invalid JSON response' }; });
        });
      }

      function populateSelect(sel, files, exts, placeholder) {
        var prev = sel.value;
        sel.innerHTML = '';
        var pOpt = document.createElement('option');
        pOpt.value = '';
        pOpt.textContent = placeholder;
        sel.appendChild(pOpt);
        for (var i = 0; i < files.length; i++) {
          var f = files[i];
          var low = f.toLowerCase();
          var dot = low.lastIndexOf('.');
          var ext = dot >= 0 ? low.slice(dot + 1) : '';
          if (exts.indexOf(ext) >= 0) {
            var opt = document.createElement('option');
            opt.value = f;
            opt.textContent = f;
            sel.appendChild(opt);
          }
        }
        if (prev) sel.value = prev;
      }

      function refreshProjectState() {
        apiFetch('/api/state').then(function (res) {
          if (!res || !res.ok) throw new Error('Offline');
          el('connDot').className = 'conn-dot live';
          el('connText').textContent = 'Connected · Port ' + (res.port || '8085');
          state.projectFiles = res.project_files || [];
          populateSelect(el('skinProjectSelect'), state.projectFiles, ['fbx', 'glb', 'gltf'], '-- Select Mixamo skin (.fbx / .glb) --');
          populateSelect(el('animAddSelect'), state.projectFiles, ['fbx', 'glb', 'gltf'], '-- Add anim file from res:// --');
          populateSelect(el('playerCharSelect'), state.projectFiles, ['glb', 'gltf', 'fbx'], '-- Select animated character GLB --');
          populateSelect(el('attachPlayerSelect'), state.projectFiles, ['tscn'], '-- Select existing player .tscn --');
          populateSelect(el('weaponSelect'), state.projectFiles, ['glb', 'gltf', 'tscn'], '-- Select ForgeArm weapon --');
        }).catch(function () {
          el('connDot').className = 'conn-dot off';
          el('connText').textContent = 'Godot host offline (preview mode)';
        });
      }

      function uploadFileToGodot(file, kind) {
        return file.arrayBuffer().then(function (buf) {
          var url = '/api/upload?kind=' + encodeURIComponent(kind) + '&filename=' + encodeURIComponent(file.name);
          return fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/octet-stream' },
            body: buf
          }).then(function (r) { return r.json(); });
        });
      }

      function wireDropzone(zoneId, inputId, multiple, onFiles) {
        var zone = el(zoneId);
        var inp = el(inputId);
        zone.addEventListener('click', function () { inp.click(); });
        zone.addEventListener('dragover', function (e) { e.preventDefault(); zone.classList.add('drag'); });
        zone.addEventListener('dragleave', function () { zone.classList.remove('drag'); });
        zone.addEventListener('drop', function (e) {
          e.preventDefault();
          zone.classList.remove('drag');
          if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) {
            onFiles(e.dataTransfer.files);
          }
        });
        inp.addEventListener('change', function () {
          if (inp.files && inp.files.length) onFiles(inp.files);
          inp.value = '';
        });
      }

      function applyDetectedAnimations(clips, serverMapped) {
        state.detectedClips = clips || [];
        if (serverMapped && Object.keys(serverMapped).length > 0) {
          state.animMap = serverMapped;
        } else {
          state.animMap = autoMatchAnimationsLocal(state.detectedClips);
        }
        renderAnimTable();
      }

      function inspectCharacterPath(path) {
        if (!path) return;
        apiFetch('/api/inspect-character', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: path })
        }).then(function (res) {
          if (res && res.ok) {
            var clips = res.animations || [];
            applyDetectedAnimations(clips, res.mapped);
            var statsTxt = (res.skins !== undefined ? (' · ' + res.skins + ' skin, ' + (res.meshes || 0) + ' mesh') : '');
            el('skinClipPreview').textContent = clips.length ? ('Clips inside file: ' + clips.join(', ')) : 'No animations embedded yet (will merge from Step 1B).';
            appendLog('Inspected ' + baseName(path) + ': ' + clips.length + ' clips' + statsTxt, res.skins === 0 && !path.toLowerCase().endsWith('.tscn') ? 'err' : 'ok');
          } else {
            appendLog('Inspect note: ' + (res && res.error ? res.error : 'Failed'), 'err');
          }
        });
      }

      function inspectWeaponPath(path) {
        if (!path) return;
        apiFetch('/api/inspect-weapon', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: path })
        }).then(function (res) {
          if (res && res.ok) {
            if (res.weapon_ok) {
              el('weaponInspectInfo').textContent =
                'ForgeArm Metadata OK · ' + res.weapon_name + ' (' + res.weapon_category + ') · ' +
                res.grip_bones + ' calibrated finger bones · Sockets: ' + (res.sockets || []).join(', ');
              appendLog('Weapon ready: ' + res.weapon_name + ' (' + res.grip_bones + ' finger bones)', 'ok');
            } else {
              el('weaponInspectInfo').textContent = 'Note: ' + (res.weapon_error || 'No ForgeArm extras found; will still rig Muzzle & Recoil FX.');
            }
          }
        });
      }

      // Wire Dropzones
      wireDropzone('dropSkin', 'fileSkin', false, function (files) {
        var f = files[0];
        appendLog('Uploading character ' + f.name + '...');
        uploadFileToGodot(f, 'skin').then(function (res) {
          if (res && res.ok) {
            var chosenSkin = res.skin_path || res.path;
            el('skinPathInput').value = chosenSkin;
            el('playerCharInput').value = chosenSkin;
            if (res.is_zip && res.extracted_anim_paths && res.extracted_anim_paths.length) {
              for (var k = 0; k < res.extracted_anim_paths.length; k++) {
                var ap = res.extracted_anim_paths[k];
                if (state.animPackPaths.indexOf(ap) < 0) state.animPackPaths.push(ap);
              }
              renderAnimFileList();
              appendLog('ZIP pack: picked skin ' + baseName(chosenSkin) + ' + queued ' + res.extracted_anim_paths.length + ' anim files.', 'ok');
            }
            var clips = res.animations || [];
            el('skinClipPreview').textContent = clips.length ? ('Detected clips: ' + clips.join(', ')) : ('Uploaded ' + chosenSkin + ' cleanly.');
            if (clips.length) applyDetectedAnimations(clips, res.mapped);
            refreshProjectState();
            updateRailSummary();
            appendLog('Uploaded character -> ' + chosenSkin, 'ok');
          } else {
            appendLog('Upload failed: ' + (res && res.error ? res.error : 'Unknown error'), 'err');
          }
        }).catch(function () {
          appendLog('Connection error while uploading ' + f.name, 'err');
        });
      });

      wireDropzone('dropAnims', 'fileAnims', true, function (files) {
        var arr = Array.prototype.slice.call(files);
        appendLog('Uploading ' + arr.length + ' animation file / ZIP pack...');
        Promise.all(arr.map(function (f) { return uploadFileToGodot(f, 'anim'); })).then(function (results) {
          var added = 0;
          var errs = [];
          for (var i = 0; i < results.length; i++) {
            var r = results[i];
            if (!r || !r.ok) {
              errs.push(r && r.error ? r.error : 'Upload failed');
              continue;
            }
            if (r.is_zip && r.extracted_paths && r.extracted_paths.length) {
              for (var z = 0; z < r.extracted_paths.length; z++) {
                var zp = r.extracted_paths[z];
                if (state.animPackPaths.indexOf(zp) < 0) {
                  state.animPackPaths.push(zp);
                  added++;
                }
              }
            } else if (r.path && state.animPackPaths.indexOf(r.path) < 0) {
              state.animPackPaths.push(r.path);
              added++;
            }
          }
          renderAnimFileList();
          refreshProjectState();
          if (errs.length) appendLog('Upload warning: ' + errs.join('; '), 'err');
          appendLog('Added ' + added + ' animation file(s). Total queued: ' + state.animPackPaths.length, 'ok');
        }).catch(function () {
          appendLog('Connection error while uploading animation pack.', 'err');
        });
      });

      wireDropzone('dropPlayerGlb', 'filePlayerGlb', false, function (files) {
        var f = files[0];
        appendLog('Uploading animated player GLB/FBX ' + f.name + '...');
        uploadFileToGodot(f, 'skin').then(function (res) {
          if (res && res.ok) {
            el('playerCharInput').value = res.path;
            applyDetectedAnimations(res.animations || [], res.mapped);
            refreshProjectState();
            updateRailSummary();
            appendLog('Loaded character (' + (res.animations || []).length + ' clips) -> ' + res.path, 'ok');
          }
        });
      });

      wireDropzone('dropPlayerScene', 'filePlayerScene', false, function (files) {
        var f = files[0];
        uploadFileToGodot(f, 'player_scene').then(function (res) {
          if (res && res.ok) {
            el('attachPlayerInput').value = res.path;
            el('armedSceneOutInput').value = res.path;
            el('playerSceneInspect').textContent = 'Scene skeleton: ' + (res.has_skeleton ? (res.bone_count + ' bones detected') : 'pending inspect');
            refreshProjectState();
            updateRailSummary();
            appendLog('Uploaded player scene -> ' + res.path, 'ok');
          }
        });
      });

      wireDropzone('dropWeapon', 'fileWeapon', false, function (files) {
        var f = files[0];
        appendLog('Uploading ForgeArm weapon ' + f.name + '...');
        uploadFileToGodot(f, 'weapon').then(function (res) {
          if (res && res.ok) {
            el('weaponPathInput').value = res.path;
            inspectWeaponPath(res.path);
            refreshProjectState();
            updateRailSummary();
          }
        });
      });

      // Wire Step Navigation
      var stepBtns = document.querySelectorAll('.step-btn');
      for (var i = 0; i < stepBtns.length; i++) {
        stepBtns[i].addEventListener('click', function () {
          setStep(Number(this.getAttribute('data-step')));
        });
      }

      // Wire Presets & Coupling UI
      var pCards = document.querySelectorAll('#presetGrid .preset-card');
      for (var p = 0; p < pCards.length; p++) {
        pCards[p].addEventListener('click', function () {
          selectPresetCard(this.getAttribute('data-preset'));
        });
      }

      var facingRadios = document.querySelectorAll('input[name="facingMode"]');
      for (var fr = 0; fr < facingRadios.length; fr++) {
        facingRadios[fr].addEventListener('change', function () {
          setFacingModeRadio(this.value);
          markCustomPreset();
        });
      }

      var camChecks = document.querySelectorAll('.cam-toggle');
      for (var cc = 0; cc < camChecks.length; cc++) {
        camChecks[cc].addEventListener('change', function () {
          var tile = this.closest('.choice-tile');
          if (tile) tile.classList.toggle('selected', this.checked);
          markCustomPreset();
        });
      }

      ['movementBasisMode', 'defaultCamSelect', 'baseFovInput', 'adsFovInput', 'chkFaceFire',
       'xfadeInput', 'blendSmoothInput', 'walkSpeedInput', 'runSpeedInput', 'sprintSpeedInput', 'chkUpperBodyMask']
        .forEach(function (id) {
          el(id).addEventListener('change', markCustomPreset);
        });

      ['skinPathInput', 'mergedOutInput', 'playerCharInput', 'playerSceneOutInput',
       'attachPlayerInput', 'weaponPathInput', 'armedSceneOutInput', 'chkGripEnabled']
        .forEach(function (id) {
          el(id).addEventListener('input', updateRailSummary);
          el(id).addEventListener('change', updateRailSummary);
        });

      el('skinProjectSelect').addEventListener('change', function () {
        if (this.value) {
          el('skinPathInput').value = this.value;
          inspectCharacterPath(this.value);
          updateRailSummary();
        }
      });

      el('playerCharSelect').addEventListener('change', function () {
        if (this.value) {
          el('playerCharInput').value = this.value;
          inspectCharacterPath(this.value);
          updateRailSummary();
        }
      });

      el('attachPlayerSelect').addEventListener('change', function () {
        if (this.value) {
          el('attachPlayerInput').value = this.value;
          el('armedSceneOutInput').value = this.value;
          updateRailSummary();
        }
      });

      el('weaponSelect').addEventListener('change', function () {
        if (this.value) {
          el('weaponPathInput').value = this.value;
          inspectWeaponPath(this.value);
          updateRailSummary();
        }
      });

      el('btnAddProjectAnim').addEventListener('click', function () {
        var v = el('animAddSelect').value;
        if (v && state.animPackPaths.indexOf(v) < 0) {
          state.animPackPaths.push(v);
          renderAnimFileList();
        }
      });

      el('btnClearAnims').addEventListener('click', function () {
        state.animPackPaths = [];
        renderAnimFileList();
      });

      el('btnRefreshState').addEventListener('click', refreshProjectState);
      el('btnInspectChar').addEventListener('click', function () {
        inspectCharacterPath(el('playerCharInput').value.trim());
      });

      el('btnAutoMapAnims').addEventListener('click', function () {
        applyDetectedAnimations(state.detectedClips, null);
        appendLog('Auto-matched Mixamo animations to engine slots.', 'ok');
      });

      el('btnApplyInputsOnly').addEventListener('click', function () {
        apiFetch('/api/apply-inputs', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bindings: state.inputBindings })
        }).then(function (res) {
          if (res && res.ok) appendLog('Saved ' + res.count + ' InputMap actions to ProjectSettings.', 'ok');
          else appendLog('Failed saving InputMap.', 'err');
        });
      });

      // ==================== PRIMARY JOB 1 ACTION ====================
      el('btnRunJob1').addEventListener('click', function () {
        var skin = el('skinPathInput').value.trim();
        var outPath = el('mergedOutInput').value.trim() || 'res://forgearm_assets/characters/player_merged.glb';
        if (!skin) {
          appendLog('Select or drop a Base Character skin (.fbx or .glb) first.', 'err');
          return;
        }
        el('btnRunJob1').disabled = true;
        appendLog('Converting & merging character + ' + state.animPackPaths.length + ' Mixamo clip(s) into 1 GLB...');
        apiFetch('/api/build-merged-glb', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            skin_path: skin,
            anim_paths: state.animPackPaths,
            output_path: outPath,
            force_in_place: el('chkMergeInPlace').checked
          })
        }).then(function (res) {
          el('btnRunJob1').disabled = false;
          if (!res || !res.ok) {
            appendLog('Merge failed: ' + (res && res.error ? res.error : 'Unknown error'), 'err');
            return;
          }
          var mergedOut = res.output_path || outPath;
          var clips = res.animations || [];
          var inPlaceTxt = res.in_place_stripped ? (' · ' + res.in_place_stripped + ' locked In-Place') : '';
          state.doneSteps[1] = true;
          el('stepMeta1').textContent = 'Merged ' + clips.length + ' clips -> ' + baseName(mergedOut);
          el('mergedClipsSummary').textContent = 'Merged GLB ready (' + clips.length + ' animations, ' + (res.skins || 0) + ' skin, ' + (res.meshes || 0) + ' mesh' + inPlaceTxt + '): ' + clips.join(', ');
          el('playerCharInput').value = mergedOut;
          applyDetectedAnimations(clips, res.mapped);
          el('stepMeta2').textContent = 'Ready: ' + baseName(mergedOut);
          updateRailSummary();
          refreshProjectState();
          appendLog('Merged ' + clips.length + ' clips (' + (res.skins || 0) + ' skin, ' + (res.meshes || 0) + ' mesh' + inPlaceTxt + ') into ' + mergedOut, 'ok');
        }).catch(function () {
          el('btnRunJob1').disabled = false;
          appendLog('Connection error while merging GLB.', 'err');
        });
      });

      el('btnGoStep2').addEventListener('click', function () { setStep(2); });

      // ==================== PRIMARY JOB 2 ACTION ====================
      el('btnRunJob2').addEventListener('click', function () {
        var charPath = el('playerCharInput').value.trim();
        var scenePath = el('playerSceneOutInput').value.trim() || 'res://forgearm_rigs/player.tscn';
        if (!charPath) {
          appendLog('Provide a Character GLB/FBX path first (or run Step 1).', 'err');
          return;
        }
        el('btnRunJob2').disabled = true;
        appendLog('Building complete Godot Player Scene -> ' + scenePath + '...');

        var payload = {
          character_path: charPath,
          player_scene_path: scenePath,
          open_after_build: el('chkOpenStep2').checked,
          anim_map: state.animMap,
          anim_config: {
            xfade_time: parseFloat(el('xfadeInput').value) || 0.16,
            anim_blend_smooth: parseFloat(el('blendSmoothInput').value) || 10,
            walk_speed: parseFloat(el('walkSpeedInput').value) || 2.6,
            run_speed: parseFloat(el('runSpeedInput').value) || 5.2,
            sprint_speed: parseFloat(el('sprintSpeedInput').value) || 7.4,
            upper_body_actions: el('chkUpperBodyMask').checked,
            force_in_place: el('chkAnimInPlace').checked
          },
          camera_config: {
            enabled_cameras: getEnabledCameras(),
            default_camera: el('defaultCamSelect').value,
            movement_basis_mode: el('movementBasisMode').value,
            facing_mode: getSelectedFacingMode(),
            face_aim_on_fire: el('chkFaceFire').checked,
            enable_aim_offset: el('chkAimOffsetTurnInPlace').checked,
            enable_turn_in_place: el('chkAimOffsetTurnInPlace').checked,
            turn_in_place_deadzone_deg: parseFloat(el('turnDeadzoneInput').value) || 48,
            base_fov: parseFloat(el('baseFovInput').value) || 70,
            ads_fov: parseFloat(el('adsFovInput').value) || 52,
            auto_align_forward: el('chkAutoAlign').checked,
            flip_180: el('chkFlip180').checked
          },
          input_bindings: state.inputBindings
        };

        apiFetch('/api/build-player-scene', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(function (res) {
          el('btnRunJob2').disabled = false;
          if (!res || !res.ok) {
            appendLog('Build failed: ' + (res && res.error ? res.error : 'Unknown error'), 'err');
            return;
          }
          var builtPath = res.scene_path || scenePath;
          state.doneSteps[2] = true;
          el('stepMeta2').textContent = 'Built -> ' + baseName(builtPath);
          el('attachPlayerInput').value = builtPath;
          el('armedSceneOutInput').value = builtPath;
          el('stepMeta3').textContent = 'Target: ' + baseName(builtPath);
          updateRailSummary();
          refreshProjectState();
          if (res.logs) {
            for (var i = 0; i < res.logs.length; i++) appendLog(res.logs[i], 'ok');
          }
          appendLog('Saved player scene: ' + builtPath, 'ok');
        }).catch(function () {
          el('btnRunJob2').disabled = false;
          appendLog('Connection error while building player scene.', 'err');
        });
      });

      el('btnGoStep3').addEventListener('click', function () { setStep(3); });

      // ==================== PRIMARY JOB 3 ACTION ====================
      el('btnRunJob3').addEventListener('click', function () {
        var playerScene = el('attachPlayerInput').value.trim();
        var weaponPath = el('weaponPathInput').value.trim();
        var outScene = el('armedSceneOutInput').value.trim() || playerScene;
        if (!playerScene || !weaponPath) {
          appendLog('Both Player Scene (.tscn) and ForgeArm Weapon (.glb) are required.', 'err');
          return;
        }
        el('btnRunJob3').disabled = true;
        appendLog('Attaching ' + baseName(weaponPath) + ' onto ' + baseName(playerScene) + '...');

        var payload = {
          player_scene_path: playerScene,
          weapon_path: weaponPath,
          output_scene_path: outScene,
          open_after_build: el('chkOpenStep3').checked,
          grip_config: {
            enabled: el('chkGripEnabled').checked,
            aim_align_weapon: el('chkAimAlignWeapon').checked,
            pose_right_aim_arm: el('chkPoseRightArm').checked
          },
          weapon_config: {
            enable_weapon_rig: el('chkEnableWeaponRig').checked,
            muzzle_flash: el('chkMuzzleFlash').checked,
            recoil_enabled: el('chkRecoil').checked,
            recoil_kick_back: parseFloat(el('recoilKickInput').value) || 0.035,
            recoil_pitch_deg: parseFloat(el('recoilPitchInput').value) || 3.6,
            fire_rate_rps: parseFloat(el('fireRateInput').value) || 9.5,
            ads_fov: parseFloat(el('adsFovInput').value) || 52
          }
        };

        apiFetch('/api/attach-weapon', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        }).then(function (res) {
          el('btnRunJob3').disabled = false;
          if (!res || !res.ok) {
            appendLog('Attach failed: ' + (res && res.error ? res.error : 'Unknown error'), 'err');
            return;
          }
          state.doneSteps[3] = true;
          el('stepMeta3').textContent = 'Armed -> ' + baseName(res.scene_path || outScene);
          refreshProjectState();
          updateRailSummary();
          if (res.logs) {
            for (var i = 0; i < res.logs.length; i++) appendLog(res.logs[i], 'ok');
          }
          appendLog('Weapon attached to ' + (res.scene_path || outScene), 'ok');
        }).catch(function () {
          el('btnRunJob3').disabled = false;
          appendLog('Connection error while attaching weapon.', 'err');
        });
      });

      // Boot
      renderAnimFileList();
      renderAnimTable();
      renderInputTable();
      selectPresetCard('tactical_shooter');
      setStep(1);
      refreshProjectState();
    })();
  </script>
</body>
</html>
`;

export function buildWebStudioHtml(): string {
  return WEB_STUDIO_HTML;
}


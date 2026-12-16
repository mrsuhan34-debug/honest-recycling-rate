import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, Eye, Pause, Play, RotateCcw } from 'lucide-react';
import type { AuditResult } from '../engine/audit';
import {
  createInboundTruckGroup,
  createMrfFacilityGroup,
  createOutdoorYardEnvironment,
  createOutboundTrailerGroup,
  createSharedMaterials,
} from '../scene/models';
import { createProceduralTextures } from '../scene/textures';

export interface FacilityScene3DProps {
  audit: AuditResult;
  phantomEnabled: boolean;
  doubleCountEnabled: boolean;
  onTogglePhantom?: () => void;
  onToggleDoubleCount?: () => void;
  compact?: boolean;
}

type CameraPresetKey = 'overview' | 'inbound' | 'outbound' | 'top';

const CAMERA_PRESETS: Record<
  CameraPresetKey,
  { label: string; pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: {
    label: 'Overview',
    pos: [17.5, 13.5, 22.5],
    target: [1.5, 1.8, 0.5],
  },
  inbound: {
    label: 'Inbound Scale',
    pos: [-18.0, 7.8, 12.0],
    target: [-9.2, 1.4, 0.0],
  },
  outbound: {
    label: 'Outbound & Phantoms',
    pos: [21.0, 8.6, 13.0],
    target: [10.5, 1.5, -1.6],
  },
  top: {
    label: 'Site Plan',
    pos: [0.5, 31.0, 12.5],
    target: [0.5, 0.0, 0.0],
  },
};

const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const FacilityScene3D: React.FC<FacilityScene3DProps> = ({
  audit,
  phantomEnabled,
  doubleCountEnabled,
  onTogglePhantom,
  onToggleDoubleCount,
  compact = false,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [preset, setPreset] = useState<CameraPresetKey>('overview');
  const [paused, setPaused] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglError, setWebglError] = useState<string | null>(null);

  const simStateRef = useRef({
    audit,
    phantomEnabled,
    doubleCountEnabled,
    paused: false,
    cameraPreset: 'overview' as CameraPresetKey,
    transitionActive: false,
  });

  useEffect(() => {
    simStateRef.current.audit = audit;
    simStateRef.current.phantomEnabled = phantomEnabled;
    simStateRef.current.doubleCountEnabled = doubleCountEnabled;
  }, [audit, phantomEnabled, doubleCountEnabled]);

  useEffect(() => {
    simStateRef.current.paused = paused;
  }, [paused]);

  const selectPreset = (next: CameraPresetKey) => {
    setPreset(next);
    simStateRef.current.cameraPreset = next;
    simStateRef.current.transitionActive = true;
  };

  useEffect(() => {
    if (compact) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [compact]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
      return;
    }

    const width = Math.max(300, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Warm architectural studio drafting backdrop matching archival paper
    const scene = new THREE.Scene();
    const studioBg = new THREE.Color(0xeceae2);
    scene.background = studioBg;
    scene.fog = new THREE.FogExp2(0xeceae2, 0.0066);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.25, 220);
    const initPreset = CAMERA_PRESETS.overview;
    camera.position.set(...initPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.minDistance = 8;
    controls.maxDistance = 54;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.update();

    const onControlStart = () => {
      simStateRef.current.transitionActive = false;
    };
    controls.addEventListener('start', onControlStart);

    // Architectural studio 3-point lighting rig
    const hemiLight = new THREE.HemisphereLight(0xfdfcf8, 0x7a766b, 0.9);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff6e5, 1.55);
    sunLight.position.set(18, 26, 16);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 70;
    sunLight.shadow.camera.left = -24;
    sunLight.shadow.camera.right = 24;
    sunLight.shadow.camera.top = 20;
    sunLight.shadow.camera.bottom = -20;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xd9e6f2, 0.4);
    rimLight.position.set(-16, 10, -18);
    scene.add(rimLight);

    const textures = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
    const mats = createSharedMaterials(textures, isSoftwareGl);

    const yard = createOutdoorYardEnvironment(mats);
    scene.add(yard);

    const { group: mrf, cycloneRotor, residueHeap } = createMrfFacilityGroup(mats);
    scene.add(mrf);

    const inboundTrucks = [0, 1, 2].map(() => {
      const t = createInboundTruckGroup(mats);
      scene.add(t);
      return t;
    });

    const outboundTrailers = [0, 1, 2].map((i) => {
      const t = createOutboundTrailerGroup(mats, 'honest', i);
      scene.add(t);
      return t;
    });

    const phantomTrailers = [0, 1, 2].map((i) => {
      const t = createOutboundTrailerGroup(mats, 'phantom', i);
      t.visible = false;
      scene.add(t);
      return t;
    });

    const duplicateTrailers = [0, 1].map((i) => {
      const t = createOutboundTrailerGroup(mats, 'duplicate', i);
      t.visible = false;
      scene.add(t);
      return t;
    });

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context lost. Switch views or refresh to restore.');
    };
    const onContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const resizeObserver = new ResizeObserver(() => {
      if (!mountRef.current) return;
      const w = Math.max(300, mountRef.current.clientWidth);
      const h = Math.max(260, mountRef.current.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let simTime = 0;
    let lastNow = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastNow) / 1000);
      lastNow = now;

      const st = simStateRef.current;
      if (!st.paused) {
        simTime += dt;
      }

      if (st.transitionActive) {
        const pDef = CAMERA_PRESETS[st.cameraPreset];
        _camGoalPos.set(...pDef.pos);
        _camGoalTarget.set(...pDef.target);
        const alpha = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_camGoalPos, alpha);
        controls.target.lerp(_camGoalTarget, alpha);
        if (
          camera.position.distanceToSquared(_camGoalPos) < 0.02 &&
          controls.target.distanceToSquared(_camGoalTarget) < 0.02
        ) {
          camera.position.copy(_camGoalPos);
          controls.target.copy(_camGoalTarget);
          st.transitionActive = false;
        }
      }

      cycloneRotor.rotation.y = simTime * 2.1;

      const contam = st.audit.totals.contaminationRate;
      const heapScaleY = Math.max(0.35, Math.min(1.65, contam * 4.5));
      residueHeap.scale.y = heapScaleY;
      residueHeap.position.y = 0.55 + heapScaleY * 0.45;

      for (let i = 0; i < inboundTrucks.length; i++) {
        const phase = (simTime * 0.14 + i / inboundTrucks.length) % 1;
        inboundTrucks[i].position.set(-27 + phase * 20.5, 0, 0.25);
      }

      for (let i = 0; i < outboundTrailers.length; i++) {
        const phase = (simTime * 0.13 + i / outboundTrailers.length) % 1;
        outboundTrailers[i].position.set(6.8 + phase * 20.7, 0, -0.2);
      }

      const unexplainedRatio =
        st.audit.massBalance.unexplainedTons / Math.max(1, st.audit.totals.inboundTons);
      const showPhantoms = st.phantomEnabled || unexplainedRatio > 0.05;
      const activePhantomCount = showPhantoms
        ? unexplainedRatio > 0.2
          ? 3
          : unexplainedRatio > 0.08
          ? 2
          : 1
        : 0;

      for (let i = 0; i < phantomTrailers.length; i++) {
        const active = i < activePhantomCount;
        phantomTrailers[i].visible = active;
        if (active) {
          const phase = (simTime * 0.16 + i / Math.max(1, activePhantomCount)) % 1;
          phantomTrailers[i].position.set(
            5.5 + phase * 22.0,
            0.05 + Math.sin(simTime * 2 + i) * 0.04,
            -4.6
          );
        }
      }

      const showDuplicates =
        st.doubleCountEnabled ||
        (st.audit.duplicates.status !== 'Pass' && st.audit.duplicates.status !== 'Unavailable');
      for (let i = 0; i < duplicateTrailers.length; i++) {
        duplicateTrailers[i].visible = showDuplicates;
        if (showDuplicates) {
          const base = outboundTrailers[i];
          duplicateTrailers[i].position.set(
            base.position.x - 0.55,
            0.22,
            base.position.z + 1.55
          );
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      envTarget.dispose();
      textures.dispose();
      mats.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.LineSegments) {
          obj.geometry.dispose();
        }
      });
      renderer.dispose();
    };
  }, []);

  const unexplainedTons = Math.round(audit.massBalance.unexplainedTons);
  const hasPhantomExcess = phantomEnabled || unexplainedTons > 400;

  return (
    <div
      data-testid="mrf-3d-viewport"
      className={`relative w-full overflow-hidden bg-[#ECEAE2] ${
        compact ? 'h-[360px] rounded-2xl border border-[#E5E2DA]' : 'h-[calc(100vh-60px)] min-h-[540px]'
      }`}
    >
      <div ref={mountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#FAF9F6] p-6 text-center">
          <div className="max-w-md rounded-2xl border border-[#E5E2DA] bg-white p-6 shadow-sm">
            <h3 className="font-display text-lg font-semibold text-[#111111]">
              3D View Unavailable
            </h3>
            <p className="mt-2 text-sm text-[#57534E]">{webglError}</p>
          </div>
        </div>
      )}

      {/* Airy Telemetry Card */}
      <div
        className="pointer-events-auto absolute top-4 left-4 z-10 max-w-xs rounded-2xl border border-[#E5E2DA] px-4 py-3 shadow-sm"
        style={{ backgroundColor: 'rgba(255, 255, 255, 0.94)' }}
      >
        <div className="text-[11px] font-semibold text-[#57534E]">
          Recycling Plant · 12-Month Flow
        </div>
        <div className="mt-1.5 flex items-baseline gap-2.5 font-mono text-xs tabular-nums text-[#111111]">
          <span>IN {Math.round(audit.totals.inboundTons).toLocaleString()} t</span>
          <span aria-hidden="true" className="text-[#A8A29E]">/</span>
          <span>OUT {Math.round(audit.totals.shippedTons).toLocaleString()} t</span>
        </div>
        <div className="mt-1 flex items-center gap-2 font-mono text-xs tabular-nums">
          <span
            className={
              hasPhantomExcess ? 'font-semibold text-[#C8281F]' : 'font-semibold text-[#1B5E3A]'
            }
          >
            {hasPhantomExcess
              ? `+${unexplainedTons.toLocaleString()} t ghost loads`
              : 'Everything adds up'}
          </span>
          <span aria-hidden="true" className="text-[#A8A29E]">·</span>
          <span className="text-[#57534E]">z = {audit.massBalance.zScore.toFixed(1)}</span>
        </div>
      </div>

      {/* Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center px-3">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          aria-expanded={!dockCollapsed}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-xl border border-[#E5E2DA] px-3.5 py-1.5 text-xs font-medium text-[#111111] shadow-xs transition-colors hover:bg-[#FAF9F6] whitespace-nowrap shrink-0"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.96)' }}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5" />
              Controls
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5" />
              Hide controls
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-[#E5E2DA] px-3.5 py-2.5 shadow-sm max-w-[min(920px,95vw)]"
            style={{ backgroundColor: 'rgba(255, 255, 255, 0.96)' }}
          >
            <div className="flex items-center rounded-xl border border-[#E5E2DA] bg-[#F4F2EC] p-0.5">
              {(Object.keys(CAMERA_PRESETS) as CameraPresetKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => selectPreset(key)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    preset === key
                      ? 'bg-[#111111] text-[#FAF9F6]'
                      : 'text-[#57534E] hover:text-[#111111]'
                  }`}
                >
                  {CAMERA_PRESETS[key].label}
                </button>
              ))}
            </div>

            <div className="h-4 w-px bg-[#E5E2DA] hidden sm:block" aria-hidden="true" />

            {onTogglePhantom && (
              <button
                type="button"
                onClick={onTogglePhantom}
                className={`rounded-xl border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  phantomEnabled
                    ? 'border-[#C8281F] bg-[#C8281F] text-[#FAF9F6]'
                    : 'border-[#D6D3CB] bg-white text-[#111111] hover:border-[#111111]'
                }`}
              >
                Ghost trucks: {phantomEnabled ? 'ON' : 'OFF'}
              </button>
            )}

            {onToggleDoubleCount && (
              <button
                type="button"
                onClick={onToggleDoubleCount}
                className={`rounded-xl border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  doubleCountEnabled
                    ? 'border-[#A65E00] bg-[#A65E00] text-[#FAF9F6]'
                    : 'border-[#D6D3CB] bg-white text-[#111111] hover:border-[#111111]'
                }`}
              >
                Clones: {doubleCountEnabled ? 'ON' : 'OFF'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Resume facility animation' : 'Pause facility animation'}
              className="inline-flex items-center gap-1 rounded-xl border border-[#D6D3CB] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111] whitespace-nowrap shrink-0"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              {paused ? 'Play' : 'Pause'}
            </button>

            <button
              type="button"
              onClick={() => selectPreset('overview')}
              aria-label="Reset camera view"
              className="inline-flex items-center gap-1 rounded-xl border border-[#D6D3CB] bg-white px-2.5 py-1 text-xs font-medium text-[#111111] hover:border-[#111111] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>

            <span className="hidden xl:inline-flex items-center gap-1 text-[11px] text-[#57534E] pl-1">
              <Eye className="h-3.5 w-3.5" />
              Drag · Scroll
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

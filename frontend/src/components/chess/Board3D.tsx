import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { ContactShadows, OrbitControls, Sparkles, Stars } from "@react-three/drei";
import * as THREE from "three";
import { piecesOf, FILES, type BoardRenderProps, type BoardPiece } from "@/lib/chessUtil";
import { useSettings, type CameraPreset, type PieceStyle3D } from "@/lib/settings";
import { THEMES } from "./Board2D";

const V = (pts: [number, number][]) => pts.map(([x, y]) => new THREE.Vector2(x, y));
const BASE: [number, number][] = [[0, 0], [0.36, 0], [0.37, 0.03], [0.36, 0.06], [0.32, 0.09], [0.32, 0.12], [0.26, 0.16]];

// Staunton-style silhouettes (radius, height)
const PROFILES: Record<string, THREE.Vector2[]> = {
  p: V([...BASE.map(([r, h]) => [r * 0.9, h] as [number, number]), [0.19, 0.21], [0.15, 0.29], [0.12, 0.39], [0.11, 0.44], [0.2, 0.46], [0.21, 0.49], [0.12, 0.51], [0.1, 0.54], [0, 0.55]]),
  r: V([...BASE, [0.22, 0.22], [0.2, 0.36], [0.2, 0.5], [0.22, 0.58], [0.28, 0.62], [0.28, 0.82], [0.2, 0.82], [0.2, 0.76], [0, 0.76]]),
  n: V([...BASE, [0.23, 0.2], [0.24, 0.24], [0, 0.24]]),
  b: V([...BASE, [0.19, 0.24], [0.14, 0.38], [0.11, 0.55], [0.2, 0.58], [0.21, 0.61], [0.12, 0.63], [0.15, 0.68], [0.185, 0.77], [0.175, 0.85], [0.12, 0.93], [0.05, 0.98], [0, 0.99]]),
  q: V([...BASE, [0.21, 0.25], [0.15, 0.48], [0.12, 0.67], [0.22, 0.7], [0.23, 0.73], [0.13, 0.76], [0.15, 0.83], [0.21, 0.98], [0.245, 1.04], [0.19, 1.05], [0.12, 1.08], [0, 1.1]]),
  k: V([...BASE, [0.21, 0.25], [0.15, 0.52], [0.13, 0.71], [0.23, 0.74], [0.24, 0.77], [0.14, 0.8], [0.16, 0.87], [0.225, 1.03], [0.2, 1.07], [0.12, 1.09], [0.1, 1.13], [0, 1.14]]),
};

const knightGeometry = (() => {
  const s = new THREE.Shape();
  const pts: [number, number][] = [[-0.2, 0], [0.2, 0], [0.17, 0.12], [0.11, 0.24], [0.17, 0.32], [0.28, 0.4], [0.32, 0.47], [0.3, 0.53], [0.2, 0.56], [0.13, 0.6], [0.1, 0.67], [0.06, 0.76], [0.02, 0.71], [-0.04, 0.73], [-0.1, 0.67], [-0.18, 0.55], [-0.23, 0.39], [-0.24, 0.2], [-0.22, 0.08]];
  s.moveTo(...pts[0]);
  pts.slice(1).forEach((p) => s.lineTo(...p));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 4, curveSegments: 8 });
  g.translate(0, 0, -0.1);
  g.computeVertexNormals();
  return g;
})();

const STYLES: Record<PieceStyle3D, { w: THREE.MeshPhysicalMaterialParameters; b: THREE.MeshPhysicalMaterialParameters; outline: string; detailW: string; detailB: string; name: string }> = {
  ivory_ebony: { name: "Ivory & Ebony", w: { color: "#F3E9D6", roughness: 0.38, metalness: 0.02, clearcoat: 0.5 }, b: { color: "#3A2E28", roughness: 0.28, metalness: 0.05, clearcoat: 0.9, clearcoatRoughness: 0.2 }, outline: "#D9C7A3", detailW: "#6B5B45", detailB: "#C8B48F" },
  marble_onyx: { name: "Marble & Onyx", w: { color: "#F8F8F6", roughness: 0.18, metalness: 0, clearcoat: 1 }, b: { color: "#27303D", roughness: 0.18, metalness: 0.15, clearcoat: 1 }, outline: "#A9BCD1", detailW: "#64748B", detailB: "#CBD5E1" },
  gold_silver: { name: "Gold & Gunmetal", w: { color: "#E0BC5E", roughness: 0.28, metalness: 0.85 }, b: { color: "#5A6272", roughness: 0.3, metalness: 0.8 }, outline: "#D6DCE6", detailW: "#7A5B12", detailB: "#E5E7EB" },
};


function cameraFor(preset: CameraPreset, orientation: "w" | "b"): [number, number, number] {
  const s = orientation === "w" ? 1 : -1;
  switch (preset) {
    case "black": return [0, 10.5, -9.2 * s];
    case "top": return [0, 15, 0.01 * s];
    case "side": return [11.5, 8, 0.5 * s];
    case "cinematic": return [9.5 * s, 5.2, 7.5 * s];
    default: return [0, 10.5, 9.2 * s];
  }
}

function pos(sq: string): [number, number] {
  const f = FILES.indexOf(sq[0]);
  const r = Number(sq[1]) - 1;
  return [f - 3.5, 3.5 - r];
}

function Piece({ piece, selected, onClick, onDown, accent, style, dragAt, animFrom }: { piece: BoardPiece; selected: boolean; onClick: (e: ThreeEvent<MouseEvent>) => void; onDown: (e: ThreeEvent<PointerEvent>) => void; accent: string; style: PieceStyle3D; dragAt: [number, number] | null; animFrom: string | null }) {
  const ref = useRef<THREE.Group>(null);
  const [sx, sz] = pos(piece.square);
  const cur = useRef<[number, number]>(animFrom ? pos(animFrom) : [sx, sz]);
  const [x, z] = cur.current;
  const white = piece.color === "w";
  const st = STYLES[style];
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const c = cur.current;
    if (dragAt) {
      c[0] = dragAt[0];
      c[1] = dragAt[1];
    } else {
      const k = Math.min(1, dt * 9);
      c[0] += (sx - c[0]) * k;
      c[1] += (sz - c[1]) * k;
    }
    const remaining = Math.hypot(sx - c[0], sz - c[1]);
    const ty = dragAt ? 0.55 : (selected ? 0.32 : 0.05) + Math.min(0.45, remaining * 0.22);
    g.position.y += (ty - g.position.y) * Math.min(1, dt * 12);
    g.position.x = c[0];
    g.position.z = c[1];
  });
  const params = white ? st.w : st.b;
  const mat = <meshPhysicalMaterial {...params} emissive={selected ? accent : white ? "#000000" : "#120d0a"} emissiveIntensity={selected ? 0.35 : 0.25} />;
  const detail = <meshStandardMaterial color={white ? st.detailW : st.detailB} roughness={0.5} />;
  const outline = !white && <meshBasicMaterial color={st.outline} side={THREE.BackSide} transparent opacity={0.55} />;
  return (
    <group ref={ref} position={[x, 0.05, z]} onClick={onClick} onPointerDown={onDown} rotation={[0, white ? 0 : Math.PI, 0]}>
      <mesh castShadow receiveShadow>
        <latheGeometry args={[PROFILES[piece.type], 40]} />
        {mat}
      </mesh>
      {outline && (
        <mesh scale={[1.06, 1.025, 1.06]} position={[0, -0.005, 0]}>
          <latheGeometry args={[PROFILES[piece.type], 24]} />
          {outline}
        </mesh>
      )}
      {piece.type === "p" && (
        <mesh castShadow position={[0, 0.64, 0]}>
          <sphereGeometry args={[0.135, 24, 24]} />
          {mat}
        </mesh>
      )}
      {piece.type === "r" &&
        [0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2;
          return (
            <mesh key={i} castShadow position={[Math.cos(a) * 0.235, 0.87, Math.sin(a) * 0.235]} rotation={[0, -a, 0]}>
              <boxGeometry args={[0.09, 0.1, 0.12]} />
              {mat}
            </mesh>
          );
        })}
      {piece.type === "n" && (
        <group position={[0, 0.22, 0]} rotation={[0, Math.PI / 2, 0]}>
          <mesh castShadow geometry={knightGeometry}>{mat}</mesh>
          {outline && <mesh geometry={knightGeometry} scale={[1.07, 1.04, 1.25]}>{outline}</mesh>}
          {[-1, 1].map((sd) => (
            <mesh key={sd} position={[0.14, 0.46, sd * 0.135]}>
              <sphereGeometry args={[0.028, 12, 12]} />
              {detail}
            </mesh>
          ))}
        </group>
      )}
      {piece.type === "b" && (
        <>
          <mesh castShadow position={[0, 1.03, 0]}>
            <sphereGeometry args={[0.055, 16, 16]} />
            {mat}
          </mesh>
          <mesh position={[0.05, 0.84, 0]} rotation={[0, 0, -0.65]}>
            <boxGeometry args={[0.025, 0.2, 0.38]} />
            {detail}
          </mesh>
        </>
      )}
      {piece.type === "q" && (
        <>
          {[...Array(9)].map((_, i) => {
            const a = (i / 9) * Math.PI * 2;
            return (
              <mesh key={i} castShadow position={[Math.cos(a) * 0.215, 1.07, Math.sin(a) * 0.215]}>
                <sphereGeometry args={[0.04, 12, 12]} />
                {mat}
              </mesh>
            );
          })}
          <mesh castShadow position={[0, 1.16, 0]}>
            <sphereGeometry args={[0.07, 16, 16]} />
            {mat}
          </mesh>
        </>
      )}
      {piece.type === "k" && (
        <group position={[0, 1.25, 0]}>
          <mesh castShadow><boxGeometry args={[0.065, 0.24, 0.065]} />{mat}</mesh>
          <mesh castShadow position={[0, 0.03, 0]}><boxGeometry args={[0.18, 0.06, 0.065]} />{mat}</mesh>
        </group>
      )}
    </group>
  );
}

function CameraRig({ target, reduced }: { target: [number, number, number]; reduced: boolean }) {
  const { camera } = useThree();
  const vec = useMemo(() => new THREE.Vector3(...target), [target]);
  const anim = useRef(true);
  const last = useRef(target.join(","));
  if (last.current !== target.join(",")) {
    last.current = target.join(",");
    anim.current = true;
  }
  useFrame((_, dt) => {
    if (!anim.current) return;
    if (reduced) {
      camera.position.copy(vec);
      anim.current = false;
    } else {
      camera.position.lerp(vec, Math.min(1, dt * 3));
      if (camera.position.distanceTo(vec) < 0.05) anim.current = false;
    }
    camera.lookAt(0, 0, 0);
  });
  return null;
}

function useLabelTexture(text: string) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#F7E7C6";
    ctx.font = "bold 92px 'JetBrains Mono Variable', ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 70);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 8;
    return t;
  }, [text]);
}

function Label({ text, position, rotZ }: { text: string; position: [number, number, number]; rotZ: number }) {
  const tex = useLabelTexture(text);
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, rotZ]}>
      <planeGeometry args={[0.5, 0.5]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} />
    </mesh>
  );
}

function Coords({ orientation }: { orientation: "w" | "b" }) {
  const rot = orientation === "w" ? 0 : Math.PI;
  const e = 4.42;
  return (
    <group data-testid="coords-3d">
      {FILES.map((f, i) => (
        <group key={f}>
          <Label text={f.toUpperCase()} position={[i - 3.5, 0.012, e]} rotZ={rot} />
          <Label text={f.toUpperCase()} position={[i - 3.5, 0.012, -e]} rotZ={rot} />
        </group>
      ))}
      {[...Array(8)].map((_, i) => (
        <group key={i}>
          <Label text={String(i + 1)} position={[-e, 0.012, 3.5 - i]} rotZ={rot} />
          <Label text={String(i + 1)} position={[e, 0.012, 3.5 - i]} rotZ={rot} />
        </group>
      ))}
    </group>
  );
}

function ArrowMesh({ from, to, color }: { from: string; to: string; color: string }) {
  const [x1, z1] = pos(from);
  const [x2, z2] = pos(to);
  const dx = x2 - x1, dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const ang = Math.atan2(dx, dz);
  return (
    <group position={[x1, 0.14, z1]} rotation={[0, ang, 0]}>
      <mesh position={[0, 0, (len - 0.35) / 2]}>
        <boxGeometry args={[0.14, 0.03, Math.max(0.1, len - 0.35)]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0, len - 0.2]} rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.24, 0.42, 3]} />
        <meshBasicMaterial color={color} transparent opacity={0.92} toneMapped={false} />
      </mesh>
    </group>
  );
}

function Backdrop({ kind, reduced }: { kind: string; reduced: boolean }) {
  if (kind === "neon_grid") {
    return (
      <>
        <color attach="background" args={["#050a18"]} />
        <fog attach="fog" args={["#050a18", 16, 38]} />
        <gridHelper args={[80, 80, "#0EA5E9", "#0c4a6e"]} position={[0, -0.6, 0]} />
        <pointLight position={[-7, 4, -7]} color="#38BDF8" intensity={35} />
        <pointLight position={[7, 4, 7]} color="#A855F7" intensity={20} />
        {!reduced && <Sparkles count={60} scale={[18, 6, 18]} size={2} speed={0.3} color="#38BDF8" />}
      </>
    );
  }
  if (kind === "great_hall") {
    return (
      <>
        <color attach="background" args={["#1a1008"]} />
        <fog attach="fog" args={["#1a1008", 14, 32]} />
        {[...Array(8)].map((_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 11, 3, Math.sin(a) * 11]}>
              <cylinderGeometry args={[0.5, 0.6, 8, 16]} />
              <meshStandardMaterial color="#3b2a1a" roughness={0.8} />
            </mesh>
          );
        })}
        <pointLight position={[0, 7, 0]} color="#FBBF24" intensity={25} />
        {!reduced && <Sparkles count={80} scale={[20, 8, 20]} size={3} speed={0.2} color="#FCD34D" />}
      </>
    );
  }
  return (
    <>
      <color attach="background" args={["#070a12"]} />
      <fog attach="fog" args={["#070a12", 18, 42]} />
      <Stars radius={60} depth={30} count={reduced ? 800 : 2500} factor={3} fade speed={reduced ? 0 : 0.6} />
    </>
  );
}

export default function Board3D(p: BoardRenderProps) {
  const { settings } = useSettings();
  const t = THEMES[settings.theme] ?? THEMES.royal_wood;
  const style = (settings.pieceStyle3d ?? "ivory_ebony") as PieceStyle3D;
  const pieces = piecesOf(p.fen);
  const preset: CameraPreset = settings.camera;
  const camPos = cameraFor(preset, p.orientation);
  const [drag, setDrag] = useState<{ from: string; x: number; z: number; moved: boolean } | null>(null);
  const lastDrop = useRef<string | null>(null);
  if (p.lastMove && lastDrop.current && p.lastMove[1] !== lastDrop.current) lastDrop.current = null;
  const animFrom = (sq: string) => (!settings.reducedMotion && p.lastMove && p.lastMove[1] === sq && lastDrop.current !== sq ? p.lastMove[0] : null);
  const click = (sq: string) => (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    p.onSquare(sq);
  };
  const down = (sq: string) => (e: ThreeEvent<PointerEvent>) => {
    if (!p.canDrag(sq)) return;
    e.stopPropagation();
    const [x, z] = pos(sq);
    setDrag({ from: sq, x, z, moved: false });
  };
  const dragMove = (e: ThreeEvent<PointerEvent>) => {
    if (!drag) return;
    const [ox, oz] = pos(drag.from);
    const moved = drag.moved || Math.hypot(e.point.x - ox, e.point.z - oz) > 0.35;
    if (moved && !drag.moved) p.onDragStart(drag.from);
    setDrag({ ...drag, x: e.point.x, z: e.point.z, moved });
  };
  useEffect(() => {
    if (!drag) return;
    const clear = () => setTimeout(() => setDrag(null), 0);
    window.addEventListener("pointerup", clear, { once: true });
    return () => window.removeEventListener("pointerup", clear);
  }, [drag?.from]);
  const dragEnd = (e: ThreeEvent<PointerEvent>) => {
    const d = drag;
    setDrag(null);
    if (!d?.moved) return;
    const f = Math.round(e.point.x + 3.5);
    const r = Math.round(3.5 - e.point.z);
    if (f < 0 || f > 7 || r < 0 || r > 7) return;
    const to = `${FILES[f]}${r + 1}`;
    if (to !== d.from) {
      lastDrop.current = to;
      p.onDrop(d.from, to);
    }
  };
  return (
    <div className="relative aspect-square w-full overflow-hidden rounded-xl ring-1 ring-white/10" data-testid="board-3d">
      <Canvas shadows dpr={[1, 2]} camera={{ position: camPos, fov: 40 }} gl={{ toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.15 }}>
        <Backdrop kind={settings.backdrop} reduced={settings.reducedMotion} />
        <ambientLight intensity={0.5} />
        <hemisphereLight args={["#fff6e5", "#1b2233", 0.7]} />
        <spotLight position={[4, 13, 6]} angle={0.55} penumbra={0.7} intensity={320} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} color="#fff3dd" />
        <directionalLight position={[0, 7, -11]} intensity={1.4} color="#cfe3ff" />
        <directionalLight position={[-8, 5, 6]} intensity={0.6} color="#ffe9c7" />
        <CameraRig target={camPos} reduced={settings.reducedMotion} />
        <OrbitControls makeDefault enabled={!drag} enablePan={false} minDistance={7} maxDistance={20} maxPolarAngle={Math.PI / 2.2} autoRotate={preset === "cinematic" && !settings.reducedMotion} autoRotateSpeed={0.4} />
        <mesh position={[0, -0.2, 0]} receiveShadow>
          <boxGeometry args={[9.5, 0.4, 9.5]} />
          <meshStandardMaterial color={t.frame} metalness={0.25} roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.002, 0]}>
          <boxGeometry args={[8.16, 0.01, 8.16]} />
          <meshStandardMaterial color={t.accent} emissive={t.accent} emissiveIntensity={0.25} />
        </mesh>
        {settings.showCoords && <Coords orientation={p.orientation} />}
        {[...Array(64)].map((_, i) => {
          const f = i % 8, r = Math.floor(i / 8);
          const sq = `${FILES[f]}${r + 1}`;
          const light = (f + r) % 2 === 1;
          const [x, z] = pos(sq);
          const mark = p.marks[sq];
          const highlight = p.selected === sq ? t.accent : p.lastMove?.includes(sq) ? "#FACC15" : p.checkSquare === sq ? "#EF4444" : null;
          return (
            <group key={sq}>
              <mesh position={[x, 0, z]} receiveShadow onClick={click(sq)}>
                <boxGeometry args={[1, 0.1, 1]} />
                <meshStandardMaterial color={light ? t.light : t.dark} roughness={0.6} metalness={0.05} emissive={highlight ?? "#000"} emissiveIntensity={highlight ? 0.45 : 0} />
              </mesh>
              {mark && (
                <mesh position={[x, 0.056, z]} rotation={[-Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[0.96, 0.96]} />
                  <meshBasicMaterial color={mark.includes("52,211") ? "#34D399" : mark.includes("248,113") ? "#F87171" : mark.includes("56,189") ? "#38BDF8" : "#FBBF24"} transparent opacity={0.5} toneMapped={false} />
                </mesh>
              )}
              {p.targets.includes(sq) && (
                <mesh position={[x, 0.07, z]} rotation={[-Math.PI / 2, 0, 0]} onClick={click(sq)}>
                  <circleGeometry args={[0.16, 24]} />
                  <meshBasicMaterial color="#1f2937" transparent opacity={0.55} />
                </mesh>
              )}
            </group>
          );
        })}
        {pieces.map((pc) => (
          <Piece key={`${pc.color}${pc.type}${pc.square}`} piece={pc} selected={p.selected === pc.square} onClick={click(pc.square)} onDown={down(pc.square)} accent={t.accent} style={style} dragAt={drag?.moved && drag.from === pc.square ? [drag.x, drag.z] : null} animFrom={animFrom(pc.square)} />
        ))}
        {drag && (
          <mesh position={[0, 0.12, 0]} rotation={[-Math.PI / 2, 0, 0]} onPointerMove={dragMove} onPointerUp={dragEnd} onPointerLeave={() => !drag.moved && setDrag(null)}>
            <planeGeometry args={[30, 30]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
        )}
        {p.threats.map((sq) => {
          const [x, z] = pos(sq);
          return (
            <mesh key={`th-${sq}`} position={[x, 0.065, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.36, 0.47, 32]} />
              <meshBasicMaterial color="#EF4444" toneMapped={false} />
            </mesh>
          );
        })}
        {p.arrows.map((a, i) => <ArrowMesh key={i} {...a} />)}
        <ContactShadows position={[0, -0.41, 0]} opacity={0.6} scale={14} blur={2.5} far={4} />
      </Canvas>
    </div>
  );
}

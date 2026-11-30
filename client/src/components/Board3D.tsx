import {
  GOAL,
  RING_SIZE,
  START_OFFSETS,
  isSafeCell,
  isSlipstreamCell,
  isThreadCell,
  playerIndexOf,
  type GameState,
  type Piece,
} from '@twill/engine'
import { OrbitControls, RoundedBox, Stars } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { COLOR_HEX } from '../lib/colors'

const RING_RADIUS = 6.2

function angleForRing(cell: number): number {
  return (cell / RING_SIZE) * Math.PI * 2
}

function ringPosition(cell: number, radius = RING_RADIUS): [number, number, number] {
  const angle = angleForRing(cell)
  return [Math.sin(angle) * radius, 0, Math.cos(angle) * radius]
}

function piecePosition(state: GameState, piece: Piece, slot: number): [number, number, number] {
  const playerIndex = playerIndexOf(state, piece.playerId)
  const startAngle = (START_OFFSETS[playerIndex] / RING_SIZE) * Math.PI * 2

  if (piece.progress < 0) {
    const angle = startAngle + (slot - 1) * 0.16
    return [Math.sin(angle) * 8.5, 0.42, Math.cos(angle) * 8.5]
  }
  if (piece.progress >= GOAL) {
    const angle = startAngle + (slot - 1) * 0.42
    return [Math.sin(angle) * 1.05, 0.62, Math.cos(angle) * 1.05]
  }
  if (piece.progress >= RING_SIZE) {
    const lane = piece.progress - RING_SIZE
    const radius = 5.05 - lane * 1.05
    const angle = startAngle + (slot - 1) * 0.1
    return [Math.sin(angle) * radius, 0.42, Math.cos(angle) * radius]
  }
  const cell = (START_OFFSETS[playerIndex] + piece.progress) % RING_SIZE
  const angle = angleForRing(cell)
  const spread = (slot - 1) * 0.26
  return [Math.sin(angle) * (RING_RADIUS + spread), 0.42, Math.cos(angle) * (RING_RADIUS + spread)]
}

function BoardCell({ cell, accent }: { cell: number; accent: string }) {
  const base = accent
  const safe = isSafeCell(cell)
  const thread = isThreadCell(cell)
  const slip = isSlipstreamCell(cell)
  const position = ringPosition(cell)
  const angle = angleForRing(cell)

  return (
    <group position={position} rotation={[0, angle, 0]}>
      <mesh receiveShadow position={[0, 0.05, 0]}>
        <boxGeometry args={[0.98, 0.14, 0.98]} />
        <meshStandardMaterial
          color={base}
          emissive={base}
          emissiveIntensity={safe ? 0.35 : 0.12}
          roughness={0.5}
          metalness={0.35}
          transparent
          opacity={safe ? 0.95 : 0.8}
        />
      </mesh>

      {safe && (
        <mesh position={[0, 0.13, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.28, 0.34, 24]} />
          <meshBasicMaterial color="#e2e8f0" transparent opacity={0.55} side={THREE.DoubleSide} />
        </mesh>
      )}

      {thread && (
        <mesh position={[0, 0.28, 0]}>
          <octahedronGeometry args={[0.12, 0]} />
          <meshStandardMaterial color="#2fe6a1" emissive="#2fe6a1" emissiveIntensity={1.6} />
        </mesh>
      )}

      {slip && (
        <mesh position={[0, 0.2, -0.04]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.16, 0.3, 3]} />
          <meshStandardMaterial color="#3aa7ff" emissive="#3aa7ff" emissiveIntensity={1.1} />
        </mesh>
      )}
    </group>
  )
}

function LaneCells({ startIndex, color }: { startIndex: number; color: string }) {
  const angle = (START_OFFSETS[startIndex] / RING_SIZE) * Math.PI * 2
  return (
    <group>
      {[0, 1, 2].map((lane) => {
        const radius = 5.05 - lane * 1.05
        return (
          <mesh
            key={lane}
            position={[Math.sin(angle) * radius, 0.04, Math.cos(angle) * radius]}
            rotation={[0, angle, 0]}
          >
            <boxGeometry args={[0.86, 0.12, 0.86]} />
            <meshStandardMaterial
              color={color}
              emissive={color}
              emissiveIntensity={0.3}
              transparent
              opacity={0.55}
              roughness={0.5}
            />
          </mesh>
        )
      })}
    </group>
  )
}

interface PieceMeshProps {
  position: [number, number, number]
  color: string
  active: boolean
  target: boolean
  dim: boolean
  onSelect: () => void
}

function PieceMesh({ position, color, active, target, dim, onSelect }: PieceMeshProps) {
  const group = useRef<THREE.Group>(null)
  useFrame(({ clock }) => {
    if (!group.current) return
    const lift = active ? Math.sin(clock.elapsedTime * 3.2) * 0.06 + 0.08 : 0
    group.current.position.y = position[1] + lift
  })

  return (
    <group ref={group} position={position} onClick={(event) => { event.stopPropagation(); onSelect() }}>
      <RoundedBox args={[0.6, 0.5, 0.6]} radius={0.14} smoothness={3} castShadow>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={active ? 0.7 : 0.25}
          roughness={0.32}
          metalness={0.3}
          transparent
          opacity={dim ? 0.45 : 1}
        />
      </RoundedBox>
      <mesh position={[0, 0.36, 0]}>
        <octahedronGeometry args={[0.11, 0]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={1.5} />
      </mesh>
      {(active || target) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.2, 0]}>
          <ringGeometry args={[0.44, 0.54, 24]} />
          <meshBasicMaterial color={target ? '#ffffff' : color} transparent opacity={0.8} side={THREE.DoubleSide} />
        </mesh>
      )}
    </group>
  )
}

const COIN_RADIUS = 9.55
const COIN_GEOMETRIES = ['tetrahedron', 'box', 'octahedron', 'torus', 'cone', 'sphere'] as const

/** A flat seat coin carrying that seat's unique emblem, one per player. */
function SeatCoin({ seat, color }: { seat: number; color: string }) {
  const angle = (START_OFFSETS[seat] / RING_SIZE) * Math.PI * 2
  const mark = COIN_GEOMETRIES[seat % COIN_GEOMETRIES.length]
  return (
    <group position={[Math.sin(angle) * COIN_RADIUS, 0.02, Math.cos(angle) * COIN_RADIUS]}>
      <mesh>
        <cylinderGeometry args={[0.56, 0.56, 0.12, 40]} />
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.4}
          metalness={0.8}
          roughness={0.22}
        />
      </mesh>
      <group position={[0, 0.16, 0]} rotation={[0, angle, 0]}>
        {mark === 'tetrahedron' && <tetrahedronGeometry args={[0.2, 0]} />}
        {mark === 'box' && <boxGeometry args={[0.26, 0.16, 0.26]} />}
        {mark === 'octahedron' && <octahedronGeometry args={[0.19, 0]} />}
        {mark === 'torus' && <torusGeometry args={[0.15, 0.05, 12, 24]} />}
        {mark === 'cone' && <coneGeometry args={[0.17, 0.28, 5]} />}
        {mark === 'sphere' && <sphereGeometry args={[0.16, 16, 16]} />}
        <meshStandardMaterial color="#0b1220" emissive={color} emissiveIntensity={0.35} roughness={0.4} />
      </group>
    </group>
  )
}

interface Board3DProps {
  state: GameState
  movablePieceIds: string[]
  targetPieceIds: string[]
  onSelect: (pieceId: string) => void
  onDiceClick?: () => void
}

/** Keeps the whole table (seats, coins, lanes) inside the canvas at any aspect ratio. */
function FitCamera() {
  const { camera, size } = useThree()
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera
    const aspect = Math.max(0.55, size.width / Math.max(1, size.height))
    const halfFov = (cam.fov * Math.PI) / 360
    const radius = 12.6
    const vertical = radius / Math.tan(halfFov)
    const horizontal = radius / (Math.tan(halfFov) * aspect)
    const distance = Math.max(vertical, horizontal) * 1.02
    const diagonal = distance * 0.7071
    cam.position.set(0, diagonal, diagonal)
    cam.lookAt(0, 0, 0)
    cam.updateProjectionMatrix()
  }, [camera, size.width, size.height])
  return null
}

export function Board3D({ state, movablePieceIds, targetPieceIds, onSelect }: Board3DProps) {
  return (
    <div className="h-full w-full overflow-hidden rounded-3xl border border-white/10 bg-[#050810]">
      <Canvas camera={{ position: [0, 18, 18], fov: 50 }} dpr={[1, 2]} shadows>
        <color attach="background" args={['#050810']} />
        <fog attach="fog" args={['#050810', 34, 70]} />
        <FitCamera />

        <ambientLight intensity={0.55} />
        <directionalLight position={[6, 14, 6]} intensity={1.1} castShadow />
        <pointLight position={[-8, 6, -6]} intensity={40} color="#3aa7ff" distance={30} />
        <pointLight position={[8, 6, 8]} intensity={30} color="#ff3d68" distance={30} />

        <Stars radius={70} depth={40} count={1400} factor={3} saturation={0} fade speed={0.4} />

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.14, 0]} receiveShadow>
          <circleGeometry args={[11.5, 64]} />
          <meshStandardMaterial color="#0a1020" roughness={0.85} metalness={0.2} />
        </mesh>

        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.12, 0]}>
          <ringGeometry args={[9.5, 9.62, 64]} />
          <meshBasicMaterial color="#1e2b45" />
        </mesh>

        {Array.from({ length: RING_SIZE }, (_, cell) => {
          const owner = state.players[Math.floor(cell / 6) % state.players.length]
          return <BoardCell key={cell} cell={cell} accent={owner ? COLOR_HEX[owner.color] : '#1e2b45'} />
        })}

        {state.players.map((player, seat) => (
          <SeatCoin key={player.id} seat={seat} color={COLOR_HEX[player.color]} />
        ))}

        {state.players.map((_, index) => (
          <LaneCells key={index} startIndex={index} color={COLOR_HEX[state.players[index].color]} />
        ))}

        <group>
          <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[1.9, 2.35, 48]} />
            <meshStandardMaterial color="#111a2c" emissive="#2fe6a1" emissiveIntensity={0.25} />
          </mesh>
          <mesh position={[0, 0.05, 0]}>
            <cylinderGeometry args={[1.15, 1.15, 0.14, 48]} />
            <meshStandardMaterial color="#0c1424" emissive="#3aa7ff" emissiveIntensity={0.3} roughness={0.4} />
          </mesh>
        </group>

        {state.pieces.map((piece) => {
          const slot = Number(piece.id.split(':')[1] ?? 0)
          const owner = state.players.find((p) => p.id === piece.playerId)
          if (!owner) return null
          return (
            <PieceMesh
              key={piece.id}
              position={piecePosition(state, piece, slot)}
              color={COLOR_HEX[owner.color]}
              active={movablePieceIds.includes(piece.id)}
              target={targetPieceIds.includes(piece.id)}
              dim={piece.progress >= GOAL}
              onSelect={() => onSelect(piece.id)}
            />
          )
        })}

        <OrbitControls
          enablePan={false}
          minDistance={10}
          maxDistance={60}
          minPolarAngle={0.25}
          maxPolarAngle={Math.PI / 2.2}
          autoRotate={state.phase === 'finished'}
          autoRotateSpeed={0.6}
        />
      </Canvas>
    </div>
  )
}

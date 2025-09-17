import { LitElement, css, html } from 'lit'
import { customElement, state } from 'lit/decorators.js'

type PendulumState = {
  theta1: number
  theta2: number
  omega1: number
  omega2: number
}

@customElement('double-pendulum-app')
export class DoublePendulumApp extends LitElement {
  static styles = css`
    :host {
      display: block;
      box-sizing: border-box;
      width: 100%;
      max-width: 1200px;
      margin: 0 auto;
      padding: 1rem;
      color: inherit;
    }
    .layout {
      display: grid;
      grid-template-columns: 1fr 320px;
      gap: 1rem;
    }
    .canvas-wrap {
      background: #111;
      border-radius: 12px;
      border: 1px solid #333;
      position: relative;
      aspect-ratio: 16 / 10;
      overflow: hidden;
    }
    canvas {
      width: 100%;
      height: 100%;
      display: block;
    }
    .panel {
      background: rgba(255,255,255,0.03);
      border: 1px solid #333;
      border-radius: 12px;
      padding: 1rem;
    }
    .row { display: grid; grid-template-columns: 1fr auto; gap: .5rem; align-items: center; }
    .row + .row { margin-top: .75rem; }
    input[type="range"] { width: 160px; }
    .buttons { display: flex; gap: .5rem; margin-top: 1rem; }
    button { padding: .5rem .8rem; border-radius: .5rem; border: 1px solid #444; background: #1a1a1a; color: inherit; cursor: pointer; }
    button:hover { border-color: #646cff; }
    .stats { font-size: .9rem; color: #aaa; margin-top: .5rem; }
    @media (max-width: 900px){ .layout{ grid-template-columns: 1fr; } }
  `

  private canvas?: HTMLCanvasElement
  private animationHandle: number | null = null
  private lastTimestamp = 0
  private trajectory: Array<{x:number,y:number}> = []

  // simulation params
  @state() private length1 = 160
  @state() private length2 = 160
  @state() private mass1 = 10
  @state() private mass2 = 10
  @state() private gravity = 1
  @state() private damping = 0.0005
  @state() private speedScale = 1

  @state() private running = false
  @state() private state: PendulumState = {
    theta1: Math.PI * 0.9,
    theta2: Math.PI * 0.3,
    omega1: 0,
    omega2: 0,
  }

  render() {
    return html`
      <div class="layout">
        <div class="canvas-wrap">
          <canvas id="sim" @click=${this.toggle}></canvas>
        </div>
        <div class="panel">
          <div class="row">
            <label>長さ1: ${this.length1.toFixed(0)}px</label>
            <input type="range" min="40" max="260" .value=${String(this.length1)} @input=${(e: Event)=> this.length1 = Number((e.target as HTMLInputElement).value)}>
          </div>
          <div class="row">
            <label>長さ2: ${this.length2.toFixed(0)}px</label>
            <input type="range" min="40" max="260" .value=${String(this.length2)} @input=${(e: Event)=> this.length2 = Number((e.target as HTMLInputElement).value)}>
          </div>
          <div class="row">
            <label>質量1: ${this.mass1.toFixed(0)}</label>
            <input type="range" min="1" max="30" .value=${String(this.mass1)} @input=${(e: Event)=> this.mass1 = Number((e.target as HTMLInputElement).value)}>
          </div>
          <div class="row">
            <label>質量2: ${this.mass2.toFixed(0)}</label>
            <input type="range" min="1" max="30" .value=${String(this.mass2)} @input=${(e: Event)=> this.mass2 = Number((e.target as HTMLInputElement).value)}>
          </div>
          <div class="row">
            <label>重力 g: ${this.gravity.toFixed(2)}</label>
            <input type="range" step="0.05" min="0.1" max="2" .value=${String(this.gravity)} @input=${(e: Event)=> this.gravity = Number((e.target as HTMLInputElement).value)}>
          </div>
          <div class="row">
            <label>減衰: ${this.damping.toFixed(4)}</label>
            <input type="range" step="0.0001" min="0" max="0.005" .value=${String(this.damping)} @input=${(e: Event)=> this.damping = Number((e.target as HTMLInputElement).value)}>
          </div>
          <div class="row">
            <label>速度倍率: ${this.speedScale.toFixed(2)}x</label>
            <input type="range" step="0.01" min="0.05" max="20" .value=${String(this.speedScale)} @input=${(e: Event)=> this.speedScale = Number((e.target as HTMLInputElement).value)}>
          </div>
          <div class="buttons">
            <button @click=${this.toggle}>${this.running ? '停止' : '開始'}</button>
            <button @click=${this.reset}>リセット</button>
            <button @click=${this.clearTrail}>軌跡クリア</button>
          </div>
          <div class="stats">
            θ1=${this.state.theta1.toFixed(2)} rad / θ2=${this.state.theta2.toFixed(2)} rad
          </div>
        </div>
      </div>
    `
  }

  firstUpdated() {
    this.canvas = this.renderRoot.querySelector('#sim') as HTMLCanvasElement
    this.resizeCanvas()
    window.addEventListener('resize', this.resizeCanvas)
    this.draw(0)
  }

  disconnectedCallback(): void {
    super.disconnectedCallback()
    window.removeEventListener('resize', this.resizeCanvas)
    if (this.animationHandle) cancelAnimationFrame(this.animationHandle)
  }

  private resizeCanvas = () => {
    if (!this.canvas) return
    const rect = this.canvas.getBoundingClientRect()
    const dpr = Math.max(1, window.devicePixelRatio || 1)
    this.canvas.width = Math.floor(rect.width * dpr)
    this.canvas.height = Math.floor(rect.height * dpr)
    const ctx = this.canvas.getContext('2d')
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
  }

  private toggle = () => {
    this.running = !this.running
    if (this.running) {
      this.lastTimestamp = performance.now()
      this.loop(this.lastTimestamp)
    }
  }

  private reset = () => {
    this.state = { theta1: Math.PI * 0.9, theta2: Math.PI * 0.3, omega1: 0, omega2: 0 }
    this.clearTrail()
    this.draw(0)
  }

  private clearTrail = () => {
    this.trajectory = []
    this.draw(0)
  }

  private loop = (t: number) => {
    if (!this.running) return
    const baseDt = Math.min(0.03, (t - this.lastTimestamp) / 1000)
    this.lastTimestamp = t
    let remaining = baseDt * this.speedScale
    const maxSubStep = 0.01
    let safety = 0
    while (remaining > 0 && safety < 200) {
      const h = Math.min(maxSubStep, remaining)
      this.integrateRK4(h)
      remaining -= h
      safety++
    }
    this.draw(baseDt)
    this.animationHandle = requestAnimationFrame(this.loop)
  }

  private integrateRK4(dt: number) {
    const s0 = { ...this.state }
    const k1 = this.derivatives(s0)
    const s1: PendulumState = {
      theta1: s0.theta1 + 0.5 * dt * k1.theta1,
      theta2: s0.theta2 + 0.5 * dt * k1.theta2,
      omega1: s0.omega1 + 0.5 * dt * k1.omega1,
      omega2: s0.omega2 + 0.5 * dt * k1.omega2,
    }
    const k2 = this.derivatives(s1)
    const s2: PendulumState = {
      theta1: s0.theta1 + 0.5 * dt * k2.theta1,
      theta2: s0.theta2 + 0.5 * dt * k2.theta2,
      omega1: s0.omega1 + 0.5 * dt * k2.omega1,
      omega2: s0.omega2 + 0.5 * dt * k2.omega2,
    }
    const k3 = this.derivatives(s2)
    const s3: PendulumState = {
      theta1: s0.theta1 + dt * k3.theta1,
      theta2: s0.theta2 + dt * k3.theta2,
      omega1: s0.omega1 + dt * k3.omega1,
      omega2: s0.omega2 + dt * k3.omega2,
    }
    const k4 = this.derivatives(s3)

    const inv6 = 1 / 6
    this.state = {
      theta1: s0.theta1 + dt * inv6 * (k1.theta1 + 2 * k2.theta1 + 2 * k3.theta1 + k4.theta1),
      theta2: s0.theta2 + dt * inv6 * (k1.theta2 + 2 * k2.theta2 + 2 * k3.theta2 + k4.theta2),
      omega1: s0.omega1 + dt * inv6 * (k1.omega1 + 2 * k2.omega1 + 2 * k3.omega1 + k4.omega1),
      omega2: s0.omega2 + dt * inv6 * (k1.omega2 + 2 * k2.omega2 + 2 * k3.omega2 + k4.omega2),
    }

    // damping
    this.state.omega1 *= (1 - this.damping)
    this.state.omega2 *= (1 - this.damping)
  }

  private derivatives(s: PendulumState): PendulumState {
    const { theta1, theta2, omega1, omega2 } = s
    const m1 = this.mass1
    const m2 = this.mass2
    const l1 = this.length1
    const l2 = this.length2
    const g = this.gravity

    const delta = theta2 - theta1
    const sinDelta = Math.sin(delta)
    const cosDelta = Math.cos(delta)

    const denom1 = (m1 + m2) * l1 - m2 * l1 * cosDelta * cosDelta
    const denom2 = (l2 / l1) * denom1

    const omega1dot = (
      m2 * l1 * omega1 * omega1 * sinDelta * cosDelta +
      m2 * g * Math.sin(theta2) * cosDelta +
      m2 * l2 * omega2 * omega2 * sinDelta -
      (m1 + m2) * g * Math.sin(theta1)
    ) / denom1

    const omega2dot = (
      - m2 * l2 * omega2 * omega2 * sinDelta * cosDelta +
      (m1 + m2) * (g * Math.sin(theta1) * cosDelta - l1 * omega1 * omega1 * sinDelta - g * Math.sin(theta2))
    ) / denom2

    return {
      theta1: omega1,
      theta2: omega2,
      omega1: omega1dot,
      omega2: omega2dot,
    }
  }

  private draw(_dt: number) {
    if (!this.canvas) return
    const ctx = this.canvas.getContext('2d')!
    const { width, height } = this.canvas
    // clear
    ctx.clearRect(0, 0, width, height)

    // center
    const cx = width / (window.devicePixelRatio || 1) / 2
    const cy = height / (window.devicePixelRatio || 1) / 3

    // positions
    const x1 = cx + this.length1 * Math.sin(this.state.theta1)
    const y1 = cy + this.length1 * Math.cos(this.state.theta1)
    const x2 = x1 + this.length2 * Math.sin(this.state.theta2)
    const y2 = y1 + this.length2 * Math.cos(this.state.theta2)

    // trail
    this.trajectory.push({ x: x2, y: y2 })
    if (this.trajectory.length > 4000) this.trajectory.shift()
    ctx.beginPath()
    for (let i = 0; i < this.trajectory.length; i++) {
      const p = this.trajectory[i]
      if (i === 0) ctx.moveTo(p.x, p.y)
      else ctx.lineTo(p.x, p.y)
    }
    const grd = ctx.createLinearGradient(0, 0, width, 0)
    grd.addColorStop(0, '#64b5f6')
    grd.addColorStop(1, '#ab47bc')
    ctx.strokeStyle = grd
    ctx.lineWidth = 1.4
    ctx.globalAlpha = 0.9
    ctx.stroke()
    ctx.globalAlpha = 1

    // rods
    ctx.strokeStyle = '#ccc'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()

    // bobs
    ctx.fillStyle = '#ffd54f'
    ctx.beginPath(); ctx.arc(x1, y1, Math.max(4, this.mass1 * 0.6), 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = '#4fc3f7'
    ctx.beginPath(); ctx.arc(x2, y2, Math.max(4, this.mass2 * 0.6), 0, Math.PI * 2); ctx.fill()

    // pivot
    ctx.fillStyle = '#fff'
    ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2); ctx.fill()
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'double-pendulum-app': DoublePendulumApp
  }
}



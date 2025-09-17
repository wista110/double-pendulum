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
      max-width: 760px;
      margin: 0 auto;
      padding: 1rem 1rem 2rem;
      color: inherit;
    }
    .title { text-align: center; font-size: 2.2rem; margin: .2rem 0 1rem; color: #2bbde0; letter-spacing: .15em; font-weight: 800; }
    .canvas-wrap {
      background: #1e1e1e;
      border-radius: 12px;
      border: 1px solid #333;
      position: relative;
      width: 650px;
      height: 650px;
      margin: 0 auto;
      overflow: hidden;
      box-shadow: 0 6px 20px rgba(0,0,0,.35) inset;
    }
    canvas { width: 100%; height: 100%; display: block; }
    .overlay {
      position: absolute; left: 8px; bottom: 8px;
      font-size: .75rem; line-height: 1.2; color: #69e6ff; text-shadow: 0 1px 0 rgba(0,0,0,.6);
      pointer-events: none;
    }
    .buttons {
      display: flex; gap: 1rem; justify-content: space-between; margin-top: 1rem;
    }
    button {
      flex: 1 1 0; padding: .6rem 0; border-radius: 12px; border: 0; background: #ecf3f7; color: #0c3a53; cursor: pointer;
      box-shadow: 0 5px 12px rgba(0,0,0,.18), 0 2px 0 #cfdbe2 inset;
      font-weight: 700;
    }
    button:hover { filter: brightness(1.03); }
  `

  private canvas?: HTMLCanvasElement
  private animationHandle: number | null = null
  private lastTimestamp = 0
  private trajectory: Array<{x:number,y:number}> = []

  // simulation params
  @state() private length1 = 160
  @state() private length2 = 140
  @state() private mass1 = 10
  @state() private mass2 = 10
  @state() private gravity = 1.2
  @state() private damping = 0
  @state() private speedScale = 20

  @state() private running = true
  @state() private state: PendulumState = {
    theta1: Math.PI * 0.9,
    theta2: Math.PI * 0.3,
    omega1: 0,
    omega2: 0,
  }

  render() {
    return html`
      <div class="title">二重振り子</div>
      <div class="canvas-wrap">
        <canvas id="sim" @click=${this.toggle}></canvas>
        <div class="overlay">
          <div>長さ１： ${this.length1.toFixed(0)}px</div>
          <div>長さ２： ${this.length2.toFixed(0)}px</div>
          <div>質量１： ${this.mass1.toFixed(0)}</div>
          <div>質量２： ${this.mass2.toFixed(0)}</div>
          <div>重力G： ${this.gravity.toFixed(2)}</div>
          <div>減衰： ${this.damping.toFixed(2)}(固定)</div>
          <div>速度倍率： ${this.speedScale.toFixed(2)}(固定)</div>
        </div>
      </div>
      <div class="buttons">
        <button @click=${this.toggle}>${this.running ? '停止' : '開始'}</button>
        <button @click=${this.reset}>リセット</button>
        <button @click=${this.clearTrail}>軌跡クリア</button>
      </div>
    `
  }

  firstUpdated() {
    this.canvas = this.renderRoot.querySelector('#sim') as HTMLCanvasElement
    this.resizeCanvas()
    window.addEventListener('resize', this.resizeCanvas)
    // 初期パラメータをランダム確定し、自動再生
    this.randomizeParams()
    this.running = true
    this.lastTimestamp = performance.now()
    this.draw(0)
    this.animationHandle = requestAnimationFrame(this.loop)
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
    this.randomizeParams()
    this.state = { theta1: Math.PI * 0.9, theta2: Math.PI * 0.3, omega1: 0, omega2: 0 }
    this.clearTrail()
    if (!this.running) {
      this.running = true
      this.lastTimestamp = performance.now()
      this.animationHandle = requestAnimationFrame(this.loop)
    }
    this.draw(0)
  }

  private clearTrail = () => {
    this.trajectory = []
    this.draw(0)
  }

  private randomizeParams = () => {
    // 長さ1: 100〜200px
    const l1 = 100 + Math.random() * 100
    // 長さ2: 300 - l1
    const l2 = 300 - l1
    // 質量1/2: 10〜30
    const m1 = 10 + Math.random() * 20
    const m2 = 10 + Math.random() * 20
    // 重力: 1.00〜2.00
    const g = 1 + Math.random()

    this.length1 = Math.round(l1)
    this.length2 = Math.round(l2)
    this.mass1 = Math.round(m1)
    this.mass2 = Math.round(m2)
    this.gravity = Number(g.toFixed(2))
    this.damping = 0
    this.speedScale = 20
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



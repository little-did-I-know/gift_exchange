import { describe, it, expect } from 'vitest'
import { ThreeScene } from './threeBase'

/** A scene with no 3D set, only recording when it is asked to pose. */
class ProbeScene extends ThreeScene {
  readonly poses: [number, number][] = []
  protected build(): void {}
  protected tick(dt: number, revealT: number): void {
    this.poses.push([dt, revealT])
  }
  protected onRevealStart(): void {}
  protected onRevealEnd(): void {}
}

describe('ThreeScene.reveal', () => {
  it('poses the set at the starting offset even while paused, so a late joiner sees the name', () => {
    const scene = new ProbeScene()
    scene.setPaused(true)
    void scene.reveal('Maya', 'Jordan', 7000)
    expect(scene.poses).toContainEqual([0, 7000])
  })

  it('poses at zero when a reveal starts normally', () => {
    const scene = new ProbeScene()
    void scene.reveal('Maya', 'Jordan', 0)
    expect(scene.poses).toContainEqual([0, 0])
  })
})
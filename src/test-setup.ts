// jsdom has no canvas. Report "no context" quietly so WebGL detection falls back to the 2D scene.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext

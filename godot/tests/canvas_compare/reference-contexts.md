# Canvas context inventory

The inventory follows the aliases passed to `canvasTex` and returned by
`getContext('2d')` in the PORT.md reference. Shared drawing helpers are listed
with their defining file.

| Source | Context members |
| --- | --- |
| v91/panel.js | arc, beginPath, clearRect, clip, closePath, createLinearGradient, drawImage, fill, fillRect, fillStyle, fillText, font, getTransform, globalAlpha, lineCap, lineJoin, lineTo, lineWidth, moveTo, rect, restore, rotate, roundRect, save, scale, setLineDash, setTransform, shadowBlur, shadowColor, stroke, strokeStyle, strokeText, textAlign, textBaseline, translate |
| v91/hud.js | beginPath, createLinearGradient, fill, fillRect, fillStyle, fillText, font, lineJoin, lineTo, lineWidth, moveTo, strokeStyle, strokeText, textAlign, textBaseline |
| v91/flightdeck.js | arc, beginPath, fillRect, fillStyle, fillText, font, lineTo, lineWidth, moveTo, restore, save, stroke, strokeStyle, textAlign, textBaseline, translate |
| v91/cockpit.js | clearRect, fillRect, fillStyle, fillText, font, lineCap, lineJoin, lineWidth, restore, save, setTransform, strokeStyle, strokeText, textAlign, textBaseline |
| v91/game.js | createRadialGradient, globalAlpha, restore, rotate, save, scale, translate |
| v91/world.js | arc, beginPath, clip, closePath, createImageData, createRadialGradient, drawImage, fill, fillRect, fillStyle, fillText, font, lineTo, lineWidth, moveTo, putImageData, restore, rotate, save, setLineDash, setTransform, stroke, strokeStyle, strokeText, textAlign, translate |
| v91/mfd.js | arc, beginPath, clip, closePath, createLinearGradient, createRadialGradient, drawImage, fill, fillRect, fillStyle, lineTo, lineWidth, moveTo, rect, restore, roundRect, save, shadowBlur, shadowColor, shadowOffsetY, stroke, strokeStyle, translate |
| src/stores/panel.js | lineWidth, restore, save, scale, stroke, strokeStyle, translate |
| src/aircraft/airframe.js | arc, beginPath, closePath, createRadialGradient, drawImage, ellipse, fill, fillRect, fillStyle, fillText, font, lineJoin, lineTo, lineWidth, moveTo, restore, save, scale, stroke, strokeStyle, textAlign, translate |
| src/ship/ford.js | arc, beginPath, createImageData, createLinearGradient, createPattern, createRadialGradient, fill, fillRect, fillStyle, fillText, font, lineTo, lineWidth, moveTo, putImageData, restore, rotate, save, scale, setLineDash, setTransform, stroke, strokeRect, strokeStyle, strokeText, textAlign, textBaseline, translate |

Gradients also call `addColorStop`. `createImageData` results use mutable
RGBA8 `data`. `getTransform` consumers access `a`, `d`, `e` and `f`.
MFD fills use the even-odd rule, and clip paths include rectangles, circles,
rounded rectangles and two disjoint circles. Flightdeck, airframe and Ford
pass a maximum text width. No assignments to `globalCompositeOperation` or
`letterSpacing`, or calls to `quadraticCurveTo` or `bezierCurveTo`, occur in
these ten files. These are explicit additions in the port request.

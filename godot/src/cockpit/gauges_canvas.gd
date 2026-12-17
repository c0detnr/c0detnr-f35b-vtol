extends Node

# Warning lamps and the readout on the right shelf. Opaque textures, sRGB, no mipmaps.
# Texture getters: annunciators.get_texture(), 1536 x 80, and readout.get_texture(), 768 x 104.
# Call buildAnnunciators(test) and buildSideDecks() every frame: they only redraw when their content changes.

const PanelCanvas = preload("res://src/cockpit/panel.gd")
const lightModes: Array[String] = ["OFF", "WHITE", "GREEN", "RED"]
const lamps: Array[String] = ["MASTER WARN", "MASTER CAUT", "ENG", "FUEL", "GEAR", "ELEC", "CAB"]
var annunciators: SubViewport
var readout: SubViewport
var _lastLamps: int = -3
var _lastReadout: String = "-"

func _ready() -> void:
	annunciators = PanelCanvas.surfaceTexture(self, Vector2i(1536, 80), false)
	readout = PanelCanvas.surfaceTexture(self, Vector2i(768, 104), false)
	buildAnnunciators(false)
	buildSideDecks()

func _indicator(alerts: Array, level: int, phase: float) -> int:
	var active: bool = false
	for a: Dictionary in alerts:
		if a.level == level:
			if not a.ack and phase > .61:
				return 0
			active = true
	return level if active else 0

func buildAnnunciators(test: bool) -> void:
	var s: FlightState = Sim.s
	var powered: bool = Sim.powered()
	var alerts: Array = Sim.evaluateAlerts()
	var state: Array[int] = [
		_indicator(alerts, 2, fmod(s.time, 1)), _indicator(alerts, 1, fmod(s.time, 1)),
		2 if (not s.engine and not s.ground) or s.health.heat>.91 else 1 if s.health.engine>.05 else 3 if s.rpm>.97 else 1 if s.engine else 0,
		2 if s.health.leak or s.fuel<=5 else 1 if s.fuel<12 else 0,
		2 if s.health.faults.has("GEAR UP") else 1 if s.health.gear>=.42 else 3 if s.gear>.995 else 1 if s.gear>.005 else 0,
		2 if s.health.bus>=.45 else 1 if s.charge<12 else 3 if s.live else 0,
		1 if s.health.glass else 0 if s.canopy<.01 else 1 if s.ground else 2,
	]
	var code: int = -2 if test else 0
	if not powered:
		code = -1
	elif not test:
		for lit: int in state:
			code = (code << 2) | lit
	if code == _lastLamps:
		return
	_lastLamps = code
	var g: PanelCanvas.Brush = PanelCanvas.beginCanvas(annunciators.get_child(0))
	g.fillStyle = "#070a0c"
	g.fillRect(0, 0, 1536, 80)
	g.textAlign = "center"
	g.textBaseline = "middle"
	g.font = "bold 47px Arial"
	for i: int in lamps.size():
		var x: int = i*388 if i<2 else 776+152*(i-2)
		var w: int = 388 if i<2 else 152
		var lit: int = ([2, 1, 1, 3, 3, 1, 3][i] if test else state[i]) if powered else 0
		g.fillStyle = ["#172329", "#ffb139", "#ff5140", "#70e5b0"][lit]
		g.fillRect(x+5, 5, w-10, 70)
		g.fillStyle = "#0b1319" if lit else "#93a4aa"
		g.fillText(lamps[i], x+w/2.0, 42, w-28)
	annunciators.render_target_update_mode = SubViewport.UPDATE_ONCE

func buildSideDecks() -> void:
	var s: FlightState = Sim.s
	var status: String = "%s   /   %s   /   AUDIO %s" % [lightModes[s.lightMode], Sim.elapsedText(), Lib.pct(s.volume) if s.vol else "OFF"] if Sim.powered() else ""
	if status == _lastReadout:
		return
	_lastReadout = status
	var g: PanelCanvas.Brush = PanelCanvas.beginCanvas(readout.get_child(0))
	g.fillStyle = "#080f13"
	g.fillRect(0, 0, 768, 104)
	g.font = "bold 38px monospace"
	g.textAlign = "center"
	g.fillStyle = "#83eacb"
	g.fillText(status, 384, 66, 730)
	readout.render_target_update_mode = SubViewport.UPDATE_ONCE

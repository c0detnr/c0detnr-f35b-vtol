extends RefCounted

func storesPanel(panel: Node) -> void:
	var s: FlightState = Sim.s
	var d: Dictionary = Stores.current
	var status: String = Stores.state(d)
	var ready: bool = status == "READY"
	var left: float = maxf(maxf(0, d.readyAt - s.time), ((d.heat - 0.28) / d.cool if d.hot else 0))
	panel.header("STORES   /   ∞", status, (panel.mint if ready else (panel.amber if d.id else panel.gray)))
	var cx: int = 158
	var cy: int = 223
	panel.c.save()
	panel.c.translate(cx, cy)
	panel.c.scale(1, 0.83)
	for side: int in [-1, 1]:
		panel.c.save()
		panel.c.scale(side, 1)
		var half: Array = [[0, -128], [10, -100], [14, -64], [25, -49], [30, -17], [117, 37], [117, 57], [43, 53], [34, 71], [77, 100], [77, 115], [18, 101], [14, 112], [0, 112]]
		panel.poly(half, "#193541", "#77a2b3", 2)
		panel.line(29, -15, 33, 69, "#60828d", 2)
		panel.line(41, 45, 116, 49, "#60828d", 2)
		panel.poly([[20, 57], [28, 49], [46, 95], [37, 92]], "#597987")
		panel.line(34, 4, 108, 40, panel.panelLine, 2)
		panel.c.restore()
	panel.poly([[0, -101], [9, -79], [8, -50], [0, -41], [-8, -50], [-9, -79]], "#87b9c6")
	panel.box2(-11, 95, 22, 18, "#536c79", 2)
	for m: Dictionary in Stores.mounts:
		var selected: bool = m.id == d.id
		var inside: bool = Stores.definitions[m.id].internal
		var x: int = (m.side * 12 if inside else Lib.jsRound(m.at.x * 22))
		var y: int = (46 if m.id == 1 else (-5 if inside else Lib.jsRound(m.at.z * 18)))
		var col: String = (panel.mint if selected else "#b6ced5")
		var h: int = ([0, 35, 61, 49, 57, 52, 53])[m.id]
		panel.box2(x - 9, y - (h / float(2)), 18, h, ("#15614c" if selected else panel.panelBg), 3, col, 2)
		panel.digits(m.id, x, y, 19, col)
		panel.zone("store:" + str(m.id), Stores.definitions[m.id].name, (cx + x) - 11, cy + ((y - (h / float(2))) * 0.83), 22, h * 0.83)
	panel.c.restore()
	var wait: float = Stores.flareWait
	panel.touch("flares", (("FLARE   " + panel._fixed(wait, 1)) + " s" if wait else "FLARE   ⇧ F"), 20, 327, 255, 42, not wait, 22)
	for i: int in range(1, Stores.definitions.size()):
		var item: Dictionary = Stores.definitions[i]
		var y: int = 114 + ((i - 1) * 43)
		panel.touch("store:" + str(i), (str(i) + " ") + str(item.name), 294, y, 198, 39, d == item, 21)
		if item.heat:
			panel.box2(298, y + 35, 190 * item.heat, 4, (panel.amber if item.hot else panel.cyan))
	panel.bar("HEAT", Lib.pct(d.heat), d.heat, 389, (panel.amber if d.heat > 0.75 else panel.mint))
	panel.bar("WAIT", (panel._fixed(left, 1) + " s" if left > 0 else ("0.0 s" if d.id else "—")), (left / d.wait if d.wait else 0), 425, panel.cyan)
	panel.touch("store:0", "OFF", 19, 451, 80, 51, not d.id, 23)
	panel.touch("bay", "BAY " + Lib.pct(Stores.open), 106, 451, 163, 51, Stores.open > 0, 22)
	panel.touch("preview", "Y   ACTIVATE", 276, 451, 216, 51, ready, 23)

func storesOverlay(panel: Node) -> void:
	var s: FlightState = Sim.s
	if ((((Sim.pause or Sim.help) or s.crash) or s.clean) or panel.reading) or panel.inspection:
		return
	var d: Dictionary = Stores.current
	var status: String = Stores.state(d)
	var y: int = ((124 if panel.perfVisible else 89) if s.cam else (60 if panel.perfVisible else 18))
	var col: String = (panel.mint if status == "READY" else panel.amber)
	var wait: float = Stores.flareWait
	if ((not Stores.mode) and (not Stores.open)) and (not wait):
		return
	panel.c.save()
	panel.c.scale(panel.U, panel.U)
	if wait:
		var row: int = y + ((54 if Stores.mode or Stores.open else 0))
		panel.box2(22, row, 273, 30, panel.smoke, 3, panel.rim)
		panel.digits("FLARE", 35, row + 15, 16, panel.amber, "left")
		panel.digits(panel._fixed(wait, 1) + " s", 282, row + 15, 16, panel.white, "right")
		panel.box2(111, row + 13, 95, 4, panel.panelLine)
		panel.box2(111, row + 13, 95 * (1 - (wait / 1.55)), 4, panel.cyan)
		if (not Stores.mode) and (not Stores.open):
			panel.c.restore()
			return
	panel.box2(22, y, 273, 50, panel.smoke, 3, panel.rim)
	panel.digits((str(d.name) + "  ∞" if d.id else "BAY"), 35, y + 19, 18, panel.white, "left")
	panel.digits((status if d.id else Lib.pct(Stores.open)), 282, y + 19, 16, col, "right")
	panel.box2(35, y + 36, 118, 4, panel.panelLine)
	panel.box2(35, y + 36, 118 * d.heat, 4, panel.amber)
	panel.box2(164, y + 36, 118, 4, panel.panelLine)
	panel.box2(164, y + 36, 118 * ((Lib.clamp01(1 - ((d.readyAt - s.time) / d.wait)) if d.wait else Stores.open)), 4, panel.cyan)
	panel.c.restore()

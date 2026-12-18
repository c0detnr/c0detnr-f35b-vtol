class_name Keys
extends RefCounted

const keyTable: Array[Dictionary] = [
	{"group": "Flight", "label": "ARROWS", "description": "Pitch and roll  /  move in hover", "bind": {}},
	{"group": "Flight", "label": "W  /  S", "description": "Throttle  /  height in hover", "bind": {}},
	{"group": "Flight", "label": "A  /  D", "description": "Yaw", "bind": {}},
	{"group": "Flight", "label": "SHIFT", "description": "Hold for fine hover control", "bind": {}},
	{"group": "Flight", "label": "M", "description": "Mouse flight", "bind": {"KeyM": "mouse"}},
	{"group": "Flight", "label": "V", "description": "VTOL or forward flight", "bind": {"KeyV": "vtol"}},
	{"group": "Flight", "label": "PG UP  /  PG DN", "description": "Nozzle angle 5°", "bind": {"PageUp": "angleUp", "PageDown": "angleDn"}},
	{"group": "Flight", "label": "SHIFT + H", "description": "Hover hold", "bind": {"KeyH": "hover"}},
	{"group": "Flight", "label": "L", "description": "Altitude hold", "bind": {"KeyL": "hold"}},
	{"group": "Flight", "label": "G", "description": "Landing gear", "bind": {"KeyG": "down"}},
	{"group": "Flight", "label": "[  /  ]", "description": "Flaps up  /  down", "bind": {"BracketLeft": "flapUp", "BracketRight": "flapDn"}},
	{"group": "Flight", "label": "X", "description": "Speed brake", "bind": {"KeyX": "airbrake"}},
	{"group": "Flight", "label": "SPACE", "description": "Wheel brakes", "bind": {}},
	{"group": "Flight", "label": "P", "description": "Parking brake", "bind": {"KeyP": "brake"}},
	{"group": "Flight", "label": "R", "description": "Hold 1 second to restart the flight", "bind": {"KeyR": "reset"}},
	{"group": "Systems", "label": "K", "description": "Quick start", "bind": {"KeyK": "quick"}},
	{"group": "Systems", "label": "O", "description": "Canopy", "bind": {"KeyO": "open"}},
	{"group": "Systems", "label": "B", "description": "Battery", "bind": {"KeyB": "bat"}},
	{"group": "Systems", "label": "E", "description": "Engine", "bind": {"KeyE": "engine"}},
	{"group": "Systems", "label": "ENTER", "description": "Acknowledge alert", "bind": {"Enter": "ack"}},
	{"group": "Systems", "label": "SHIFT + I", "description": "Systems display", "bind": {"Shift+KeyI": "status"}},
	{"group": "Systems", "label": "SHIFT + G", "description": "Ground service", "bind": {"Shift+KeyG": "service"}},
	{"group": "Systems", "label": "SHIFT + C", "description": "Checklist", "bind": {"Shift+KeyC": "checklistPage"}},
	{"group": "Systems", "label": "F3", "description": "Map", "bind": {"F3": "map"}},
	{"group": "Systems", "label": "N", "description": "Next NAV destination", "bind": {"KeyN": "target"}},
	{"group": "Stores", "label": "T  /  SHIFT + T", "description": "Next  /  previous store", "bind": {"KeyT": "training", "Shift+KeyT": "previousStore"}},
	{"group": "Stores", "label": "Y", "description": "Activate store", "bind": {"KeyY": "preview"}},
	{"group": "Stores", "label": "U", "description": "Weapon bay", "bind": {"KeyU": "bay"}},
	{"group": "Stores", "label": "I", "description": "Stores page", "bind": {"KeyI": "stores"}},
	{"group": "Stores", "label": "SHIFT + F", "description": "Flares", "bind": {"Shift+KeyF": "flares"}},
	{"group": "View", "label": "1 – 8", "description": "Cockpit and outside cameras", "bind": {"Digit1": "view1", "Digit2": "view5", "Digit3": "view11", "Digit4": "view12", "Digit5": "view6", "Digit6": "view13", "Digit7": "view7", "Digit8": "view10"}},
	{"group": "View", "label": "9  /  0", "description": "Engine console  /  radio", "bind": {"Digit9": "view9", "Digit0": "view0"}},
	{"group": "View", "label": "SHIFT + 2 – 6, 8", "description": "Panel and detail views", "bind": {"Shift+Digit2": "view2", "Shift+Digit3": "view3", "Shift+Digit4": "view4", "Shift+Digit5": "view15", "Shift+Digit6": "view14", "Shift+Digit8": "view8"}},
	{"group": "View", "label": "C", "description": "Cockpit or outside", "bind": {"KeyC": "cam"}},
	{"group": "View", "label": "J", "description": "Canopy camera", "bind": {"KeyJ": "view10"}},
	{"group": "View", "label": "Z", "description": "Hold to zoom", "bind": {}},
	{"group": "View", "label": "TAB", "description": "Hold to use cockpit controls", "bind": {}},
	{"group": "View", "label": "RIGHT DRAG", "description": "Look around", "bind": {}},
	{"group": "View", "label": "MIDDLE CLICK", "description": "Focus a panel", "bind": {}},
	{"group": "View", "label": "SHIFT + DRAG, WHEEL", "description": "Lean  /  depth", "bind": {}},
	{"group": "View", "label": "ALT + WHEEL", "description": "Tilt head", "bind": {}},
	{"group": "View", "label": "F4  /  HOME", "description": "Targeting camera  /  centre", "bind": {"F4": "eo:toggle", "Home": "eo:home"}},
	{"group": "View", "label": "H", "description": "Outside HUD  /  hover hold in cockpit", "bind": {}},
	{"group": "View", "label": "F", "description": "Hide interface", "bind": {"KeyF": "clean"}},
	{"group": "Game", "label": "ESC", "description": "Menu", "bind": {"Escape": "pause"}},
	{"group": "Game", "label": "F1  /  ?", "description": "Help", "bind": {"F1": "help", "Slash": "help"}},
	{"group": "Game", "label": "F2", "description": "Performance", "bind": {"F2": "performance"}},
	{"group": "Game", "label": "Q", "description": "Graphics quality", "bind": {"KeyQ": "quality"}},
	{"group": "Game", "label": "F9", "description": "Pulse Arcade", "bind": {}},
]

static var bindings: Dictionary = buildBindings()

static func buildBindings() -> Dictionary:
	var result: Dictionary = {}
	for row: Dictionary in keyTable:
		result.merge(row.bind, true)
	return result

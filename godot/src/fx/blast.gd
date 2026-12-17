extends Node3D
# Pool of explosions. fire() takes absolute coordinates and reuses the oldest slot.

const Fx = preload("res://src/fx/fx.gd")
const PARTS: int = 95
const SLOTS: int = 4
const BURNING: float = 90.0 # seconds that a wreck smokes
var slots: Array[Dictionary] = []
var next: int = 0

func setup() -> void:
	var cloud: MultiMesh = Fx.quads(PARTS)
	var puffs: Texture2D = load("res://assets/materials/smoke.png")
	for i: int in SLOTS:
		var m: ShaderMaterial = Fx.material("res://src/fx/blast.gdshader", {&"puffs": puffs}, 6)
		slots.append({"on": false, "age": 0.0, "life": 1.0, "size": 1.0, "at": PackedFloat64Array([0, 0, 0]), "m": m,
			"view": Fx.cloud(self, cloud, m, 60), "light": Fx.lamp(self, Color(1, .72, .44), 40, 1.2)})

func fire(x: float, y: float, z: float, drift: Vector3, size: float, ground: bool, age: float = 0.0) -> void:
	var slot: Dictionary = slots[next]
	next = (next + 1) % SLOTS
	slot.on = true
	slot.age = age
	slot.size = size
	slot.life = 2.4 + size * .9
	slot.at[0] = x
	slot.at[1] = y
	slot.at[2] = z
	var m: ShaderMaterial = slot.m
	m.set_shader_parameter(&"size", size)
	m.set_shader_parameter(&"life", slot.life)
	m.set_shader_parameter(&"ground", float(ground))
	m.set_shader_parameter(&"column", 0.0)
	m.set_shader_parameter(&"dirt", Vector3(.62, .70, .74) if y < 2 else Vector3(.4, .34, .27)) # spray at sea level
	m.set_shader_parameter(&"drift", drift)
	m.set_shader_parameter(&"seed", float(next) * 7.7 + fmod(x + z, 50))

# The wreck of a crash: a large explosion, then a column of smoke over the fire until the next flight.
func wreck(x: float, y: float, z: float) -> void:
	fire(x, y + 1.5, z, Vector3.ZERO, 5.5, true)
	fire(x, y, z, Vector3.ZERO, 3.2, true)
	var slot: Dictionary = slots[(next + SLOTS - 1) % SLOTS]
	slot.life = BURNING
	(slot.m as ShaderMaterial).set_shader_parameter(&"life", BURNING)
	(slot.m as ShaderMaterial).set_shader_parameter(&"column", 1.0)

func clear() -> void:
	for slot: Dictionary in slots:
		slot.on = false
		slot.view.visible = false
		slot.light.visible = false

func update(dt: float) -> void:
	for slot: Dictionary in slots:
		if not slot.on:
			continue
		slot.age += dt
		var age: float = slot.age
		slot.on = age < slot.life
		var view: MultiMeshInstance3D = slot.view
		var light: OmniLight3D = slot.light
		view.visible = slot.on
		view.position = Frame.at(slot.at[0], slot.at[1], slot.at[2])
		(slot.m as ShaderMaterial).set_shader_parameter(&"age", age)
		light.visible = age < .7 and Sim.s.quality > 0
		light.position = view.position + Vector3(0, slot.size * .8, 0)
		light.light_energy = 26 * slot.size * exp(-age * 7)
		light.omni_range = 18 + 16 * slot.size

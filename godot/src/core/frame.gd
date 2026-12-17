extends Node

signal shifted(dx: float, dz: float)

const threshold: float = 4096.0
const grid: float = 1024.0

var ox: float = 0.0
var oz: float = 0.0

func at(x: float, y: float, z: float) -> Vector3:
	return Vector3(x - ox, y, z - oz)

func update(x: float, z: float) -> void:
	if absf(x - ox) <= threshold and absf(z - oz) <= threshold:
		return
	var nx: float = snappedf(x, grid)
	var nz: float = snappedf(z, grid)
	var dx: float = nx - ox
	var dz: float = nz - oz
	ox = nx
	oz = nz
	RenderingServer.global_shader_parameter_set(&"world_offset", Vector2(ox, oz))
	shifted.emit(dx, dz)

extends Node

const SEED: int = 3517
const cell: int = 49152
const STOP: int = AstraGeo.STOP
const TOWER: int = AstraGeo.TOWER
const SITE: int = AstraGeo.SITE

var _geo: AstraGeo = AstraGeo.new()
var rivers: AstraLayer
var roads: AstraLayer
var airport: Array

func _init() -> void:
	_geo.seed = SEED
	rivers = _geo.rivers
	roads = _geo.roads
	airport = _geo.airport

func region(x: float, z: float) -> int:
	return _geo.region(x, z)

func hash(i: float, j: float, k: float = 0.0) -> float:
	return _geo.hash(i, j, k)

func noise(x: float, z: float, span: float, k: float) -> float:
	return _geo.noise(x, z, span, k)

func city(i: int, j: int) -> Dictionary:
	return _geo.city(i, j)

func nearest(x: float, z: float) -> Dictionary:
	return _geo.nearest(x, z)

func raw(x: float, z: float) -> float:
	return _geo.raw(x, z)

func height(x: float, z: float) -> float:
	return _geo.height(x, z)

func surface(x: float, z: float, step: float = 128.0, h: Callable = Callable()) -> float:
	return _geo.surface(x, z, step, h)

func lot(town: Dictionary, i: int, j: int, small: bool = false) -> Variant:
	return _geo.lot(town, i, j, small)

func parcels(footprint: Dictionary) -> Array:
	return _geo.parcels(footprint)

func harbour(town: Dictionary) -> Variant:
	return _geo.harbour(town)

func contact(x: float, z: float, alt: float = INF) -> Dictionary:
	return _geo.contact(x, z, alt)

func smooth(a: float, b: float, x: float) -> float:
	return _geo.smooth(a, b, x)

func at(path: Dictionary, s: float) -> Dictionary:
	return _geo.at(path, s)

func roadDeck(near: Dictionary, base: float) -> Dictionary:
	return _geo.roadDeck(near, base)

func restStop(path: Dictionary, slot: int) -> Array:
	return _geo.restStop(path, slot)

func site(i: int, j: int) -> Variant:
	return _geo.site(i, j)

func lanes(x: float, z: float, r: float) -> Array:
	return _geo.lanes(x, z, r)

func snowline(x: float, z: float) -> float:
	return _geo.snowline(x, z)

func builtUp(x: float, z: float) -> bool:
	return _geo.builtUp(x, z)

func quayContact(town: Dictionary, x: float, z: float) -> Variant:
	return _geo.quayContact(town, x, z)

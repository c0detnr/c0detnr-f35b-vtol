#!/usr/bin/env python3
"""Bake the v91 Soundscape and storesAudio sources into mono PCM WAVs."""
from array import array
from math import ceil, cos, exp, log, sin, tanh, tau
from pathlib import Path
from random import Random
import sys
import wave

RATE = 44100
ROOT = Path(__file__).resolve().parents[1] / "assets/audio"
RANDOM = Random(91)
NOISE = [RANDOM.uniform(-1, 1) for _ in range(3 * RATE)]


def clamp(x):
    return min(1, max(0, x))


def wav(name, samples):
    path = ROOT / (name + ".wav")
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = array("h", (round(value * 32767) for value in samples))
    assert pcm and max(pcm) < 32767 and min(pcm) > -32767, name
    if sys.byteorder == "big":
        pcm.byteswap()
    with wave.open(str(path), "wb") as output:
        output.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        output.writeframes(pcm.tobytes())


def biquad(source, hz, q, bandpass):
    angle = tau * hz / RATE
    alpha = sin(angle) / (2 * q)
    a0 = 1 + alpha
    a1, a2 = -2 * cos(angle) / a0, (1 - alpha) / a0
    if bandpass:
        b0, b1, b2 = alpha / a0, 0, -alpha / a0
    else:
        b0 = (1 - cos(angle)) / (2 * a0)
        b1, b2 = 2 * b0, b0
    x1 = x2 = y1 = y2 = 0.0
    for x in source:
        y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2, x1, y2, y1 = x1, x, y1, y
        yield y


def triangle(phase):
    cycle = phase % 1
    return 1 - 4 * abs((cycle + .25) % 1 - .5)


def loops():
    for key, hz in dict(core=43, sub=27, whine=155, harmonic=309.535,
                        apu=127, fan=52, servo=118).items():
        # Choose an integer number of cycles on an integer sample boundary.
        count = round(RATE * 2)
        cycles = round(hz * count / RATE)
        tone = triangle if key in ("servo", "fan") else lambda phase: sin(tau * phase)
        wav(f"loops/{key}", (.95 * tone(.25 + (i + .5) * cycles / count) for i in range(count)))

    for key, hz in dict(roll=133, buffet=67, wind=566, slipstream=1949,
                        rush=476, air=1230, hiss=1520, canopy=827, brakes=1910,
                        rain=2100, turbine=733, rumble=124, jet=2157, crackle=760).items():
        q = dict(buffet=3, turbine=4.8, rumble=.92).get(key, .62)
        offset = RANDOM.randrange(len(NOISE))
        source = NOISE[offset:] + NOISE[:offset]
        data = list(biquad(source + source, hz, q, True))[len(source):]
        # Rotate the steady-state period to a quiet boundary, preserving every sample.
        seam = min(range(len(data)), key=lambda i: abs(data[i] - data[i - 1]))
        wav(f"loops/{key}", data[seam:] + data[:seam])


def tap(hz, length, level, noisy):
    count = ceil(RATE * (length + .01))
    if noisy:
        offset = RANDOM.randrange(2 * RATE)
        source = biquad(NOISE[offset:offset + count], hz, 10 ** (1 / 20), False)
    else:
        slope = log(.42) / length
        end_phase = hz * (exp(slope * length) - 1) / slope
        source = (triangle(hz * (exp(slope * t) - 1) / slope if t <= length
                           else end_phase + (t - length) * hz * .42)
                  for t in (i / RATE for i in range(count)))
    decay = .0001 / level
    return [x * level * decay ** min(1, i / (RATE * length)) for i, x in enumerate(source)]


def mix(*parts):
    result = []
    for data, delay in parts:
        start = round(delay * RATE)
        result.extend([0.] * (start + len(data) - len(result)))
        for i, sample in enumerate(data, start):
            result[i] += sample
    return result


def clip(name, *parts):
    wav("fx/" + name, mix(*((tap(hz, length, level, noisy), delay)
                           for hz, length, level, delay, noisy in parts)))


def effects():
    # v91 has no thunder source. Use a separate event with a rolled-off, decaying rumble.
    rumble = biquad(NOISE, 115, .63, False)
    wav("fx/thunder", (
        .68 * x * clamp(t / .065) * exp(-t * 1.45) * clamp((3 - t) * 8)
        for x, t in zip(rumble, (i / RATE for i in range(len(NOISE))))
    ))
    clip("tap", (1130,.065,.085,0,False))
    clip("deep", (650,.075,.26,0,True), (194,.083,.14,.04,False))
    clip("mechanical", (1270,.075,.26,0,True), (444,.083,.14,.04,False))
    clip("adjust", (2250,.023,.19,0,True))
    clip("guard", (630,.14,.21,0,True), (280,.11,.12,.055,False))
    clip("page", (1860,.058,.063,0,False))
    clip("switch_on", (3350,.046,.29,0,True), (568,.074,.099,.023,False))
    clip("switch_off", (1930,.046,.29,0,True), (346,.074,.099,.023,False))
    clip("button", (2370,.034,.28,0,True), (640,.045,.076,.004,False), (1420,.031,.16,.079,True))
    clip("ignite", (148,.38,.28,0,False), (550,.32,.39,.012,True))
    clip("power", (470,.11,.087,0,False), (1700,.094,.18,.028,True))
    clip("canopy_start", (1650,.12,.19,0,True))
    clip("canopy_open", (328,.24,.16,0,False), (740,.13,.24,.054,True))
    clip("canopy_close", (134,.24,.16,0,False), (2050,.13,.24,.054,True))
    clip("gear_start", (530,.24,.27,0,True))
    for name, hz in (("gear_down", 103), ("gear_up", 161)):
        clip(name, (hz,.31,.17,0,False), (490,.26,.31,.034,True), (244,.11,.13,.105,False))
    clip("hatch_stop", (258,.18,.105,0,False), (900,.14,.15,.075,True))
    clip("vector_stop", (123,.18,.09,0,False))
    clip("sonic", (92,.57,.24,0,False), (512,.48,.24*1.45,0,True), (69,.49,.24*.63,.11,False))
    clip("warning", (1330,.17,.088,0,False), (1640,.135,.086,.19,False))
    clip("caution", (820,.17,.088,0,False))
    clip("pulse_win", (980,.2,.05,0,False))
    clip("pulse_end", (300,.2,.05,0,False))
    clip("pulse_select", (720,.075,.05,0,False))
    clip("pulse_fire", (180,.12,.05,0,False))
    clip("pulse_hit", (930,.13,.05,0,False))
    for i in range(360, 541):
        clip(f"servo/{i}", (i,.105,.017,0,False))
    for i in range(13, 101):
        hit = i / 100
        clip(f"landing/{i}", (123-35*hit,.32+.16*hit,.1+.16*hit,0,False),
             (345+hit*200,.41,.24+.4*hit,0,True), (158,.17,hit*.105,.14,False))


def speech():
    words = {
        "stall": "s t aw l", "gear_up": "g ee r _ ah p", "engine_off": "eh n j ih n _ aw f",
        "low_fuel": "l oh oo _ f y oo l", "battery_low": "b ae t er ee _ l oh oo",
        "caution": "k aw sh ah n",
    }
    vowels = {
        "aw": (555,882,2521), "ee": (270,2280,3010), "ah": (735,1220,2600),
        "oh": (490,900,2480), "oo": (290,818,2320), "eh": (580,1910,2510),
        "ih": (395,1950,2550), "l": (350,1050,2700), "n": (260,1530,2350),
        "er": (470,1360,1640), "r": (380,1230,1540), "ae": (655,1720,2410),
        "y": (301,2250,2980), "b": (185,730,1800), "g": (199,1540,2300),
    }
    for name, word in words.items():
        start, parts = .1, []
        for part in word.split():
            length = .15 if len(part) == 2 else .081
            if part in vowels:
                times = [i / RATE for i in range(ceil(RATE * (length + .012)))]
                phase = (155*t - 4.5*t*t/length if t < length
                         else (155+146)*length/2 + 146*(t-length) for t in times)
                source = [2 * ((x + .5) % 1) - 1 for x in phase]
                filtered = map(sum, zip(*(biquad(source, hz, 7, True) for hz in vowels[part])))
                envelope = (.38*t/.017 if t < .017 else
                            .38 - .07*(t-.017)/(length-.037) if t < length-.02 else
                            .31*clamp((length+.01-t)/.03) for t in times)
                parts.append(([x*g for x, g in zip(filtered, envelope)], start))
            elif part != "_":
                hz = dict(s=7900, sh=3600, t=4900, f=2500, j=3070).get(part, 1620)
                parts.append((tap(hz, length*1.3, .17, True), start))
            start += length
        wav("speech/" + name, mix(*parts))


def stores():
    for index, length in enumerate((.39,.31,1.29,1.56,.82,1.32,1.92,1.16)):
        bass = mid = air = 0
        seed = 1492 + index*131
        samples = []
        for i in range(ceil(RATE*length)):
            t = i/RATE
            u = t/length
            seed = (1664525*seed+1013904223) & 0xffffffff
            white = seed/2147483648-1
            bass += .025*(white-bass)
            mid += .27*(white-mid)
            air += .09*(white-air)

            def wave_at(hz):
                return sin(tau*t*hz)

            def decay(k):
                return exp(-k*u)

            if index == 0:
                v = .24*wave_at(277+62*u) + mid*.44 + white*.31*decay(22)
            elif index == 1:
                slap = exp(-abs(t-.026)*136)
                v = ((.67*white+1.5*mid)*decay(30) + (4.9*bass+.52*wave_at(94))*decay(6.1)
                     + (.56*mid+.18*wave_at(557))*slap + .24*(air-bass)*decay(1.9))
            elif index == 2:
                v = (bass*3.8+mid*.49+wave_at(99-61*u)*.27)*decay(2.9) + white*.42*decay(18)
            elif index in (3, 6):
                quick = index == 3
                dt = max(0, t-(.073 if quick else .12))
                roar = (bass*(4.6 if quick else 6.2)+air*1.44+mid*.65+white*.12)
                roar *= 1+.105*wave_at(19)+.07*wave_at(39)
                v = ((mid*1.32+wave_at(113)*.36)*decay(55) + clamp(dt/.013)*(
                    (.59*white+wave_at(71)*.5)*exp(-dt*24)+roar*exp(-dt*(2.95 if quick else 2.22))
                    + (.38*air+1.8*bass)*exp(-abs(dt-.195)*5)))
            elif index == 4:
                v = ((wave_at(73)*.54+3.9*bass)*decay(6.3)+mid*1.2*exp(-90*abs(t-.068))
                     + (.25*wave_at(408)+white*.34)*decay(29)+air*.48*decay(2.8))
            elif index == 5:
                v = (wave_at(319)+wave_at(481)+wave_at(646+23*u))*.155*decay(2.8)
                v += mid*.39*decay(2)*(1+wave_at(9))
            else:
                a = t%.08 if t < .24 else t-.16
                v = (mid*1.6+wave_at(156)*.32+white*.28)*exp(-a*52)*clamp(a/.002)
                v += (.31*white+.55*air)*decay(4)
            samples.append(tanh(v)*clamp(t/.003)*clamp((1-u)*12))
        wav(f"stores/{index}", samples)


if __name__ == "__main__":
    loops()
    effects()
    speech()
    stores()

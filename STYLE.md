# STYLE.md — The Style in Numbers

> **Measured automatically from all 15 reference Shorts** (`1080x1920` · `60 fps` · `23.5 min` total analyzed footage).

## At a Glance (Core Target Numbers)

| Metric | Measured Value | Notes |
| :--- | ---: | :--- |
| **Resolution / FPS** | `1080x1920` @ `60 fps` | Portrait 9:16 |
| **Head outline, thin (lit) side** | **`0.84%`** | Approx. `%` of head width (22% frame-width ref) |
| **Head outline, shade side** | **`0.84%`** | Ratio shade:thin = `1.0×` |
| **Median stroke width** | **`2.0 px`** (`0.185%` of width) | Ink color `#191413`, coverage `2.0%` |
| **Micro-motion / blink pulse** | **`4.0 frames`** (`66.7 ms`) | `2.0 frames` eq. @ 30 fps |
| **One camera move** | **`0.75 s`** | IQR `0.75–0.75 s` · `ease-in-out / smooth bell curve` (`1.16×`) |
| **One shot** | **`5.75 s`** | Mean `7.29 s` · IQR `3.0–9.56 s` · `7.48` cuts/min |
| **Static frames** | **`1.1%`** | Camera is moving `98.9%` of the time |

---

## 1. Outlines

| Metric | Value |
| :--- | ---: |
| Dominant ink color | `#191413` |
| Median stroke width (1080w) | `2.0 px` (`0.185%` frame width) |
| Lit (thin) side | `0.84%` head width |
| Shade (thick) side | `0.84%` head width |
| Shade / lit thickness ratio | `1.0×` |
| Ink pixel coverage | `2.0%` of frame |

## 2. Colour

| Metric | Value |
| :--- | ---: |
| HSV Saturation (median / p90) | `0.406` / `0.486` |
| Brightness / Value (median) | `0.646` |
| Warmth (`R - B`) | `+25.69` |
| Cel-shading tone bands | **`3` bands** |

**Top Measured Palette (Across All Shorts):**

| Hex | Avg Share |
| :--- | ---: |
| `#404030` | `3.3%` |
| `#304040` | `3.1%` |
| `#607080` | `2.7%` |
| `#80b050` | `2.6%` |
| `#c0b090` | `2.6%` |
| `#d08040` | `2.5%` |
| `#80c050` | `2.5%` |
| `#509050` | `2.1%` |
| `#70b050` | `2.0%` |
| `#d0c0a0` | `1.9%` |
| `#906040` | `1.9%` |
| `#90a050` | `1.9%` |

## 3. Lighting

| Metric | Value |
| :--- | ---: |
| Estimated key-light angle | **`98.3°`** (`90°` = top sun, `+x` = right) |
| Lit-to-shadow ratio (`p90 / p10`) | **`2.16×`** |
| Contrast (`p90 - p10` luma) | `0.38` |
| Shadow / Midtone / Highlight split | `16.6%` / `68.1%` / `9.9%` |
| Upper-fifth (sky/back) vs Lower-quarter (ground) luma | `0.566` vs `0.492` |
| Dominant shadow tint / highlight tint | `#484d39` / `#c9def1` |

## 4. Camera Motion

| Move Type | Avg Share |
| :--- | ---: |
| `push-in` | `27.5%` |
| `pull-out` | `20.8%` |
| `pan-right` | `14.8%` |
| `pan-left` | `12.7%` |
| `tilt-up` | `10.6%` |
| `tilt-down` | `9.3%` |
| `diagonal/orbit` | `2.5%` |
| `static` | `1.8%` |

- **One camera move duration**: **`0.75 s`** (IQR `0.75–0.75 s`)
- **Optical-flow speed**: median **`9.53%` width/s** · p90 **`17.78%` width/s**
- **Speed profile (mid/edge ratio)**: **`1.16×`** → *ease-in-out / smooth bell curve*

## 5. Shot Duration & Pacing

| Metric | Value |
| :--- | ---: |
| Median shot duration | **`5.75 s`** (IQR `3.0–9.56 s`) |
| Mean shot duration | `7.29 s` |
| Cuts per minute | `7.48` |
| Cuts per video (median) | `10.0` |
| Audio loudness (mean / max) | `-25.9 dB` / `-6.2 dB` |

## 6. Per-Video Measurements

| Video | Dur | Cuts | 1 Shot | 1 Move | Static | Ink | Thin/Shade | Sat | Bri | Ratio |
| :--- | ---: | ---: | ---: | ---: | ---: | :---: | :---: | ---: | ---: | ---: |
| `codebruh_-_Don_t_give_your_Alien_C` | 101.45s | 14 | 3.0s | 0.75s | 0.3% | `#191413` | 0.84% / 0.84% | 0.413 | 0.609 | 2.28× |
| `codebruh_-_Drone_propellers_do_NOT` | 96.13s | 3 | 9.62s | 0.75s | 0.0% | `#1c1b1b` | 0.84% / 0.84% | 0.389 | 0.597 | 1.67× |
| `codebruh_-_How_to_Escape_from_the_` | 70.43s | 10 | 6.25s | 0.5s | 10.0% | `#242630` | 0.84% / 0.84% | 0.352 | 0.563 | 2.12× |
| `codebruh_-_How_to_live_in_a_Shippi` | 66.11s | 21 | 2.5s | 0.75s | 0.8% | `#1c1617` | 0.84% / 0.84% | 0.45 | 0.705 | 2.2× |
| `codebruh_-_How_to_walk_your_human_` | 84.49s | 2 | 9.5s | 0.5s | 1.2% | `#1d1b1d` | 0.84% / 0.84% | 0.456 | 0.725 | 2.2× |
| `codebruh_-_If_you_build_a_Storm_Ch` | 87.84s | 8 | 7.5s | 0.75s | 1.2% | `#222128` | 0.84% / 1.68% | 0.24 | 0.523 | 1.98× |
| `codebruh_-_If_you_put_a_thief_insi` | 99.63s | 14 | 5.75s | 0.75s | 1.1% | `#242428` | 0.84% / 0.84% | 0.399 | 0.646 | 2.17× |
| `codebruh_-_If_your_Platypus_close_` | 118.91s | 10 | 4.75s | 0.5s | 0.2% | `#181618` | 0.84% / 1.68% | 0.406 | 0.646 | 1.85× |
| `codebruh_-_If_your_human_pet_has_a` | 97.95s | 31 | 3.0s | 0.75s | 4.0% | `#1d1c1e` | 0.84% / 0.84% | 0.467 | 0.696 | 2.13× |
| `codebruh_-_Never_give_pizza_to_you` | 108.29s | 6 | 16.25s | 0.75s | 1.4% | `#1c1923` | 0.84% / 0.84% | 0.455 | 0.702 | 2.56× |
| `codebruh_-_This_Is_NOT_Called_a_Bu` | 85.75s | 1 | 42.88s | 0.75s | 4.4% | `#1c1818` | 0.84% / 1.01% | 0.261 | 0.748 | 1.5× |
| `codebruh_-_What_if_you_find_lonely` | 96.43s | 16 | 4.43s | 0.75s | 0.3% | `#1b1619` | 0.84% / 0.84% | 0.269 | 0.624 | 2.16× |
| `codebruh_-_Why_your_ATM_PIN_only_h` | 80.19s | 10 | 2.5s | 0.75s | 1.0% | `#1f2027` | 0.84% / 1.18% | 0.404 | 0.598 | 2.75× |
| `codebruh_-_Your_Tiger_secretly_LOV` | 115.27s | 22 | 2.75s | 1.0s | 1.4% | `#1c1616` | 0.84% / 0.84% | 0.487 | 0.717 | 1.9× |
| `codebruh_-_Your_grill_needs_these_` | 101.97s | 3 | 25.48s | 0.75s | 0.2% | `#272c34` | 0.84% / 0.84% | 0.486 | 0.586 | 2.74× |

## 7. Direct Translation to Three.js Kit Settings

- **Ink outline**: color `#191413`, base hull thickness proportional to **`0.84%` (lit)** up to **`0.84%` (shade)** side.
- **Toon shader**: `3` luminance bands (`getToonGradient(3)`), `toneMappingExposure` calibrated to median brightness **`0.646`** & saturation **`0.406`**.
- **Lighting rig**: warm sun directional key at angle **`98.3°`**, lit/shadow ratio **`2.16×`** (`shadow` tint `#484d39`, `highlight` tint `#c9def1`).
- **Camera rig**: keep **<`1.1%` static**, average move duration **`0.75 s`**, average shot duration **`5.75 s`**, easing **`ease-in-out / smooth bell curve`**.
- **Blink / eye-shut duration**: **`4.0 frames`** @ `60 fps` (`66.7 ms`).

# MOTION.md — Pure Camera, Character & UI Motion in Numbers

> **Measured at native `60 fps` (`16.7 ms` precision) across all 15 reference Shorts** (`43,110` frames · `718.5` s analyzed) using RANSAC affine background tracking to **separate camera motion from character/prop motion**.

## At a Glance

| Layer | Metric | Measured Value |
| :--- | :--- | ---: |
| **Camera (Pure BG)** | Hold / truly static | **`1.3%`** |
| **Camera (Pure BG)** | One move duration | **`5.267 s`** (IQR `4.225–7.963 s`) |
| **Camera (Pure BG)** | Dominant easing | **`ease-in-out / smooth bell`** (`▃▄▄▄▄▄▄▄▄▃`, peak `0.33`) |
| **Camera (Pure BG)** | Speed / Shake RMS | **`22.1%` w/s** (p90 `92.58%`) · shake `14.61%` |
| **Character / Subject** | Animation cadence | **`on 1s (smooth native FPS)`** (`1.4%` held frames) |
| **Character / Subject** | Action burst / pause | **`0.25 s`** burst · **`0.6 s`** hold (`32.6/min`) |
| **Character / Subject** | Action curve & rebound | **`ease-in-out / smooth bell`** (`▆▆▇▇▇▇▇▇▆▆`) · overshoot **`8.3%`** |
| **Captions** | Change rate / Hold | **`3.22/s`** · hold **`0.233 s`** · transition **`1.0 f`** (`16.7 ms`) |
| **Yellow Callouts** | Pop-in / Overshoot / Hold | **`2.0 f`** (`33.3 ms`) · **`1.05×`** · hold **`1.52 s`** |
| **Audio → Motion Sync** | Camera / Subject lag | **`-100.0 ms`** / **`-100.0 ms`** *(+ = after voice onset)* |

---

## 1. Pure Camera Motion (RANSAC Background Only)

- **Velocity curve (`t=0% → 100%`)**: `▃▄▄▄▄▄▄▄▄▃` → `[0.261, 0.422, 0.431, 0.482, 0.442, 0.427, 0.426, 0.404, 0.375, 0.289]`
- **Component mix**: pan-X `35.1%` · tilt-Y `13.1%` · zoom-Z `53.1%` · roll `4.37°/s`
- **Longest single move (median per video)**: `7.98 s`
- **Handheld micro-drift / shake RMS**: `14.61% width/s`

## 2. Character & Prop Motion (Camera-Compensated Residual)

- **Cadence breakdown**: `on 1s` **`99.6%`** · `on 2s` **`0.1%`** · `on 3s+` **`0.2%`**
- **Moving screen area**: median **`6.96%`** (p90 `13.78%`)
- **Travel speed (centroid)**: **`166.5% width/s`**
- **Action velocity curve (`t=0% → 100%`)**: `▆▆▇▇▇▇▇▇▆▆` → `[0.715, 0.778, 0.829, 0.859, 0.858, 0.85, 0.838, 0.809, 0.767, 0.708]`
- **Overshoot / rebound frequency**: **`8.3%`** of bursts

## 3. UI Typography & Callout Motion

- **Captions**: `3.22` updates/s · median hold `0.233 s` · transition `1.0 frames` (`16.7 ms`)
- **Yellow comic callouts**: pop-in `2.0 frames` (`33.3 ms`) · peak/settled overshoot `1.05×` · median hold `1.52 s`

## 4. Per-Video Summary

| Video | Cam Hold | 1 Move | Cam Easing | FG Held | Burst / Pause | Overshoot | Cap /s | Callout Pop | FG Sync |
| :--- | ---: | ---: | :--- | ---: | :---: | ---: | ---: | :---: | ---: |
| `codebruh_-_Don_t_give_your_Alien_C` | 1.5% | 7.983s | ease-in-out | 0.5% | 0.283s/2.1s | 7.7% | 3.32 | 6.0f/1.06× | -50.0ms |
| `codebruh_-_Drone_propellers_do_NOT` | 4.6% | 3.55s | ease-in | 0.1% | 0.233s/0.992s | 18.8% | 3.11 | 3.5f/1.05× | -216.7ms |
| `codebruh_-_How_to_Escape_from_the_` | 1.2% | 7.942s | ease-in | 6.9% | 0.3s/0.458s | 14.8% | 3.53 | 7.0f/1.07× | -50.0ms |
| `codebruh_-_How_to_live_in_a_Shippi` | 1.2% | 7.25s | ease-in-out | 1.6% | 0.383s/0.55s | 5.0% | 3.13 | 1.0f/1.14× | 50.0ms |
| `codebruh_-_How_to_walk_your_human_` | 2.2% | 5.15s | ease-out | 3.9% | 0.258s/0.383s | 7.7% | 3.32 | 1.0f/1.02× | -233.3ms |
| `codebruh_-_If_you_build_a_Storm_Ch` | 1.8% | 7.025s | ease-out | 0.2% | 0.267s/0.95s | 5.6% | 3.38 | 1.0f/1.31× | -166.7ms |
| `codebruh_-_If_you_put_a_thief_insi` | 3.4% | 3.05s | ease-in-out | 3.7% | 0.25s/0.75s | 13.6% | 3.55 | 2.0f/0.99× | -33.4ms |
| `codebruh_-_If_your_Platypus_close_` | 0.5% | 7.983s | ease-in | 0.2% | 0.308s/1.258s | 20.0% | 2.92 | 2.0f/1.01× | -241.7ms |
| `codebruh_-_If_your_human_pet_has_a` | 1.7% | 4.117s | ease-in-out | 2.8% | 0.15s/0.25s | 2.9% | 3.09 | 3.0f/1.12× | -183.3ms |
| `codebruh_-_Never_give_pizza_to_you` | 1.3% | 3.958s | ease-in-out | 1.4% | 0.233s/0.2s | 24.1% | 3.32 | 1.0f/1.12× | -208.3ms |
| `codebruh_-_This_Is_NOT_Called_a_Bu` | 0.2% | 7.983s | linear | 2.3% | 0.25s/0.467s | 8.3% | 2.92 | 10.0f/1.0× | -100.0ms |
| `codebruh_-_What_if_you_find_lonely` | 0.9% | 4.517s | ease-out | 1.5% | 0.592s/0.825s | 12.0% | 3.15 | 1.0f/1.05× | -50.0ms |
| `codebruh_-_Why_your_ATM_PIN_only_h` | 1.3% | 5.267s | ease-out | 0.8% | 0.233s/0.9s | 15.0% | 2.96 | 5.0f/1.05× | 0.0ms |
| `codebruh_-_Your_Tiger_secretly_LOV` | 1.6% | 4.333s | ease-in-out | 1.2% | 0.175s/0.333s | 0.0% | 3.22 | 1.0f/1.18× | -33.3ms |
| `codebruh_-_Your_grill_needs_these_` | 0.1% | 7.983s | ease-in-out | 0.2% | 0.183s/0.6s | 0.0% | 3.34 | 1.0f/1.04× | -100.0ms |

## 5. Direct Translation to Three.js Kit

- **`camera-rig.js`**: target hold **`<=1.3%`**, move duration **`5.267 s`**, easing **`ease-in-out / smooth bell`**, subtle livingDrift shake **`14.61% w/s`**.
- **Character rigs (`human-rig.js` / `director-player.js`)**: cadence **`on 1s (smooth native FPS)`**, discrete gesture bursts **`0.25 s`** followed by **`0.6 s`** crisp holds, **`8.3%`** subtle overshoot/settle.
- **Captions & Yellow Callouts**: update captions every **`0.233 s`**, callout spring pop-in over **`33.3 ms`** peaking at **`1.05×`** settled width, hold **`1.52 s`**.
- **Whisper trigger timing**: shift visual action cues by **`-100.0 ms`** relative to Whisper word onset.
